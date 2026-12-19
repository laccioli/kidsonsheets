"""Mesas: papéis, convite, vínculo de fichas e os dois cartões (público e rápido).

Os cartões são montados por funções com lista fechada de campos: o resto da ficha nunca
entra na resposta de quem não pode ver.
"""

import secrets

from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import iso_utc, utcnow
from app.core.config import Settings
from app.core.errors import ApiError
from app.core.security import LoginRateLimiter
from app.db.models import Campaign, CampaignMember, CampaignRoll, Sheet, User
from app.schemas.campaign import (
    CampaignCreate,
    CampaignOut,
    CampaignPatch,
    CampaignSummary,
    MemberOut,
    PublicSheetCard,
    QuickSheetCard,
    RollCreate,
    RollList,
    RollOut,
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


async def delete_campaign(db: AsyncSession, campaign: Campaign) -> None:
    linked = list(await db.scalars(select(Sheet.id).where(Sheet.campaign_id == campaign.id)))
    await sheets_service.detach_sheets(db, campaign.id, linked)
    # O FK já apaga em cascata; o DELETE explícito não depende do PRAGMA da conexão.
    await db.execute(delete(CampaignRoll).where(CampaignRoll.campaign_id == campaign.id))
    await db.execute(delete(CampaignMember).where(CampaignMember.campaign_id == campaign.id))
    await db.execute(delete(Campaign).where(Campaign.id == campaign.id))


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
