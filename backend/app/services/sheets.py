"""CRUD de fichas com posse e controle de versão."""

import uuid

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import iso_utc, utcnow
from app.core.errors import ApiError
from app.db.models import Sheet, User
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


def to_summary(sheet: Sheet) -> SheetSummary:
    return SheetSummary(
        id=sheet.id,
        kind=sheet.kind,
        name=sheet.name,
        archetype=sheet.archetype,
        age=_age(sheet),
        campaign_id=sheet.campaign_id,
        portrait_url=portrait_url(sheet),
        version=sheet.version,
        updated_at=iso_utc(sheet.updated_at),
    )


def to_out(sheet: Sheet) -> SheetOut:
    return SheetOut(
        **to_summary(sheet).model_dump(),
        owner_id=sheet.owner_id,
        created_at=iso_utc(sheet.created_at),
        data=SheetData.model_validate(upgrade_stored_data(sheet.data)),
    )


async def get_owned_sheet(db: AsyncSession, user: User, sheet_id: str) -> Sheet:
    sheet = await db.scalar(select(Sheet).where(Sheet.id == sheet_id, Sheet.owner_id == user.id))
    if sheet is None:
        raise sheet_not_found()
    return sheet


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
    db: AsyncSession, user: User, sheet_id: str, version: int, data: SheetData
) -> Sheet:
    # Conferência e incremento da versão no mesmo UPDATE: sem janela para sobrescrita silenciosa.
    result = await db.execute(
        update(Sheet)
        .where(Sheet.id == sheet_id, Sheet.owner_id == user.id, Sheet.version == version)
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
        current = await db.scalar(
            select(Sheet.version).where(Sheet.id == sheet_id, Sheet.owner_id == user.id)
        )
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
