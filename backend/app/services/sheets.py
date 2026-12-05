"""CRUD de fichas com posse e controle de versão."""

import uuid

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import iso_utc, utcnow
from app.core.errors import ApiError
from app.db.models import Campaign, CampaignMember, Sheet, User
from app.schemas.sheet import SheetData, SheetOut, SheetSummary, upgrade_stored_data


def sheet_not_found() -> ApiError:
    # Mesmo erro para ficha inexistente e ficha de outro dono.
    return ApiError(404, "sheet_not_found", "Ficha não encontrada.")


def portrait_url(sheet: Sheet) -> str | None:
    if not sheet.portrait_file:
        return None
    return f"/api/sheets/{sheet.id}/portrait?v={sheet.portrait_rev}"


def _age(sheet: Sheet) -> int | None:
    identity = sheet.data.get("identity") if isinstance(sheet.data, dict) else None
    age = identity.get("age") if isinstance(identity, dict) else None
    return age if isinstance(age, int) and not isinstance(age, bool) else None


def to_summary(sheet: Sheet, campaign_name: str | None = None) -> SheetSummary:
    return SheetSummary(
        id=sheet.id,
        kind=sheet.kind,
        name=sheet.name,
        archetype=sheet.archetype,
        age=_age(sheet),
        campaign_id=sheet.campaign_id,
        campaign_name=campaign_name if sheet.campaign_id is not None else None,
        portrait_url=portrait_url(sheet),
        version=sheet.version,
        updated_at=iso_utc(sheet.updated_at),
    )


def to_out(sheet: Sheet, campaign_name: str | None = None) -> SheetOut:
    return SheetOut(
        **to_summary(sheet, campaign_name).model_dump(),
        owner_id=sheet.owner_id,
        created_at=iso_utc(sheet.created_at),
        data=SheetData.model_validate(upgrade_stored_data(sheet.data)),
    )


async def campaign_names(db: AsyncSession, sheets: list[Sheet]) -> dict[int, str]:
    """Nome da mesa de cada ficha vinculada (uma consulta só)."""
    ids = {s.campaign_id for s in sheets if s.campaign_id is not None}
    if not ids:
        return {}
    rows = await db.execute(select(Campaign.id, Campaign.name).where(Campaign.id.in_(ids)))
    return {row.id: row.name for row in rows}


async def campaign_name_of(db: AsyncSession, sheet: Sheet) -> str | None:
    if sheet.campaign_id is None:
        return None
    return (await campaign_names(db, [sheet])).get(sheet.campaign_id)


async def get_owned_sheet(db: AsyncSession, user: User, sheet_id: str) -> Sheet:
    sheet = await db.scalar(select(Sheet).where(Sheet.id == sheet_id, Sheet.owner_id == user.id))
    if sheet is None:
        raise sheet_not_found()
    return sheet


async def get_owned_sheet_or_member_view(db: AsyncSession, user: User, sheet_id: str) -> Sheet:
    """Ficha do dono, ou de quem é membro da mesa a que ela está vinculada (só para o retrato)."""
    sheet = await db.scalar(select(Sheet).where(Sheet.id == sheet_id))
    if sheet is None:
        raise sheet_not_found()
    if sheet.owner_id == user.id:
        return sheet
    if sheet.campaign_id is not None:
        member = await db.scalar(
            select(CampaignMember.user_id).where(
                CampaignMember.campaign_id == sheet.campaign_id, CampaignMember.user_id == user.id
            )
        )
        if member is not None:
            return sheet
    raise sheet_not_found()


async def list_sheets(db: AsyncSession, user: User) -> list[Sheet]:
    result = await db.scalars(
        select(Sheet)
        .where(Sheet.owner_id == user.id)
        .order_by(Sheet.updated_at.desc(), Sheet.created_at.desc())
    )
    return list(result)


async def create_sheet(db: AsyncSession, user: User, data: SheetData, max_sheets: int) -> Sheet:
    count = await db.scalar(select(func.count()).select_from(Sheet).where(Sheet.owner_id == user.id))
    if (count or 0) >= max_sheets:
        raise ApiError(
            409,
            "sheet_limit_reached",
            f"Você chegou ao limite de {max_sheets} fichas. Apague uma para criar outra.",
            limit=max_sheets,
        )
    sanitize_targets(data, set())  # ficha nova não tem mesa: nenhuma relação aponta para ficha
    now = utcnow()
    sheet = Sheet(
        id=str(uuid.uuid4()),
        owner_id=user.id,
        kind="pc",
        name=data.identity.name,
        archetype=data.identity.archetype,
        version=1,
        portrait_rev=0,
        data=data.model_dump(mode="json"),
        created_at=now,
        updated_at=now,
    )
    db.add(sheet)
    await db.flush()
    return sheet


async def update_sheet(
    db: AsyncSession,
    user: User,
    sheet_id: str,
    version: int,
    data: SheetData,
    gm_campaign_id: int | None = None,
) -> Sheet:
    """Grava a ficha. Do dono (padrão) ou, com `gm_campaign_id`, do mestre dessa mesa
    (a ficha precisa estar vinculada a ela; dono e vínculo nunca mudam aqui)."""
    scope = (
        (Sheet.owner_id == user.id)
        if gm_campaign_id is None
        else (Sheet.campaign_id == gm_campaign_id)
    )
    row = (
        await db.execute(select(Sheet.campaign_id).where(Sheet.id == sheet_id, scope))
    ).one_or_none()
    if row is None:
        raise sheet_not_found()
    valid: set[str] = set()
    if row.campaign_id is not None:
        rows = await db.scalars(
            select(Sheet.id).where(Sheet.campaign_id == row.campaign_id, Sheet.id != sheet_id)
        )
        valid = set(rows)
    sanitize_targets(data, valid)
    # Conferência e incremento da versão no mesmo UPDATE: sem janela para sobrescrita silenciosa.
    result = await db.execute(
        update(Sheet)
        .where(Sheet.id == sheet_id, scope, Sheet.version == version)
        .values(
            data=data.model_dump(mode="json"),
            name=data.identity.name,
            archetype=data.identity.archetype,
            version=Sheet.version + 1,
            updated_at=utcnow(),
        )
        .execution_options(synchronize_session=False)
    )
    if result.rowcount == 0:
        current = await db.scalar(select(Sheet.version).where(Sheet.id == sheet_id, scope))
        if current is None:
            raise sheet_not_found()
        raise ApiError(
            409,
            "version_conflict",
            "A ficha foi alterada em outro lugar.",
            current_version=current,
        )
    sheet = await db.scalar(
        select(Sheet)
        .where(Sheet.id == sheet_id)
        .execution_options(populate_existing=True)
    )
    assert sheet is not None
    return sheet


# --- vínculo entre relações e fichas da mesa (contrato de campanhas, seção 4) -----------


def sanitize_targets(data: SheetData, valid_ids: set[str]) -> None:
    """Zera todo `target_sheet_id` que não seja o de outra ficha da mesma mesa (muda `data` no lugar)."""
    for rel in data.relationships:
        if rel.target_sheet_id is not None and rel.target_sheet_id not in valid_ids:
            rel.target_sheet_id = None


def _clean_relationships(raw: object, drop_all: bool, drop_ids: set[str]) -> tuple[object, bool]:
    """Devolve (dado novo, mudou?). Nunca altera o dicionário recebido."""
    if not isinstance(raw, dict) or not isinstance(raw.get("relationships"), list):
        return raw, False
    changed = False
    rels: list[object] = []
    for rel in raw["relationships"]:
        if (
            isinstance(rel, dict)
            and rel.get("target_sheet_id") is not None
            and (drop_all or rel.get("target_sheet_id") in drop_ids)
        ):
            rel = {**rel, "target_sheet_id": None}
            changed = True
        rels.append(rel)
    if not changed:
        return raw, False
    return {**raw, "relationships": rels}, True


async def detach_sheets(db: AsyncSession, campaign_id: int, sheet_ids: list[str]) -> None:
    """Desvincula fichas da mesa e limpa os `target_sheet_id` envolvidos, na mesma transação.

    Não muda `version` nem `updated_at` das fichas (o UPDATE só toca `data` e `campaign_id`).
    """
    if not sheet_ids:
        return
    removed = set(sheet_ids)
    rows = await db.execute(select(Sheet.id, Sheet.data).where(Sheet.campaign_id == campaign_id))
    for row in rows.all():
        new_data, changed = _clean_relationships(row.data, row.id in removed, removed)
        if changed:
            await db.execute(
                update(Sheet)
                .where(Sheet.id == row.id)
                .values(data=new_data)
                .execution_options(synchronize_session=False)
            )
    await db.execute(
        update(Sheet)
        .where(Sheet.id.in_(removed), Sheet.campaign_id == campaign_id)
        .values(campaign_id=None)
        .execution_options(synchronize_session=False)
    )
