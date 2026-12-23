"""Mesas: papéis, convite, vínculo de fichas e os dois cartões (público e rápido).

Os cartões são montados por funções com lista fechada de campos: o resto da ficha nunca
entra na resposta de quem não pode ver.
"""

import secrets
from datetime import timedelta
from typing import Any

from fastapi.exceptions import RequestValidationError

from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import iso_utc, utcnow
from app.core.config import Settings
from app.core.errors import ApiError
from app.core.security import LoginRateLimiter
from app.db.models import (
    Campaign,
    CampaignAtmosphere,
    CampaignBoard,
    CampaignBoardItem,
    CampaignBoardLink,
    CampaignHook,
    CampaignImage,
    CampaignMember,
    CampaignNpc,
    CampaignPlannedScene,
    CampaignRoll,
    CampaignSceneCard,
    CampaignThreat,
    Sheet,
    User,
)
from app.schemas.campaign import (
    DIE_SIDES,
    MAX_NPC_RELATION_HEARTS,
    NPC_ATTRIBUTES,
    AtmosphereClock,
    AtmosphereOut,
    AtmospherePatch,
    AtmosphereStateOut,
    CampaignCreate,
    CampaignOut,
    CampaignPatch,
    CampaignSummary,
    HookCreate,
    HookList,
    HookOut,
    HookPatch,
    MemberOut,
    NpcAttributesOut,
    NpcCreate,
    NpcList,
    NpcOut,
    NpcPatch,
    NpcRelationIn,
    NpcRelationOut,
    PublicSheetCard,
    QuickSheetCard,
    RollCreate,
    RollList,
    RollOut,
    PlannedSceneClueIn,
    PlannedSceneClueOut,
    PlannedSceneCreate,
    PlannedSceneNpcIn,
    PlannedSceneNpcOut,
    PlannedSceneOut,
    PlannedScenePatch,
    SceneCardCreate,
    SceneCardOut,
    SceneState,
    SceneCardPatch,
    ThreatCreate,
    ThreatOut,
    ThreatPatch,
)
from app.schemas.sheet import SheetData, SheetOut, upgrade_stored_data
from app.services import sheets as sheets_service

INVITE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
INVITE_LENGTH = 8


def campaign_not_found() -> ApiError:
    # Mesmo erro para mesa inexistente e mesa de que o usuário não participa.
    return ApiError(404, "campaign_not_found", "Mesa não encontrada.")


def gm_only() -> ApiError:
    return ApiError(403, "gm_only", "Só o mestre da mesa pode fazer isto.")


def new_invite_code() -> str:
    return "".join(secrets.choice(INVITE_ALPHABET) for _ in range(INVITE_LENGTH))


def normalize_code(raw: str) -> str:
    return raw.replace("-", "").replace(" ", "").strip().upper()


async def _unique_invite_code(db: AsyncSession) -> str:
    for _ in range(20):
        code = new_invite_code()
        if await db.scalar(select(Campaign.id).where(Campaign.invite_code == code)) is None:
            return code
    raise ApiError(500, "internal_error", "Erro interno do servidor.")


# --- cartões -----------------------------------------------------------------------------


def _data(sheet: Sheet) -> SheetData:
    return SheetData.model_validate(upgrade_stored_data(sheet.data))


def public_card(sheet: Sheet) -> PublicSheetCard:
    data = _data(sheet)
    return PublicSheetCard(
        id=sheet.id,
        name=sheet.name,
        archetype=sheet.archetype,
        portrait_url=sheets_service.portrait_url(sheet),
        intimacy=list(data.consent.intimacy),
    )


def quick_card(sheet: Sheet) -> QuickSheetCard:
    data = _data(sheet)
    return QuickSheetCard(
        age=data.identity.age,
        age_group=data.identity.age_group,
        pronouns=data.identity.pronouns,
        attributes=data.attributes,
        tokens=list(data.tokens),
        injuries=list(data.injuries),
        strengths=[s.name for s in data.strengths],
        bike_damaged=data.bike.damaged,
        updated_at=iso_utc(sheet.updated_at),
    )


# --- acesso ------------------------------------------------------------------------------


async def get_campaign_and_member(
    db: AsyncSession, user: User, campaign_id: int
) -> tuple[Campaign, CampaignMember]:
    row = (
        await db.execute(
            select(Campaign, CampaignMember)
            .join(CampaignMember, CampaignMember.campaign_id == Campaign.id)
            .where(Campaign.id == campaign_id, CampaignMember.user_id == user.id)
        )
    ).first()
    if row is None:
        raise campaign_not_found()
    return row[0], row[1]


async def get_gm_campaign(db: AsyncSession, user: User, campaign_id: int) -> Campaign:
    campaign, member = await get_campaign_and_member(db, user, campaign_id)
    if member.role != "gm":
        raise gm_only()
    return campaign


async def _my_sheet(db: AsyncSession, user_id: int, campaign_id: int) -> Sheet | None:
    return await db.scalar(
        select(Sheet)
        .where(Sheet.owner_id == user_id, Sheet.campaign_id == campaign_id)
        .order_by(Sheet.updated_at.desc())
        .limit(1)
    )


def _touch(campaign: Campaign) -> None:
    campaign.updated_at = utcnow()


# --- respostas ---------------------------------------------------------------------------


async def build_out(db: AsyncSession, campaign: Campaign, viewer: CampaignMember) -> CampaignOut:
    is_gm = viewer.role == "gm"
    rows = (
        await db.execute(
            select(CampaignMember, User.username)
            .join(User, User.id == CampaignMember.user_id)
            .where(CampaignMember.campaign_id == campaign.id)
        )
    ).all()
    rows.sort(key=lambda r: (r[0].role != "gm", r[0].joined_at, r[0].user_id))
    sheets_by_owner: dict[int, Sheet] = {}
    sheets = await db.scalars(
        select(Sheet).where(Sheet.campaign_id == campaign.id).order_by(Sheet.updated_at.asc())
    )
    for sheet in sheets:
        sheets_by_owner[sheet.owner_id] = sheet  # em empate, a mais recente
    members = []
    for member, username in rows:
        sheet = sheets_by_owner.get(member.user_id)
        members.append(
            MemberOut(
                user_id=member.user_id,
                username=username,
                role=member.role,  # type: ignore[arg-type]
                joined_at=iso_utc(member.joined_at),
                sheet=public_card(sheet) if sheet else None,
                quick=quick_card(sheet) if (sheet and is_gm) else None,
            )
        )
    mine = sheets_by_owner.get(viewer.user_id)
    return CampaignOut(
        id=campaign.id,
        name=campaign.name,
        description=campaign.description,
        lines_and_veils=campaign.lines_and_veils,
        role=viewer.role,  # type: ignore[arg-type]
        archived=campaign.archived_at is not None,
        invite_enabled=campaign.invite_enabled,
        invite_code=campaign.invite_code if is_gm else None,
        my_sheet_id=mine.id if mine else None,
        members=members,
        created_at=iso_utc(campaign.created_at),
        updated_at=iso_utc(campaign.updated_at),
    )


async def list_summaries(db: AsyncSession, user: User) -> list[CampaignSummary]:
    rows = (
        await db.execute(
            select(Campaign, CampaignMember.role)
            .join(CampaignMember, CampaignMember.campaign_id == Campaign.id)
            .where(CampaignMember.user_id == user.id)
            .order_by(Campaign.updated_at.desc(), Campaign.id.desc())
        )
    ).all()
    if not rows:
        return []
    ids = [c.id for c, _ in rows]
    counts = dict(
        (
            await db.execute(
                select(CampaignMember.campaign_id, func.count())
                .where(CampaignMember.campaign_id.in_(ids))
                .group_by(CampaignMember.campaign_id)
            )
        ).all()
    )
    mine: dict[int, str] = {}
    for sheet in await db.scalars(
        select(Sheet).where(Sheet.owner_id == user.id, Sheet.campaign_id.in_(ids))
    ):
        mine[sheet.campaign_id] = sheet.id  # type: ignore[index]
    return [
        CampaignSummary(
            id=c.id,
            name=c.name,
            role=role,
            member_count=counts.get(c.id, 0),
            my_sheet_id=mine.get(c.id),
            archived=c.archived_at is not None,
            updated_at=iso_utc(c.updated_at),
        )
        for c, role in rows
    ]


# --- ações -------------------------------------------------------------------------------


async def create_campaign(
    db: AsyncSession, settings: Settings, user: User, body: CampaignCreate
) -> tuple[Campaign, CampaignMember]:
    count = await db.scalar(
        select(func.count()).select_from(Campaign).where(Campaign.owner_id == user.id)
    )
    limit = settings.max_campaigns_per_user
    if (count or 0) >= limit:
        raise ApiError(
            409,
            "campaign_limit_reached",
            f"Você chegou ao limite de {limit} mesas criadas.",
            limit=limit,
        )
    now = utcnow()
    campaign = Campaign(
        name=body.name,
        description=body.description,
        owner_id=user.id,
        invite_code=await _unique_invite_code(db),
        invite_enabled=True,
        created_at=now,
        updated_at=now,
    )
    db.add(campaign)
    await db.flush()
    member = CampaignMember(campaign_id=campaign.id, user_id=user.id, role="gm", joined_at=now)
    db.add(member)
    await db.flush()
    return campaign, member


async def join_campaign(
    db: AsyncSession,
    settings: Settings,
    limiter: LoginRateLimiter,
    user: User,
    raw_code: str,
) -> tuple[Campaign, CampaignMember]:
    key = str(user.id)
    if limiter.is_blocked(key):
        raise ApiError(
            429, "too_many_attempts", "Muitas tentativas de código. Espere alguns minutos e tente de novo."
        )
    code = normalize_code(raw_code)
    campaign = None
    if len(code) == INVITE_LENGTH and all(ch in INVITE_ALPHABET for ch in code):
        campaign = await db.scalar(select(Campaign).where(Campaign.invite_code == code))
    # Mesma resposta para código inexistente, convite desligado e mesa arquivada.
    if campaign is None or not campaign.invite_enabled or campaign.archived_at is not None:
        limiter.record_failure(key)
        raise ApiError(404, "invalid_invite", "Código de convite inválido.")
    limiter.reset(key)

    existing = await db.scalar(
        select(CampaignMember.user_id).where(
            CampaignMember.campaign_id == campaign.id, CampaignMember.user_id == user.id
        )
    )
    if existing is not None:
        raise ApiError(
            409, "already_member", "Você já está nesta mesa.", campaign_id=campaign.id
        )
    members = await db.scalar(
        select(func.count()).select_from(CampaignMember).where(CampaignMember.campaign_id == campaign.id)
    )
    if (members or 0) >= settings.max_campaign_members:
        raise ApiError(409, "campaign_full", "Esta mesa já está cheia.")
    member = CampaignMember(
        campaign_id=campaign.id, user_id=user.id, role="player", joined_at=utcnow()
    )
    db.add(member)
    _touch(campaign)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ApiError(
            409, "already_member", "Você já está nesta mesa.", campaign_id=campaign.id
        ) from None
    return campaign, member


def patch_campaign(campaign: Campaign, body: CampaignPatch) -> None:
    fields = body.model_fields_set
    if "name" in fields and body.name is not None:
        campaign.name = body.name
    if "description" in fields and body.description is not None:
        campaign.description = body.description
    if "lines_and_veils" in fields and body.lines_and_veils is not None:
        campaign.lines_and_veils = body.lines_and_veils
    if "invite_enabled" in fields and body.invite_enabled is not None:
        campaign.invite_enabled = body.invite_enabled
    if "archived" in fields and body.archived is not None:
        if body.archived and campaign.archived_at is None:
            campaign.archived_at = utcnow()
        elif not body.archived:
            campaign.archived_at = None
    _touch(campaign)


async def rotate_invite(db: AsyncSession, campaign: Campaign) -> str:
    campaign.invite_code = await _unique_invite_code(db)
    _touch(campaign)
    return campaign.invite_code


async def delete_campaign(
    db: AsyncSession, campaign: Campaign
) -> tuple[list[str], list[str], list[str]]:
    """Apaga a mesa e devolve os arquivos para remover depois do `commit`:
    `(fotos dos NPCs, imagens da cena, fotos do quadro)`."""
    linked = list(await db.scalars(select(Sheet.id).where(Sheet.campaign_id == campaign.id)))
    await sheets_service.detach_sheets(db, campaign.id, linked)
    npc_files = list(
        await db.scalars(
            select(CampaignNpc.portrait_file).where(
                CampaignNpc.campaign_id == campaign.id, CampaignNpc.portrait_file.is_not(None)
            )
        )
    )
    image_files = list(
        await db.scalars(select(CampaignImage.filename).where(CampaignImage.campaign_id == campaign.id))
    )
    # O FK já apaga em cascata; o DELETE explícito não depende do PRAGMA da conexão.
    await db.execute(delete(CampaignImage).where(CampaignImage.campaign_id == campaign.id))
    await db.execute(delete(CampaignRoll).where(CampaignRoll.campaign_id == campaign.id))
    await db.execute(delete(CampaignNpc).where(CampaignNpc.campaign_id == campaign.id))
    await db.execute(delete(CampaignHook).where(CampaignHook.campaign_id == campaign.id))
    await db.execute(
        delete(CampaignAtmosphere).where(CampaignAtmosphere.campaign_id == campaign.id)
    )
    await db.execute(
        delete(CampaignSceneCard).where(CampaignSceneCard.campaign_id == campaign.id)
    )
    await db.execute(delete(CampaignThreat).where(CampaignThreat.campaign_id == campaign.id))
    await db.execute(
        delete(CampaignPlannedScene).where(CampaignPlannedScene.campaign_id == campaign.id)
    )
    # Com a trava de escrita já na mão: nenhuma foto do quadro entra entre a leitura e o DELETE.
    board_files = list(
        await db.scalars(
            select(CampaignBoardItem.image_file).where(
                CampaignBoardItem.campaign_id == campaign.id,
                CampaignBoardItem.image_file.is_not(None),
            )
        )
    )
    await db.execute(delete(CampaignBoardLink).where(CampaignBoardLink.campaign_id == campaign.id))
    await db.execute(delete(CampaignBoardItem).where(CampaignBoardItem.campaign_id == campaign.id))
    await db.execute(delete(CampaignBoard).where(CampaignBoard.campaign_id == campaign.id))
    await db.execute(delete(CampaignMember).where(CampaignMember.campaign_id == campaign.id))
    await db.execute(delete(Campaign).where(Campaign.id == campaign.id))
    return (
        [name for name in npc_files if name],
        [name for name in image_files if name],
        [name for name in board_files if name],
    )


async def remove_member(
    db: AsyncSession, user: User, campaign: Campaign, me: CampaignMember, target_user_id: int
) -> None:
    if target_user_id != user.id and me.role != "gm":
        raise gm_only()
    target = await db.scalar(
        select(CampaignMember).where(
            CampaignMember.campaign_id == campaign.id, CampaignMember.user_id == target_user_id
        )
    )
    if target is None:
        raise ApiError(404, "member_not_found", "Esse jogador não está na mesa.")
    if target.role == "gm":
        raise ApiError(
            409, "gm_cannot_leave", "O mestre não sai da mesa: arquive ou apague a mesa."
        )
    sheet_ids = list(
        await db.scalars(
            select(Sheet.id).where(Sheet.owner_id == target_user_id, Sheet.campaign_id == campaign.id)
        )
    )
    await sheets_service.detach_sheets(db, campaign.id, sheet_ids)
    await db.execute(
        delete(CampaignMember).where(
            CampaignMember.campaign_id == campaign.id, CampaignMember.user_id == target_user_id
        )
    )
    _touch(campaign)


async def set_my_sheet(
    db: AsyncSession, user: User, campaign: Campaign, sheet_id: str | None
) -> None:
    if campaign.archived_at is not None:
        raise ApiError(409, "campaign_archived", "A mesa está arquivada: a ficha não pode ser trocada.")
    current = await _my_sheet(db, user.id, campaign.id)
    if sheet_id is None:
        if current is not None:
            await sheets_service.detach_sheets(db, campaign.id, [current.id])
            _touch(campaign)
        return
    sheet = await sheets_service.get_owned_sheet(db, user, sheet_id)
    if sheet.campaign_id == campaign.id:
        return
    if sheet.campaign_id is not None:
        raise ApiError(
            409, "sheet_in_other_campaign", "Esta ficha já está vinculada a outra mesa."
        )
    if current is not None:
        await sheets_service.detach_sheets(db, campaign.id, [current.id])
    # Não muda `version` nem `updated_at` da ficha.
    await db.execute(
        update(Sheet)
        .where(Sheet.id == sheet.id)
        .values(campaign_id=campaign.id)
        .execution_options(synchronize_session=False)
    )
    _touch(campaign)


async def gm_read_sheet(
    db: AsyncSession, campaign: Campaign, sheet_id: str
) -> SheetOut:
    sheet = await db.scalar(
        select(Sheet).where(Sheet.id == sheet_id, Sheet.campaign_id == campaign.id)
    )
    if sheet is None:
        raise sheets_service.sheet_not_found()
    return sheets_service.to_out(sheet, campaign.name)


async def gm_update_sheet(
    db: AsyncSession, user: User, campaign: Campaign, sheet_id: str, version: int, data: SheetData
) -> SheetOut:
    if campaign.archived_at is not None:
        raise ApiError(409, "campaign_archived", "A mesa está arquivada.")
    sheet = await sheets_service.update_sheet(
        db, user, sheet_id, version, data, gm_campaign_id=campaign.id
    )
    _touch(campaign)
    await db.commit()
    return sheets_service.to_out(sheet, campaign.name)


# --- rolagens ----------------------------------------------------------------------------

MAX_ROLLS_PER_CAMPAIGN = 100


def roll_out(roll: CampaignRoll) -> RollOut:
    return RollOut(
        id=roll.id,
        sheet_id=roll.sheet_id,
        character_name=roll.character_name,
        username=roll.username,
        attr=roll.attr,  # type: ignore[arg-type]
        die=roll.die,  # type: ignore[arg-type]
        faces=list(roll.faces),
        bonus=roll.bonus,
        total=roll.total,
        created_at=iso_utc(roll.created_at),
    )


async def add_roll(
    db: AsyncSession, user: User, campaign: Campaign, member: CampaignMember, body: RollCreate
) -> CampaignRoll:
    """Grava a rolagem de uma ficha da mesa: do dono da ficha ou do mestre.

    Não mexe no `updated_at` da mesa nem na ficha. Depois de gravar, a mesa guarda só as
    `MAX_ROLLS_PER_CAMPAIGN` mais novas.
    """
    if campaign.archived_at is not None:
        raise ApiError(409, "campaign_archived", "A mesa está arquivada.")
    scope = Sheet.campaign_id == campaign.id
    if member.role != "gm":
        scope = scope & (Sheet.owner_id == user.id)
    sheet = await db.scalar(select(Sheet).where(Sheet.id == body.sheet_id, scope))
    if sheet is None:
        raise sheets_service.sheet_not_found()
    roll = CampaignRoll(
        campaign_id=campaign.id,
        sheet_id=sheet.id,
        user_id=user.id,
        username=user.username,
        character_name=sheet.name,
        attr=body.attr,
        die=body.die,
        faces=list(body.faces),
        bonus=body.bonus,
        total=sum(body.faces) + body.bonus,
        created_at=utcnow(),
    )
    db.add(roll)
    await db.flush()
    keep = (
        select(CampaignRoll.id)
        .where(CampaignRoll.campaign_id == campaign.id)
        .order_by(CampaignRoll.id.desc())
        .limit(MAX_ROLLS_PER_CAMPAIGN)
    )
    await db.execute(
        delete(CampaignRoll)
        .where(CampaignRoll.campaign_id == campaign.id, CampaignRoll.id.not_in(keep.scalar_subquery()))
        .execution_options(synchronize_session=False)
    )
    return roll


async def list_rolls(db: AsyncSession, campaign: Campaign, after: int, limit: int) -> RollList:
    """Rolagens com `id` maior que `after`, da mais nova para a mais antiga."""
    rolls = await db.scalars(
        select(CampaignRoll)
        .where(CampaignRoll.campaign_id == campaign.id, CampaignRoll.id > after)
        .order_by(CampaignRoll.id.desc())
        .limit(limit)
    )
    return RollList(rolls=[roll_out(roll) for roll in rolls])


# --- NPCs e ganchos (só o mestre) --------------------------------------------------------

MAX_NPCS_PER_CAMPAIGN = 300
MAX_HOOKS_PER_CAMPAIGN = 200


def ensure_writable(campaign: Campaign) -> None:
    if campaign.archived_at is not None:
        raise ApiError(409, "campaign_archived", "A mesa está arquivada.")


def _npc_attributes(stored: object) -> dict[str, str | None]:
    """As seis chaves sempre presentes; valor guardado fora do esperado vira `None`."""
    source = stored if isinstance(stored, dict) else {}
    result: dict[str, str | None] = {}
    for key in NPC_ATTRIBUTES:
        value = source.get(key)
        result[key] = value if isinstance(value, str) and value in DIE_SIDES else None
    return result


NPC_AGE_GROUPS = ("child", "teen", "adult")
RELATION_ICONS = ("heart", "skull")


def _npc_age_group(stored: object) -> str | None:
    return stored if isinstance(stored, str) and stored in NPC_AGE_GROUPS else None


def _npc_hearts(stored: object) -> int:
    if isinstance(stored, int) and not isinstance(stored, bool) and 0 <= stored <= MAX_NPC_RELATION_HEARTS:
        return stored
    return 0


def _npc_relations(stored: object) -> list[dict[str, Any]]:
    """Item antigo sem `icon` sai como coração; sem `hearts`, com zero."""
    if not isinstance(stored, list):
        return []
    result: list[dict[str, Any]] = []
    for item in stored:
        if isinstance(item, dict) and isinstance(item.get("sheet_id"), str) and isinstance(
            item.get("text"), str
        ):
            icon = item.get("icon")
            result.append(
                {
                    "sheet_id": item["sheet_id"],
                    "text": item["text"],
                    "icon": icon if icon in RELATION_ICONS else "heart",
                    "hearts": _npc_hearts(item.get("hearts")),
                }
            )
    return result


def _relations_to_store(relations: list[NpcRelationIn]) -> list[dict[str, Any]]:
    # Só é descartada a relação sem descrição e sem intensidade.
    return [
        {"sheet_id": rel.sheet_id, "text": rel.text, "icon": rel.icon, "hearts": rel.hearts}
        for rel in relations
        if rel.text or rel.hearts > 0
    ]


def npc_portrait_url(npc: CampaignNpc) -> str | None:
    if not npc.portrait_file:
        return None
    return f"/api/campaigns/{npc.campaign_id}/npcs/{npc.id}/portrait?v={npc.portrait_rev}"


def npc_out(npc: CampaignNpc) -> NpcOut:
    return NpcOut(
        id=npc.id,
        name=npc.name,
        category=npc.category,
        note=npc.note,
        trope=npc.trope,
        age=npc.age,
        age_group=_npc_age_group(npc.age_group),  # type: ignore[arg-type]
        attributes=NpcAttributesOut(**_npc_attributes(npc.attributes)),  # type: ignore[arg-type]
        relations=[NpcRelationOut(**rel) for rel in _npc_relations(npc.relations)],
        portrait_url=npc_portrait_url(npc),
        created_at=iso_utc(npc.created_at),
    )


HOOK_STATUSES = ("open", "heard", "debunked")


def _hook_status(hook: CampaignHook) -> str:
    # Valor fora do esperado: cai no que `used` diz.
    if hook.status in HOOK_STATUSES:
        return hook.status
    return "heard" if hook.used else "open"


def hook_out(hook: CampaignHook) -> HookOut:
    status = _hook_status(hook)
    return HookOut(
        id=hook.id,
        text=hook.text,
        used=status != "open",
        status=status,  # type: ignore[arg-type]
        created_at=iso_utc(hook.created_at),
    )


async def list_npcs(db: AsyncSession, campaign: Campaign) -> NpcList:
    npcs = await db.scalars(
        select(CampaignNpc).where(CampaignNpc.campaign_id == campaign.id).order_by(CampaignNpc.id)
    )
    return NpcList(npcs=[npc_out(npc) for npc in npcs])


async def get_npc(db: AsyncSession, campaign: Campaign, npc_id: int) -> CampaignNpc:
    npc = await db.scalar(
        select(CampaignNpc).where(CampaignNpc.id == npc_id, CampaignNpc.campaign_id == campaign.id)
    )
    if npc is None:
        raise ApiError(404, "npc_not_found", "NPC não encontrado.")
    return npc


async def add_npc(db: AsyncSession, campaign: Campaign, body: NpcCreate) -> CampaignNpc:
    ensure_writable(campaign)
    count = await db.scalar(
        select(func.count()).select_from(CampaignNpc).where(CampaignNpc.campaign_id == campaign.id)
    )
    if (count or 0) >= MAX_NPCS_PER_CAMPAIGN:
        raise ApiError(
            409,
            "npc_limit",
            f"A mesa chegou ao limite de {MAX_NPCS_PER_CAMPAIGN} NPCs.",
            limit=MAX_NPCS_PER_CAMPAIGN,
        )
    npc = CampaignNpc(
        campaign_id=campaign.id,
        name=body.name,
        category=body.category,
        note=body.note,
        trope=body.trope,
        age=body.age,
        age_group=body.age_group,
        attributes={**_npc_attributes({}), **body.attributes.sent()},
        relations=_relations_to_store(body.relations),
        portrait_file=None,
        portrait_rev=0,
        created_at=utcnow(),
    )
    db.add(npc)
    await db.flush()
    return npc


async def update_npc(
    db: AsyncSession, campaign: Campaign, npc_id: int, body: NpcPatch
) -> CampaignNpc:
    ensure_writable(campaign)
    npc = await get_npc(db, campaign, npc_id)
    fields = body.model_fields_set
    if "name" in fields and body.name is not None:
        npc.name = body.name
    if "category" in fields and body.category is not None:
        npc.category = body.category
    if "note" in fields and body.note is not None:
        npc.note = body.note
    if "trope" in fields and body.trope is not None:
        npc.trope = body.trope
    if "age" in fields and body.age is not None:
        npc.age = body.age
    if "age_group" in fields:
        npc.age_group = body.age_group  # `null` explícito limpa a faixa
    if "attributes" in fields and body.attributes is not None:
        # Objeto novo: a coluna JSON não percebe mudança feita dentro do dicionário guardado.
        npc.attributes = {**_npc_attributes(npc.attributes), **body.attributes.sent()}
    if "relations" in fields and body.relations is not None:
        npc.relations = _relations_to_store(body.relations)
    await db.flush()
    return npc


async def delete_npc(db: AsyncSession, campaign: Campaign, npc_id: int) -> str | None:
    """Apaga o NPC e devolve o arquivo da foto, para remover depois do `commit`."""
    ensure_writable(campaign)
    npc = await get_npc(db, campaign, npc_id)
    portrait_file = npc.portrait_file
    await _clear_scene_source(db, campaign, "npc", npc.id)
    await _clear_planned_npc(db, campaign, npc.id)
    await db.delete(npc)
    return portrait_file


async def set_npc_portrait(
    db: AsyncSession, campaign: Campaign, npc: CampaignNpc, filename: str
) -> str | None:
    """Aponta a foto nova e sobe a revisão; devolve o arquivo antigo (se outro), para remover."""
    ensure_writable(campaign)
    old_file = npc.portrait_file
    npc.portrait_file = filename
    # A foto fica em cache por muito tempo no navegador. A revisão segue o relógio para que um NPC
    # novo, com o id de um NPC apagado, nunca repita o endereço de uma foto antiga.
    npc.portrait_rev = max((npc.portrait_rev or 0) + 1, int(utcnow().timestamp()))
    await db.flush()
    return old_file if old_file and old_file != filename else None


async def clear_npc_portrait(db: AsyncSession, campaign: Campaign, npc: CampaignNpc) -> str | None:
    """Tira a foto do NPC; devolve o arquivo antigo, para remover depois do `commit`."""
    ensure_writable(campaign)
    old_file = npc.portrait_file
    if old_file:
        npc.portrait_file = None
        await db.flush()
    return old_file


async def list_hooks(db: AsyncSession, campaign: Campaign) -> HookList:
    hooks = await db.scalars(
        select(CampaignHook).where(CampaignHook.campaign_id == campaign.id).order_by(CampaignHook.id)
    )
    return HookList(hooks=[hook_out(hook) for hook in hooks])


async def _get_hook(db: AsyncSession, campaign: Campaign, hook_id: int) -> CampaignHook:
    hook = await db.scalar(
        select(CampaignHook).where(
            CampaignHook.id == hook_id, CampaignHook.campaign_id == campaign.id
        )
    )
    if hook is None:
        raise ApiError(404, "hook_not_found", "Item não encontrado.")
    return hook


async def add_hook(db: AsyncSession, campaign: Campaign, body: HookCreate) -> CampaignHook:
    ensure_writable(campaign)
    count = await db.scalar(
        select(func.count()).select_from(CampaignHook).where(CampaignHook.campaign_id == campaign.id)
    )
    if (count or 0) >= MAX_HOOKS_PER_CAMPAIGN:
        raise ApiError(
            409,
            "hook_limit",
            f"A mesa chegou ao limite de {MAX_HOOKS_PER_CAMPAIGN} rumores e ganchos.",
            limit=MAX_HOOKS_PER_CAMPAIGN,
        )
    hook = CampaignHook(
        campaign_id=campaign.id, text=body.text, used=False, status="open", created_at=utcnow()
    )
    db.add(hook)
    await db.flush()
    return hook


async def update_hook(
    db: AsyncSession, campaign: Campaign, hook_id: int, body: HookPatch
) -> CampaignHook:
    ensure_writable(campaign)
    hook = await _get_hook(db, campaign, hook_id)
    fields = body.model_fields_set
    if "text" in fields and body.text is not None:
        hook.text = body.text
    current = _hook_status(hook)
    if "status" in fields and body.status is not None:
        current = body.status
    elif "used" in fields and body.used is not None:
        if not body.used:
            current = "open"
        elif current == "open":
            current = "heard"
    hook.status = current
    hook.used = current != "open"
    await db.flush()
    return hook


async def delete_hook(db: AsyncSession, campaign: Campaign, hook_id: int) -> None:
    ensure_writable(campaign)
    hook = await _get_hook(db, campaign, hook_id)
    await _clear_scene_source(db, campaign, "hook", hook.id)
    await db.delete(hook)


# --- atmosfera (só o mestre) -------------------------------------------------------------

MAX_SCENE_CARDS_PER_CAMPAIGN = 100  # contando os arquivados
MAX_THREATS_PER_CAMPAIGN = 20
SCENE_SOURCE_KINDS = ("npc", "hook")


def _atmosphere_state(row: CampaignAtmosphere | None) -> AtmosphereStateOut:
    if row is None:
        return AtmosphereStateOut(
            clock=AtmosphereClock(day="", time="", scene="", date=None), notes=""
        )
    return AtmosphereStateOut(
        clock=AtmosphereClock(
            day=row.clock_day,
            time=row.clock_time,
            scene=row.clock_scene,
            date=row.clock_date or None,
        ),
        notes=row.notes,
    )


def image_url(campaign_id: int, image_id: int | None) -> str | None:
    if image_id is None:
        return None
    return f"/api/campaigns/{campaign_id}/images/{image_id}"


def scene_card_out(
    card: CampaignSceneCard, portraits: dict[int, str | None] | None = None
) -> SceneCardOut:
    """`portraits`: endereço da foto de cada NPC de origem (id → url), já buscado."""
    source_kind = card.source_kind if card.source_kind in SCENE_SOURCE_KINDS else None
    portrait = None
    if source_kind == "npc" and card.source_id is not None and portraits:
        portrait = portraits.get(card.source_id)
    return SceneCardOut(
        id=card.id,
        kind=card.kind,  # type: ignore[arg-type]
        title=card.title,
        body=card.body,
        archived=card.archived,
        revealed=card.revealed,
        source_kind=card.source_kind if card.source_kind in SCENE_SOURCE_KINDS else None,  # type: ignore[arg-type]
        source_id=card.source_id if card.source_kind in SCENE_SOURCE_KINDS else None,
        image_url=image_url(card.campaign_id, card.image_id),
        portrait_url=portrait,
        created_at=iso_utc(card.created_at),
    )


async def _npc_portraits(
    db: AsyncSession, campaign: Campaign, cards: list[CampaignSceneCard]
) -> dict[int, str | None]:
    ids = {c.source_id for c in cards if c.source_kind == "npc" and c.source_id is not None}
    if not ids:
        return {}
    npcs = await db.scalars(
        select(CampaignNpc).where(CampaignNpc.campaign_id == campaign.id, CampaignNpc.id.in_(ids))
    )
    return {npc.id: npc_portrait_url(npc) for npc in npcs}


async def scene_card_response(
    db: AsyncSession, campaign: Campaign, card: CampaignSceneCard
) -> SceneCardOut:
    return scene_card_out(card, await _npc_portraits(db, campaign, [card]))


def threat_out(threat: CampaignThreat) -> ThreatOut:
    return ThreatOut(
        id=threat.id,
        name=threat.name,
        psyche=threat.psyche,
        rules=threat.rules,
        created_at=iso_utc(threat.created_at),
    )


async def _get_atmosphere_row(db: AsyncSession, campaign: Campaign) -> CampaignAtmosphere | None:
    return await db.get(CampaignAtmosphere, campaign.id)


async def get_atmosphere(db: AsyncSession, campaign: Campaign) -> AtmosphereOut:
    state = _atmosphere_state(await _get_atmosphere_row(db, campaign))
    cards = await _list_scene_cards(db, campaign)
    threats = await db.scalars(
        select(CampaignThreat)
        .where(CampaignThreat.campaign_id == campaign.id)
        .order_by(CampaignThreat.created_at, CampaignThreat.id)
    )
    return AtmosphereOut(
        clock=state.clock,
        notes=state.notes,
        cards=cards,
        threats=[threat_out(threat) for threat in threats],
        scenes=await _list_planned_scenes(db, campaign),
    )


async def update_atmosphere(
    db: AsyncSession, campaign: Campaign, body: AtmospherePatch
) -> AtmosphereStateOut:
    """Grava só os campos enviados; a linha da mesa nasce na primeira gravação."""
    ensure_writable(campaign)
    row = await _get_atmosphere_row(db, campaign)
    fields = body.model_fields_set
    if not fields:
        return _atmosphere_state(row)
    if row is None:
        row = CampaignAtmosphere(
            campaign_id=campaign.id,
            clock_day="",
            clock_time="",
            clock_scene="",
            clock_date=None,
            notes="",
            updated_at=utcnow(),
        )
        db.add(row)
    if "day" in fields and body.day is not None:
        row.clock_day = body.day
    if "time" in fields and body.time is not None:
        row.clock_time = body.time
    if "scene" in fields and body.scene is not None:
        row.clock_scene = body.scene
    if "date" in fields:
        row.clock_date = body.date  # `null` explícito apaga a data
    if "notes" in fields and body.notes is not None:
        row.notes = body.notes
    row.updated_at = utcnow()
    await db.flush()
    return _atmosphere_state(row)


async def _get_scene_card(db: AsyncSession, campaign: Campaign, card_id: int) -> CampaignSceneCard:
    card = await db.scalar(
        select(CampaignSceneCard).where(
            CampaignSceneCard.id == card_id, CampaignSceneCard.campaign_id == campaign.id
        )
    )
    if card is None:
        raise ApiError(404, "scene_card_not_found", "Cartão não encontrado.")
    return card


async def add_scene_card(
    db: AsyncSession, campaign: Campaign, body: SceneCardCreate
) -> tuple[CampaignSceneCard, bool]:
    """Cria o cartão e devolve `(cartão, criado)`.

    Com `source`, o NPC ou rumor precisa ser da mesa; se já houver cartão com a mesma origem,
    ele é devolvido (desarquivado se preciso) sem criar outro e sem contar no limite.
    """
    ensure_writable(campaign)
    if body.image_id is not None:
        await _check_images(db, campaign, {body.image_id})
    source = body.source
    if source is not None:
        if source.kind == "npc":
            await get_npc(db, campaign, source.id)
        else:
            await _get_hook(db, campaign, source.id)
        existing = await db.scalar(
            select(CampaignSceneCard)
            .where(
                CampaignSceneCard.campaign_id == campaign.id,
                CampaignSceneCard.source_kind == source.kind,
                CampaignSceneCard.source_id == source.id,
            )
            .order_by(CampaignSceneCard.id)
            .limit(1)
        )
        if existing is not None:
            if existing.archived:
                existing.archived = False
                await db.flush()
            return existing, False
    count = await db.scalar(
        select(func.count())
        .select_from(CampaignSceneCard)
        .where(CampaignSceneCard.campaign_id == campaign.id)
    )
    if (count or 0) >= MAX_SCENE_CARDS_PER_CAMPAIGN:
        raise ApiError(
            409,
            "scene_card_limit",
            f"A mesa chegou ao limite de {MAX_SCENE_CARDS_PER_CAMPAIGN} cartões de cena.",
            limit=MAX_SCENE_CARDS_PER_CAMPAIGN,
        )
    card = CampaignSceneCard(
        campaign_id=campaign.id,
        kind=body.kind,
        title=body.title,
        body=body.body,
        archived=False,
        revealed=False,
        source_kind=source.kind if source is not None else None,
        source_id=source.id if source is not None else None,
        image_id=body.image_id,
        created_at=utcnow(),
    )
    db.add(card)
    await db.flush()
    return card, True


async def _clear_scene_source(db: AsyncSession, campaign: Campaign, kind: str, source_id: int) -> None:
    # O cartão fica; só perde a origem (um id reaproveitado não aparece como "já na cena").
    await db.execute(
        update(CampaignSceneCard)
        .where(
            CampaignSceneCard.campaign_id == campaign.id,
            CampaignSceneCard.source_kind == kind,
            CampaignSceneCard.source_id == source_id,
        )
        .values(source_kind=None, source_id=None)
        .execution_options(synchronize_session=False)
    )


async def update_scene_card(
    db: AsyncSession, campaign: Campaign, card_id: int, body: SceneCardPatch
) -> CampaignSceneCard:
    ensure_writable(campaign)
    card = await _get_scene_card(db, campaign, card_id)
    fields = body.model_fields_set
    if "kind" in fields and body.kind is not None:
        card.kind = body.kind
    if "title" in fields and body.title is not None:
        card.title = body.title
    if "body" in fields and body.body is not None:
        card.body = body.body
    if "archived" in fields and body.archived is not None:
        card.archived = body.archived
    if "revealed" in fields and body.revealed is not None:
        card.revealed = body.revealed
    if "image_id" in fields:
        if body.image_id is not None:
            await _check_images(db, campaign, {body.image_id})
        card.image_id = body.image_id  # `null` explícito tira a imagem
    if not card.title and card.image_id is None:
        raise RequestValidationError(
            [
                {
                    "type": "value_error",
                    "loc": ("body", "title"),
                    "msg": "Value error, o título só pode ficar vazio em cartão com imagem",
                    "input": card.title,
                }
            ]
        )
    await db.flush()
    return card


async def delete_scene_card(db: AsyncSession, campaign: Campaign, card_id: int) -> None:
    ensure_writable(campaign)
    card = await _get_scene_card(db, campaign, card_id)
    await db.delete(card)


async def _get_threat(db: AsyncSession, campaign: Campaign, threat_id: int) -> CampaignThreat:
    threat = await db.scalar(
        select(CampaignThreat).where(
            CampaignThreat.id == threat_id, CampaignThreat.campaign_id == campaign.id
        )
    )
    if threat is None:
        raise ApiError(404, "threat_not_found", "Ameaça não encontrada.")
    return threat


async def add_threat(db: AsyncSession, campaign: Campaign, body: ThreatCreate) -> CampaignThreat:
    ensure_writable(campaign)
    count = await db.scalar(
        select(func.count())
        .select_from(CampaignThreat)
        .where(CampaignThreat.campaign_id == campaign.id)
    )
    if (count or 0) >= MAX_THREATS_PER_CAMPAIGN:
        raise ApiError(
            409,
            "threat_limit",
            f"A mesa chegou ao limite de {MAX_THREATS_PER_CAMPAIGN} ameaças.",
            limit=MAX_THREATS_PER_CAMPAIGN,
        )
    threat = CampaignThreat(
        campaign_id=campaign.id,
        name=body.name,
        psyche=body.psyche,
        rules=body.rules,
        created_at=utcnow(),
    )
    db.add(threat)
    await db.flush()
    return threat


async def update_threat(
    db: AsyncSession, campaign: Campaign, threat_id: int, body: ThreatPatch
) -> CampaignThreat:
    ensure_writable(campaign)
    threat = await _get_threat(db, campaign, threat_id)
    fields = body.model_fields_set
    if "name" in fields and body.name is not None:
        threat.name = body.name
    if "psyche" in fields:
        threat.psyche = body.psyche  # `null` explícito tira o contador
    if "rules" in fields and body.rules is not None:
        threat.rules = body.rules
    await db.flush()
    return threat


async def delete_threat(db: AsyncSession, campaign: Campaign, threat_id: int) -> None:
    ensure_writable(campaign)
    threat = await _get_threat(db, campaign, threat_id)
    await db.delete(threat)


# --- cenas planejadas (só o mestre) ------------------------------------------------------

MAX_PLANNED_SCENES_PER_CAMPAIGN = 50
CARD_TITLE_MAX = 80
CARD_BODY_MAX = 1000


def _planned_npcs(stored: object) -> list[dict[str, Any]]:
    if not isinstance(stored, list):
        return []
    result: list[dict[str, Any]] = []
    for item in stored:
        if isinstance(item, dict) and isinstance(item.get("name"), str):
            npc_id = item.get("npc_id")
            valid_id = isinstance(npc_id, int) and not isinstance(npc_id, bool)
            result.append({"name": item["name"], "npc_id": npc_id if valid_id else None})
    return result


def _planned_clues(stored: object) -> list[dict[str, Any]]:
    """Pistas como `{title, text, image_id}`; as antigas (texto puro ou sem `title`) vêm com `title` vazio."""
    if not isinstance(stored, list):
        return []
    result: list[dict[str, Any]] = []
    for item in stored:
        if isinstance(item, str):
            result.append({"title": "", "text": item, "image_id": None})
        elif isinstance(item, dict):
            title = item.get("title")
            text = item.get("text")
            image_id = item.get("image_id")
            valid_id = isinstance(image_id, int) and not isinstance(image_id, bool)
            result.append(
                {
                    "title": title if isinstance(title, str) else "",
                    "text": text if isinstance(text, str) else "",
                    "image_id": image_id if valid_id else None,
                }
            )
    return result


def _store_planned_clues(clues: list[PlannedSceneClueIn]) -> list[dict[str, Any]]:
    return [{"title": clue.title, "text": clue.text, "image_id": clue.image_id} for clue in clues]


def planned_scene_out(scene: CampaignPlannedScene) -> PlannedSceneOut:
    return PlannedSceneOut(
        id=scene.id,
        title=scene.title,
        time=scene.time,
        description=scene.description,
        npcs=[PlannedSceneNpcOut(**npc) for npc in _planned_npcs(scene.npcs)],
        clues=[
            PlannedSceneClueOut(
                title=clue["title"],
                text=clue["text"],
                image_id=clue["image_id"],
                image_url=image_url(scene.campaign_id, clue["image_id"]),
            )
            for clue in _planned_clues(scene.clues)
        ],
        done=scene.done,
        playing=scene.playing,
        started_at=iso_utc(scene.started_at) if scene.playing and scene.started_at else None,
        created_at=iso_utc(scene.created_at),
    )


async def _list_planned_scenes(db: AsyncSession, campaign: Campaign) -> list[PlannedSceneOut]:
    scenes = await db.scalars(
        select(CampaignPlannedScene)
        .where(CampaignPlannedScene.campaign_id == campaign.id)
        .order_by(CampaignPlannedScene.created_at, CampaignPlannedScene.id)
    )
    return [planned_scene_out(scene) for scene in scenes]


async def _list_scene_cards(db: AsyncSession, campaign: Campaign) -> list[SceneCardOut]:
    cards = await db.scalars(
        select(CampaignSceneCard)
        .where(CampaignSceneCard.campaign_id == campaign.id)
        .order_by(CampaignSceneCard.created_at, CampaignSceneCard.id)
    )
    items = list(cards)
    portraits = await _npc_portraits(db, campaign, items)
    return [scene_card_out(card, portraits) for card in items]


async def scene_state(db: AsyncSession, campaign: Campaign) -> SceneState:
    state = _atmosphere_state(await _get_atmosphere_row(db, campaign))
    return SceneState(
        clock=state.clock,
        cards=await _list_scene_cards(db, campaign),
        scenes=await _list_planned_scenes(db, campaign),
    )


async def _check_planned_npcs(
    db: AsyncSession, campaign: Campaign, npcs: list[PlannedSceneNpcIn]
) -> None:
    ids = {npc.npc_id for npc in npcs if npc.npc_id is not None}
    if not ids:
        return
    found = set(
        await db.scalars(
            select(CampaignNpc.id).where(
                CampaignNpc.campaign_id == campaign.id, CampaignNpc.id.in_(ids)
            )
        )
    )
    if found != ids:
        raise ApiError(404, "npc_not_found", "NPC não encontrado.")


def _store_planned_npcs(npcs: list[PlannedSceneNpcIn]) -> list[dict[str, Any]]:
    return [{"name": npc.name, "npc_id": npc.npc_id} for npc in npcs]


async def _get_planned_scene(
    db: AsyncSession, campaign: Campaign, scene_id: int
) -> CampaignPlannedScene:
    scene = await db.scalar(
        select(CampaignPlannedScene).where(
            CampaignPlannedScene.id == scene_id, CampaignPlannedScene.campaign_id == campaign.id
        )
    )
    if scene is None:
        raise ApiError(404, "planned_scene_not_found", "Cena não encontrada.")
    return scene


async def add_planned_scene(
    db: AsyncSession, campaign: Campaign, body: PlannedSceneCreate
) -> CampaignPlannedScene:
    ensure_writable(campaign)
    count = await db.scalar(
        select(func.count())
        .select_from(CampaignPlannedScene)
        .where(CampaignPlannedScene.campaign_id == campaign.id)
    )
    if (count or 0) >= MAX_PLANNED_SCENES_PER_CAMPAIGN:
        raise ApiError(
            409,
            "planned_scene_limit",
            f"A mesa chegou ao limite de {MAX_PLANNED_SCENES_PER_CAMPAIGN} cenas planejadas.",
            limit=MAX_PLANNED_SCENES_PER_CAMPAIGN,
        )
    await _check_planned_npcs(db, campaign, body.npcs)
    await _check_images(db, campaign, {c.image_id for c in body.clues if c.image_id is not None})
    scene = CampaignPlannedScene(
        campaign_id=campaign.id,
        title=body.title,
        time=body.time,
        description=body.description,
        npcs=_store_planned_npcs(body.npcs),
        clues=_store_planned_clues(body.clues),
        done=False,
        playing=False,
        started_at=None,
        created_at=utcnow(),
    )
    db.add(scene)
    await db.flush()
    return scene


async def update_planned_scene(
    db: AsyncSession, campaign: Campaign, scene_id: int, body: PlannedScenePatch
) -> CampaignPlannedScene:
    ensure_writable(campaign)
    scene = await _get_planned_scene(db, campaign, scene_id)
    fields = body.model_fields_set
    if scene.playing and fields & {"title", "time", "description", "npcs", "clues"}:
        raise ApiError(
            409, "planned_scene_playing", "Pare a cena antes de editar."
        )
    if "npcs" in fields and body.npcs is not None:
        await _check_planned_npcs(db, campaign, body.npcs)
        scene.npcs = _store_planned_npcs(body.npcs)
    if "title" in fields and body.title is not None:
        scene.title = body.title
    if "time" in fields and body.time is not None:
        scene.time = body.time
    if "description" in fields and body.description is not None:
        scene.description = body.description
    if "clues" in fields and body.clues is not None:
        await _check_images(
            db, campaign, {c.image_id for c in body.clues if c.image_id is not None}
        )
        scene.clues = _store_planned_clues(body.clues)
    if "done" in fields and body.done is not None:
        scene.done = body.done
    await db.flush()
    return scene


async def _stop_scene(db: AsyncSession, campaign: Campaign, scene: CampaignPlannedScene) -> None:
    """Apaga os cartões criados pela cena e limpa o campo Cena do relógio; o horário fica."""
    await db.execute(
        delete(CampaignSceneCard).where(
            CampaignSceneCard.campaign_id == campaign.id,
            CampaignSceneCard.planned_scene_id == scene.id,
        )
    )
    row = await _get_atmosphere_row(db, campaign)
    if row is not None and row.clock_scene == scene.title:
        row.clock_scene = ""
        row.updated_at = utcnow()
    scene.playing = False
    scene.started_at = None
    await db.flush()


def _npc_card_body(npc: CampaignNpc) -> str:
    lines = [part for part in (npc.trope.strip(), npc.note.strip()) if part]
    return "\n".join(lines)[:CARD_BODY_MAX]


def _clue_card(text: str) -> tuple[str, str]:
    if len(text) <= CARD_TITLE_MAX:
        return text, ""
    return text[: CARD_TITLE_MAX - 1] + "…", text[:CARD_BODY_MAX]


async def play_planned_scene(db: AsyncSession, campaign: Campaign, scene_id: int) -> SceneState:
    """Põe a cena no relógio e no quadro. Qualquer erro desfaz tudo (nada é gravado sem commit)."""
    ensure_writable(campaign)
    scene = await _get_planned_scene(db, campaign, scene_id)
    if scene.playing:
        return await scene_state(db, campaign)

    others = await db.scalars(
        select(CampaignPlannedScene).where(
            CampaignPlannedScene.campaign_id == campaign.id,
            CampaignPlannedScene.playing.is_(True),
            CampaignPlannedScene.id != scene.id,
        )
    )
    for other in list(others):
        await _stop_scene(db, campaign, other)

    planned = _planned_npcs(scene.npcs)
    ids = {item["npc_id"] for item in planned if item["npc_id"] is not None}
    npcs_by_id: dict[int, CampaignNpc] = {}
    existing_by_npc: dict[int, CampaignSceneCard] = {}
    if ids:
        for npc in await db.scalars(
            select(CampaignNpc).where(
                CampaignNpc.campaign_id == campaign.id, CampaignNpc.id.in_(ids)
            )
        ):
            npcs_by_id[npc.id] = npc
        for card in await db.scalars(
            select(CampaignSceneCard)
            .where(
                CampaignSceneCard.campaign_id == campaign.id,
                CampaignSceneCard.source_kind == "npc",
                CampaignSceneCard.source_id.in_(ids),
            )
            .order_by(CampaignSceneCard.id)
        ):
            existing_by_npc.setdefault(card.source_id, card)  # type: ignore[arg-type]

    now = utcnow()
    new_cards: list[CampaignSceneCard] = []
    for item in planned:
        npc = npcs_by_id.get(item["npc_id"]) if item["npc_id"] is not None else None
        if npc is not None:
            existing = existing_by_npc.get(npc.id)
            if existing is not None:
                # Já estava no quadro: não duplica nem passa a ser desta cena.
                existing.archived = False
                continue
            new_cards.append(
                CampaignSceneCard(
                    campaign_id=campaign.id,
                    kind="npc",
                    title=npc.name[:CARD_TITLE_MAX],
                    body=_npc_card_body(npc),
                    archived=False,
                    revealed=False,
                    source_kind="npc",
                    source_id=npc.id,
                    planned_scene_id=scene.id,
                    created_at=now,
                )
            )
        else:
            new_cards.append(
                CampaignSceneCard(
                    campaign_id=campaign.id,
                    kind="npc",
                    title=item["name"][:CARD_TITLE_MAX],
                    body="",
                    archived=False,
                    revealed=False,
                    planned_scene_id=scene.id,
                    created_at=now,
                )
            )
    for clue in _planned_clues(scene.clues):
        if clue["title"]:
            title, body = clue["title"][:CARD_TITLE_MAX], clue["text"][:CARD_BODY_MAX]
        else:
            title, body = _clue_card(clue["text"])
        if not title and not body and clue["image_id"] is None:
            continue  # pista sem nome, texto e imagem não vira cartão
        new_cards.append(
            CampaignSceneCard(
                campaign_id=campaign.id,
                kind="clue",
                title=title,
                body=body,
                archived=False,
                revealed=False,
                planned_scene_id=scene.id,
                image_id=clue["image_id"],
                created_at=now,
            )
        )

    count = await db.scalar(
        select(func.count())
        .select_from(CampaignSceneCard)
        .where(CampaignSceneCard.campaign_id == campaign.id)
    )
    if (count or 0) + len(new_cards) > MAX_SCENE_CARDS_PER_CAMPAIGN:
        raise ApiError(
            409,
            "scene_card_limit",
            f"A mesa chegou ao limite de {MAX_SCENE_CARDS_PER_CAMPAIGN} cartões de cena.",
            limit=MAX_SCENE_CARDS_PER_CAMPAIGN,
        )
    db.add_all(new_cards)

    row = await _get_atmosphere_row(db, campaign)
    if row is None:
        row = CampaignAtmosphere(
            campaign_id=campaign.id,
            clock_day="",
            clock_time="",
            clock_scene="",
            clock_date=None,
            notes="",
            updated_at=now,
        )
        db.add(row)
    row.clock_scene = scene.title
    if scene.time:
        row.clock_time = scene.time
    row.updated_at = now
    scene.playing = True
    scene.started_at = now
    await db.flush()
    return await scene_state(db, campaign)


async def stop_planned_scene(db: AsyncSession, campaign: Campaign, scene_id: int) -> SceneState:
    ensure_writable(campaign)
    scene = await _get_planned_scene(db, campaign, scene_id)
    if scene.playing:
        await _stop_scene(db, campaign, scene)
    return await scene_state(db, campaign)


async def delete_planned_scene(db: AsyncSession, campaign: Campaign, scene_id: int) -> SceneState:
    ensure_writable(campaign)
    scene = await _get_planned_scene(db, campaign, scene_id)
    if scene.playing:
        await _stop_scene(db, campaign, scene)
    await db.delete(scene)
    await db.flush()
    return await scene_state(db, campaign)


async def _clear_planned_npc(db: AsyncSession, campaign: Campaign, npc_id: int) -> None:
    # O nome fica na cena; só perde o vínculo com o NPC apagado.
    scenes = await db.scalars(
        select(CampaignPlannedScene).where(CampaignPlannedScene.campaign_id == campaign.id)
    )
    for scene in scenes:
        items = _planned_npcs(scene.npcs)
        if any(item["npc_id"] == npc_id for item in items):
            scene.npcs = [
                {**item, "npc_id": None} if item["npc_id"] == npc_id else item for item in items
            ]


# --- imagens da cena (só o mestre) -------------------------------------------------------

MAX_IMAGES_PER_CAMPAIGN = 200
# Imagem sem uso mais nova que isto fica: pode estar num modal ainda aberto.
UNUSED_IMAGE_GRACE = timedelta(hours=1)


async def _check_images(db: AsyncSession, campaign: Campaign, ids: set[int]) -> None:
    if not ids:
        return
    found = set(
        await db.scalars(
            select(CampaignImage.id).where(
                CampaignImage.campaign_id == campaign.id, CampaignImage.id.in_(ids)
            )
        )
    )
    if found != ids:
        raise ApiError(404, "image_not_found", "Imagem não encontrada.")


async def get_image(db: AsyncSession, campaign: Campaign, image_id: int) -> CampaignImage:
    image = await db.scalar(
        select(CampaignImage).where(
            CampaignImage.id == image_id, CampaignImage.campaign_id == campaign.id
        )
    )
    if image is None:
        raise ApiError(404, "image_not_found", "Imagem não encontrada.")
    return image


async def ensure_image_room(db: AsyncSession, campaign: Campaign) -> None:
    ensure_writable(campaign)
    count = await db.scalar(
        select(func.count())
        .select_from(CampaignImage)
        .where(CampaignImage.campaign_id == campaign.id)
    )
    if (count or 0) >= MAX_IMAGES_PER_CAMPAIGN:
        raise ApiError(
            409,
            "image_limit",
            f"A mesa chegou ao limite de {MAX_IMAGES_PER_CAMPAIGN} imagens.",
            limit=MAX_IMAGES_PER_CAMPAIGN,
        )


async def add_image(db: AsyncSession, campaign: Campaign, filename: str) -> CampaignImage:
    image = CampaignImage(campaign_id=campaign.id, filename=filename, created_at=utcnow())
    db.add(image)
    await db.flush()
    return image


async def cleanup_unused_images(db: AsyncSession, campaign: Campaign) -> list[str]:
    """Apaga as imagens que nenhum cartão nem pista de cena planejada usa (mais velhas que 1 h).

    Devolve os nomes dos arquivos, para remover depois do `commit`.
    """
    used: set[int] = set(
        await db.scalars(
            select(CampaignSceneCard.image_id).where(
                CampaignSceneCard.campaign_id == campaign.id,
                CampaignSceneCard.image_id.is_not(None),
            )
        )
    )
    for clues in await db.scalars(
        select(CampaignPlannedScene.clues).where(CampaignPlannedScene.campaign_id == campaign.id)
    ):
        used.update(c["image_id"] for c in _planned_clues(clues) if c["image_id"] is not None)
    cutoff = utcnow() - UNUSED_IMAGE_GRACE
    stale = list(
        await db.scalars(
            select(CampaignImage).where(
                CampaignImage.campaign_id == campaign.id, CampaignImage.created_at < cutoff
            )
        )
    )
    files: list[str] = []
    for image in stale:
        if image.id not in used:
            files.append(image.filename)
            await db.delete(image)
    if files:
        await db.flush()
    return files
