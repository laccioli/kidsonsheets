"""Rotas do quadro de investigação. Mestre e jogadores da mesa têm o mesmo direito aqui."""

from pathlib import Path

from fastapi import APIRouter, Depends, Query, Request, Response, WebSocket, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse
from pydantic import ValidationError
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.datastructures import UploadFile
from starlette.requests import HTTPConnection

from app.core.errors import ApiError
from app.db.engine import get_db
from app.db.models import User
from app.schemas.board import (
    BoardItemCreate,
    BoardItemPatch,
    BoardItemSaved,
    BoardLinkCreate,
    BoardLinkPatch,
    BoardLinkSaved,
    BoardOut,
    BoardPhotoFields,
    BoardRev,
)
from app.services import board as svc
from app.services import board_gate, portraits
from app.services.auth import get_current_user
from app.services.board_live import CLOSE_NOT_ALLOWED, CLOSE_POLICY, BoardLive
from app.services.campaigns import get_campaign_and_member

router = APIRouter(prefix="/campaigns/{campaign_id}/board", tags=["board"])


def _media_dir(request: Request) -> Path:
    return request.app.state.settings.media_dir


def _live(connection: HTTPConnection) -> BoardLive:
    return connection.app.state.board_live


# `exclude_unset`: sem mudança, a resposta leva só `rev` e `changed`.
@router.get("", response_model=BoardOut, response_model_exclude_unset=True)
async def get_board(
    campaign_id: int,
    response: Response,
    since: int = Query(default=0, ge=0),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> BoardOut:
    campaign, _ = await get_campaign_and_member(db, user, campaign_id)
    response.headers["Cache-Control"] = "no-store"
    return await svc.get_board(db, campaign, since)


# --- peças -------------------------------------------------------------------------------


@router.post("/items", status_code=status.HTTP_201_CREATED, response_model=BoardItemSaved)
async def add_item(
    campaign_id: int,
    body: BoardItemCreate,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> BoardItemSaved:
    campaign, _ = await get_campaign_and_member(db, user, campaign_id)
    rev, item = await svc.add_item(db, user, campaign, body)
    await db.commit()
    _live(request).announce(campaign_id, rev)
    return BoardItemSaved(rev=rev, item=svc.item_out(item))


@router.post(
    "/photos",
    status_code=status.HTTP_201_CREATED,
    response_model=BoardItemSaved,
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {
                "multipart/form-data": {
                    "schema": {
                        "type": "object",
                        "required": ["file", "x", "y", "w", "rotation"],
                        "properties": {
                            "file": {"type": "string", "format": "binary"},
                            "x": {"type": "number"},
                            "y": {"type": "number"},
                            "w": {"type": "number"},
                            "rotation": {"type": "number"},
                            "title": {"type": "string"},
                            "frame": {"type": "string", "enum": ["", "plain"]},
                            "crop": {
                                "type": "string",
                                "description": "JSON com x, y, w e h, em fração da imagem (0 a 1).",
                            },
                        },
                    }
                }
            },
        }
    },
)
async def add_photo(
    campaign_id: int,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> BoardItemSaved:
    # Corpo lido à mão para conferir acesso, limite e tamanho antes de lê-lo.
    campaign, _ = await get_campaign_and_member(db, user, campaign_id)
    await svc.ensure_photo_room(db, campaign)
    settings = request.app.state.settings
    max_bytes: int = settings.max_board_image_bytes
    portraits.check_content_length(request.headers.get("content-length"), max_bytes)

    async with request.form(max_files=1, max_fields=10) as form:
        upload = form.get("file")
        if not isinstance(upload, UploadFile):
            raise RequestValidationError(
                [{"type": "missing", "loc": ("body", "file"), "msg": "Field required", "input": None}]
            )
        try:
            fields = BoardPhotoFields.model_validate(
                {key: value for key, value in form.items() if key != "file"}
            )
        except ValidationError as exc:
            raise RequestValidationError(
                [{**error, "loc": ("body", *error["loc"])} for error in exc.errors(include_url=False)]
            ) from None
        content = await portraits.read_limited(upload, max_bytes)

    filename = await portraits.save_board_image(settings.media_dir, campaign.id, content)
    try:
        rev, item = await svc.add_photo(db, user, campaign, fields, filename)
        await db.commit()
    except Exception:
        portraits.remove_board_image_file(settings.media_dir, filename)
        raise
    _live(request).announce(campaign_id, rev)
    return BoardItemSaved(rev=rev, item=svc.item_out(item))


@router.patch("/items/{item_id}", response_model=BoardItemSaved)
async def update_item(
    campaign_id: int,
    item_id: int,
    body: BoardItemPatch,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> BoardItemSaved:
    campaign, _ = await get_campaign_and_member(db, user, campaign_id)
    rev, item = await svc.update_item(db, user, campaign, item_id, body)
    await db.commit()
    _live(request).announce(campaign_id, rev)
    return BoardItemSaved(rev=rev, item=svc.item_out(item))


@router.delete("/items/{item_id}", response_model=BoardRev)
async def delete_item(
    campaign_id: int,
    item_id: int,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> BoardRev:
    campaign, _ = await get_campaign_and_member(db, user, campaign_id)
    rev, image_file = await svc.delete_item(db, campaign, item_id)
    await db.commit()
    _live(request).announce(campaign_id, rev)
    portraits.remove_board_image_file(_media_dir(request), image_file)
    return BoardRev(rev=rev)


# --- linhas ------------------------------------------------------------------------------


@router.post("/links", status_code=status.HTTP_201_CREATED, response_model=BoardLinkSaved)
async def add_link(
    campaign_id: int,
    body: BoardLinkCreate,
    request: Request,
    response: Response,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> BoardLinkSaved:
    campaign, _ = await get_campaign_and_member(db, user, campaign_id)
    rev, link, created = await svc.add_link(db, campaign, body)
    await db.commit()
    _live(request).announce(campaign_id, rev)
    if not created:
        # Par já ligado: devolve a linha que existia.
        response.status_code = status.HTTP_200_OK
    return BoardLinkSaved(rev=rev, link=svc.link_out(link))


@router.patch("/links/{link_id}", response_model=BoardLinkSaved)
async def update_link(
    campaign_id: int,
    link_id: int,
    body: BoardLinkPatch,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> BoardLinkSaved:
    campaign, _ = await get_campaign_and_member(db, user, campaign_id)
    rev, link = await svc.update_link(db, campaign, link_id, body.label)
    await db.commit()
    _live(request).announce(campaign_id, rev)
    return BoardLinkSaved(rev=rev, link=svc.link_out(link))


@router.delete("/links/{link_id}", response_model=BoardRev)
async def delete_link(
    campaign_id: int,
    link_id: int,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> BoardRev:
    campaign, _ = await get_campaign_and_member(db, user, campaign_id)
    rev = await svc.delete_link(db, campaign, link_id)
    await db.commit()
    _live(request).announce(campaign_id, rev)
    return BoardRev(rev=rev)


# --- ao vivo -----------------------------------------------------------------------------


# Sem `Depends` de banco ou de usuário: a dependência ficaria aberta pela vida inteira da conexão.
@router.websocket("/live")
async def board_live(websocket: WebSocket, campaign_id: int) -> None:
    if not board_gate.same_origin(websocket):
        await websocket.close(code=CLOSE_POLICY)
        return
    sessionmaker = websocket.app.state.sessionmaker
    token = board_gate.session_token(websocket)
    guest = await board_gate.admit(sessionmaker, token, campaign_id)
    # Aceita também quem vai ser recusado: antes disso a tela não consegue ler o código.
    await websocket.accept()
    if guest is None:
        await websocket.close(code=CLOSE_NOT_ALLOWED)
        return
    await _live(websocket).serve(
        websocket, campaign_id, guest, lambda: board_gate.admit(sessionmaker, token, campaign_id)
    )


# --- fotos -------------------------------------------------------------------------------


@router.get("/images/{name}")
async def get_image(
    campaign_id: int,
    name: str,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FileResponse:
    campaign, _ = await get_campaign_and_member(db, user, campaign_id)
    filename = await svc.check_image(db, campaign, name)
    path = portraits.board_image_path(_media_dir(request), filename)
    if not path.is_file():
        raise ApiError(404, "image_not_found", "Imagem não encontrada.")
    return FileResponse(
        path,
        media_type=portraits.media_type_for(path.name),
        headers={
            "Cache-Control": "private, max-age=31536000, immutable",
            "X-Content-Type-Options": "nosniff",
        },
    )
