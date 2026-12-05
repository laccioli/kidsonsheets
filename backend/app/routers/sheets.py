"""Rotas de fichas e retratos. Toda rota exige sessão; ficha de outro dono responde 404."""

from pathlib import Path

from fastapi import APIRouter, Depends, Request, Response, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse
from sqlalchemy import delete, update
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.datastructures import UploadFile

from app.core.clock import utcnow
from app.core.errors import ApiError
from app.db.engine import get_db
from app.db.models import Campaign, Sheet, User
from app.schemas.sheet import PortraitOut, SheetCreate, SheetOut, SheetSummary, SheetUpdate
from app.services import portraits
from app.services import sheets as sheets_service
from app.services.auth import get_current_user

router = APIRouter(prefix="/sheets", tags=["sheets"])


def _media_dir(request: Request) -> Path:
    return request.app.state.settings.media_dir


@router.get("", response_model=list[SheetSummary])
async def list_sheets(
    user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> list[SheetSummary]:
    sheets = await sheets_service.list_sheets(db, user)
    names = await sheets_service.campaign_names(db, sheets)
    return [sheets_service.to_summary(s, names.get(s.campaign_id)) for s in sheets]


@router.post("", status_code=status.HTTP_201_CREATED, response_model=SheetOut)
async def create_sheet(
    body: SheetCreate,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> SheetOut:
    max_sheets = request.app.state.settings.max_sheets_per_user
    sheet = await sheets_service.create_sheet(db, user, body.data, max_sheets)
    await db.commit()
    return sheets_service.to_out(sheet)


@router.get("/{sheet_id}", response_model=SheetOut)
async def get_sheet(
    sheet_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> SheetOut:
    sheet = await sheets_service.get_owned_sheet(db, user, sheet_id)
    return sheets_service.to_out(sheet, await sheets_service.campaign_name_of(db, sheet))


@router.put("/{sheet_id}", response_model=SheetOut)
async def update_sheet(
    sheet_id: str,
    body: SheetUpdate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> SheetOut:
    sheet = await sheets_service.update_sheet(db, user, sheet_id, body.version, body.data)
    await db.commit()
    return sheets_service.to_out(sheet, await sheets_service.campaign_name_of(db, sheet))


@router.delete("/{sheet_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_sheet(
    sheet_id: str,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    sheet = await sheets_service.get_owned_sheet(db, user, sheet_id)
    portrait_file = sheet.portrait_file
    if sheet.campaign_id is not None:
        await sheets_service.detach_sheets(db, sheet.campaign_id, [sheet.id])
        await db.execute(
            update(Campaign).where(Campaign.id == sheet.campaign_id).values(updated_at=utcnow())
        )
    await db.execute(delete(Sheet).where(Sheet.id == sheet.id))
    await db.commit()
    portraits.remove_portrait_file(_media_dir(request), portrait_file)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/{sheet_id}/portrait",
    response_model=PortraitOut,
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {
                "multipart/form-data": {
                    "schema": {
                        "type": "object",
                        "required": ["file"],
                        "properties": {"file": {"type": "string", "format": "binary"}},
                    }
                }
            },
        }
    },
)
async def upload_portrait(
    sheet_id: str,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PortraitOut:
    # O corpo é lido à mão (sem parâmetro UploadFile) para conferir posse e tamanho antes de lê-lo.
    sheet = await sheets_service.get_owned_sheet(db, user, sheet_id)
    settings = request.app.state.settings
    max_bytes: int = settings.max_portrait_bytes
    portraits.check_content_length(request.headers.get("content-length"), max_bytes)

    async with request.form(max_files=1, max_fields=10) as form:
        upload = form.get("file")
        if not isinstance(upload, UploadFile):
            raise RequestValidationError(
                [{"type": "missing", "loc": ("body", "file"), "msg": "Field required", "input": None}]
            )
        content = await portraits.read_limited(upload, max_bytes)

    old_file = sheet.portrait_file
    filename = await portraits.save_portrait(settings.media_dir, sheet.id, content)
    await db.execute(
        update(Sheet)
        .where(Sheet.id == sheet.id)
        .values(portrait_file=filename, portrait_rev=Sheet.portrait_rev + 1, updated_at=utcnow())
        .execution_options(synchronize_session=False)
    )
    await db.commit()
    if old_file and old_file != filename:
        portraits.remove_portrait_file(settings.media_dir, old_file)
    await db.refresh(sheet)
    url = sheets_service.portrait_url(sheet)
    assert url is not None
    return PortraitOut(portrait_url=url)


@router.get("/{sheet_id}/portrait")
async def get_portrait(
    sheet_id: str,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FileResponse:
    sheet = await sheets_service.get_owned_sheet_or_member_view(db, user, sheet_id)
    path = portraits.portrait_path(_media_dir(request), sheet.portrait_file) if sheet.portrait_file else None
    if path is None or not path.is_file():
        raise ApiError(404, "portrait_not_found", "Esta ficha não tem retrato.")
    return FileResponse(
        path,
        media_type=portraits.media_type_for(path.name),
        headers={
            "Cache-Control": "private, max-age=31536000, immutable",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.delete("/{sheet_id}/portrait", status_code=status.HTTP_204_NO_CONTENT)
async def delete_portrait(
    sheet_id: str,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    sheet = await sheets_service.get_owned_sheet(db, user, sheet_id)
    old_file = sheet.portrait_file
    if old_file:
        await db.execute(
            update(Sheet)
            .where(Sheet.id == sheet.id)
            .values(portrait_file=None, updated_at=utcnow())
            .execution_options(synchronize_session=False)
        )
        await db.commit()
        portraits.remove_portrait_file(_media_dir(request), old_file)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
