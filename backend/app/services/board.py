"""Quadro de investigação da mesa: peças, linhas e a revisão usada na leitura incremental.

Toda gravação começa por `_lock`: a trava de escrita do SQLite fica com esta transação até o
`commit`, então limites, `z` e pares repetidos são conferidos sem corrida entre jogadores.
"""

import re
from typing import Any

from fastapi.exceptions import RequestValidationError
from sqlalchemy import and_, delete, func, or_, select, update
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import iso_utc, utcnow
from app.core.errors import ApiError
from app.db.models import (
    Campaign,
    CampaignBoard,
    CampaignBoardItem,
    CampaignBoardLink,
    CampaignMember,
    Sheet,
    User,
)
from app.schemas.board import (
    DEFAULT_NOTE_COLOR,
    BoardItemCreate,
    BoardItemOut,
    BoardItemPatch,
    BoardLinkCreate,
    BoardLinkOut,
    BoardOut,
    BoardPhotoFields,
)
from app.services.campaigns import campaign_not_found, ensure_writable

MAX_BOARD_ITEMS = 300
MAX_BOARD_LINKS = 600
MAX_BOARD_PHOTOS = 80
MAX_AUTHOR_CHARS = 60

# Campos de conteúdo que cada tipo de peça usa. A letra (`font`, `bold`...) vale para todos.
KIND_FIELDS: dict[str, frozenset[str]] = {
    "note": frozenset({"color", "body"}),
    "photo": frozenset({"title", "frame", "crop"}),
    "text": frozenset({"title"}),
    "clipping": frozenset({"title", "body"}),
}
CONTENT_FIELDS = ("color", "title", "body")
PHOTO_FIELDS = ("frame", "crop")


def _invalid(field: str, message: str, value: object) -> RequestValidationError:
    return RequestValidationError(
        [
            {
                "type": "value_error",
                "loc": ("body", field),
                "msg": f"Value error, {message}",
                "input": value,
            }
        ]
    )


def _image_not_found() -> ApiError:
    return ApiError(404, "image_not_found", "Imagem não encontrada.")


# --- respostas ---------------------------------------------------------------------------


def item_out(item: CampaignBoardItem) -> BoardItemOut:
    image_url = None
    if item.kind == "photo" and item.image_file:
        image_url = f"/api/campaigns/{item.campaign_id}/board/images/{item.image_file}"
    return BoardItemOut(
        id=item.id,
        kind=item.kind,  # type: ignore[arg-type]
        x=item.x,
        y=item.y,
        w=item.w,
        rotation=item.rotation,
        z=item.z,
        color=item.color,
        title=item.title,
        body=item.body,
        image_url=image_url,
        frame=item.frame,  # type: ignore[arg-type]
        crop=item.crop,  # type: ignore[arg-type]
        author=item.author,
        font=item.font,
        bold=item.bold,
        italic=item.italic,
        underline=item.underline,
        rev=item.rev,
        created_at=iso_utc(item.created_at),
        updated_at=iso_utc(item.updated_at),
    )


def link_out(link: CampaignBoardLink) -> BoardLinkOut:
    return BoardLinkOut(id=link.id, a_id=link.a_id, b_id=link.b_id, label=link.label, rev=link.rev)


# --- revisão -----------------------------------------------------------------------------


async def _current_rev(db: AsyncSession, campaign: Campaign) -> int:
    rev = await db.scalar(select(CampaignBoard.rev).where(CampaignBoard.campaign_id == campaign.id))
    return rev or 0


async def _lock(db: AsyncSession, campaign: Campaign) -> None:
    """Cria a linha do quadro se faltar e segura a trava de escrita até o fim da transação."""
    ensure_writable(campaign)
    try:
        await db.execute(
            sqlite_insert(CampaignBoard)
            .values(campaign_id=campaign.id, rev=0)
            .on_conflict_do_nothing()
        )
    except IntegrityError:
        # A mesa foi apagada depois da conferência de acesso.
        await db.rollback()
        raise campaign_not_found() from None
    # Relê com a trava na mão: a mesa pode ter sido arquivada durante o envio de uma foto.
    await db.refresh(campaign, ["archived_at"])
    ensure_writable(campaign)


async def _bump(db: AsyncSession, campaign: Campaign) -> int:
    """Soma 1 na revisão e devolve o número novo. Só depois de `_lock`."""
    rev = await db.scalar(
        update(CampaignBoard)
        .where(CampaignBoard.campaign_id == campaign.id)
        .values(rev=CampaignBoard.rev + 1)
        .returning(CampaignBoard.rev)
        .execution_options(synchronize_session=False)
    )
    assert rev is not None
    return rev


# --- leitura -----------------------------------------------------------------------------


async def get_board(db: AsyncSession, campaign: Campaign, since: int) -> BoardOut:
    # A revisão é lida antes do resto: o que entrar no meio volta na próxima busca, nada se perde.
    rev = await _current_rev(db, campaign)
    if since > rev:
        since = 0  # banco restaurado de uma cópia mais antiga
    # `since=0` é a primeira leitura e sempre vem completa, também no quadro nunca usado.
    if since == rev and since > 0:
        return BoardOut(rev=rev, changed=False)
    items = await db.scalars(
        select(CampaignBoardItem)
        .where(CampaignBoardItem.campaign_id == campaign.id, CampaignBoardItem.rev > since)
        .order_by(CampaignBoardItem.id)
    )
    links = await db.scalars(
        select(CampaignBoardLink)
        .where(CampaignBoardLink.campaign_id == campaign.id, CampaignBoardLink.rev > since)
        .order_by(CampaignBoardLink.id)
    )
    item_ids = await db.scalars(
        select(CampaignBoardItem.id)
        .where(CampaignBoardItem.campaign_id == campaign.id)
        .order_by(CampaignBoardItem.id)
    )
    link_ids = await db.scalars(
        select(CampaignBoardLink.id)
        .where(CampaignBoardLink.campaign_id == campaign.id)
        .order_by(CampaignBoardLink.id)
    )
    return BoardOut(
        rev=rev,
        changed=True,
        items=[item_out(item) for item in items],
        links=[link_out(link) for link in links],
        item_ids=list(item_ids),
        link_ids=list(link_ids),
        can_edit=campaign.archived_at is None,
    )


# --- peças -------------------------------------------------------------------------------


async def _get_item(db: AsyncSession, campaign: Campaign, item_id: int) -> CampaignBoardItem:
    item = await db.scalar(
        select(CampaignBoardItem).where(
            CampaignBoardItem.id == item_id, CampaignBoardItem.campaign_id == campaign.id
        )
    )
    if item is None:
        raise ApiError(404, "board_item_not_found", "Peça não encontrada.")
    return item


async def _ensure_item_room(db: AsyncSession, campaign: Campaign) -> None:
    count = await db.scalar(
        select(func.count())
        .select_from(CampaignBoardItem)
        .where(CampaignBoardItem.campaign_id == campaign.id)
    )
    if (count or 0) >= MAX_BOARD_ITEMS:
        raise ApiError(
            409,
            "board_item_limit",
            f"O quadro chegou ao limite de {MAX_BOARD_ITEMS} peças.",
            limit=MAX_BOARD_ITEMS,
        )


async def ensure_photo_room(db: AsyncSession, campaign: Campaign) -> None:
    ensure_writable(campaign)
    await _ensure_item_room(db, campaign)
    count = await db.scalar(
        select(func.count())
        .select_from(CampaignBoardItem)
        .where(CampaignBoardItem.campaign_id == campaign.id, CampaignBoardItem.kind == "photo")
    )
    if (count or 0) >= MAX_BOARD_PHOTOS:
        raise ApiError(
            409,
            "board_photo_limit",
            f"O quadro chegou ao limite de {MAX_BOARD_PHOTOS} fotos.",
            limit=MAX_BOARD_PHOTOS,
        )


async def _next_z(db: AsyncSession, campaign: Campaign) -> int:
    top = await db.scalar(
        select(func.max(CampaignBoardItem.z)).where(CampaignBoardItem.campaign_id == campaign.id)
    )
    return (top or 0) + 1


async def _author_name(db: AsyncSession, user: User, campaign: Campaign) -> str:
    """Nome da ficha da pessoa nesta mesa; sem ficha com nome, o nome de usuário."""
    names = await db.scalars(
        select(Sheet.name)
        .where(Sheet.owner_id == user.id, Sheet.campaign_id == campaign.id)
        .order_by(Sheet.id)
    )
    name = next((clean for raw in names if (clean := raw.strip())), user.username.strip())
    return name[:MAX_AUTHOR_CHARS].rstrip()


async def _item_creator(
    db: AsyncSession, item: CampaignBoardItem, campaign: Campaign
) -> User | None:
    """Quem criou a peça, se ainda for da mesa: nome de quem saiu ou de outra conta não aparece."""
    if item.created_by is None:
        return None
    return await db.scalar(
        select(User)
        .join(CampaignMember, CampaignMember.user_id == User.id)
        .where(User.id == item.created_by, CampaignMember.campaign_id == campaign.id)
    )


async def _insert_item(
    db: AsyncSession, user: User, campaign: Campaign, **fields: Any
) -> tuple[int, CampaignBoardItem]:
    now = utcnow()
    z = await _next_z(db, campaign)
    rev = await _bump(db, campaign)
    item = CampaignBoardItem(
        campaign_id=campaign.id,
        z=z,
        rev=rev,
        created_by=user.id,
        created_at=now,
        updated_at=now,
        **fields,
    )
    db.add(item)
    await db.flush()
    return rev, item


async def add_item(
    db: AsyncSession, user: User, campaign: Campaign, body: BoardItemCreate
) -> tuple[int, CampaignBoardItem]:
    await _lock(db, campaign)
    await _ensure_item_room(db, campaign)
    # O que o tipo não usa é gravado vazio.
    used = KIND_FIELDS[body.kind]
    content = {field: getattr(body, field) if field in used else "" for field in CONTENT_FIELDS}
    if body.kind == "note" and not content["color"]:
        content["color"] = DEFAULT_NOTE_COLOR
    return await _insert_item(
        db,
        user,
        campaign,
        kind=body.kind,
        x=body.x,
        y=body.y,
        w=body.w,
        rotation=body.rotation,
        image_file=None,
        author=await _author_name(db, user, campaign) if body.signed else "",
        font=body.font,
        bold=body.bold,
        italic=body.italic,
        underline=body.underline,
        **content,
    )


async def add_photo(
    db: AsyncSession, user: User, campaign: Campaign, fields: BoardPhotoFields, filename: str
) -> tuple[int, CampaignBoardItem]:
    await _lock(db, campaign)
    await ensure_photo_room(db, campaign)
    return await _insert_item(
        db,
        user,
        campaign,
        kind="photo",
        x=fields.x,
        y=fields.y,
        w=fields.w,
        rotation=fields.rotation,
        color="",
        title=fields.title,
        body="",
        image_file=filename,
        frame=fields.frame,
        crop=fields.crop.model_dump() if fields.crop else None,
    )


async def update_item(
    db: AsyncSession, user: User, campaign: Campaign, item_id: int, body: BoardItemPatch
) -> tuple[int, CampaignBoardItem]:
    """Grava só os campos enviados. Sem nenhuma mudança de fato, a revisão fica como está."""
    await _lock(db, campaign)
    item = await _get_item(db, campaign, item_id)
    values = body.model_dump(exclude_unset=True)
    front = values.pop("front", False)
    signed = values.pop("signed", None)
    used = KIND_FIELDS.get(item.kind, frozenset())
    for field in (*CONTENT_FIELDS, *PHOTO_FIELDS):
        if field in values and field not in used:
            raise _invalid(field, "campo não usado por este tipo de peça", values[field])
    if item.kind == "text" and values.get("title") == "":
        raise _invalid("title", "a peça de texto não pode ficar vazia", "")

    changes = {field: value for field, value in values.items() if getattr(item, field) != value}
    if front:
        changes["z"] = await _next_z(db, campaign)
    if signed is not None:
        # Peça sem criador (ou de quem já não está na mesa) passa a ser de quem está pedindo.
        creator = (await _item_creator(db, item, campaign) or user) if signed else None
        author = await _author_name(db, creator, campaign) if creator else ""
        if author != item.author:
            changes["author"] = author
            if creator and creator.id != item.created_by:
                changes["created_by"] = creator.id
    if not changes:
        return await _current_rev(db, campaign), item
    rev = await _bump(db, campaign)
    for field, value in changes.items():
        setattr(item, field, value)
    item.rev = rev
    item.updated_at = utcnow()
    await db.flush()
    return rev, item


async def delete_item(
    db: AsyncSession, campaign: Campaign, item_id: int
) -> tuple[int, str | None]:
    """Apaga a peça e as linhas dela; devolve o arquivo da foto, para remover depois do `commit`."""
    await _lock(db, campaign)
    item = await _get_item(db, campaign, item_id)
    image_file = item.image_file
    await db.execute(
        delete(CampaignBoardLink)
        .where(
            CampaignBoardLink.campaign_id == campaign.id,
            or_(CampaignBoardLink.a_id == item.id, CampaignBoardLink.b_id == item.id),
        )
        .execution_options(synchronize_session=False)
    )
    await db.delete(item)
    rev = await _bump(db, campaign)
    await db.flush()
    return rev, image_file


# --- linhas ------------------------------------------------------------------------------


async def _get_link(db: AsyncSession, campaign: Campaign, link_id: int) -> CampaignBoardLink:
    link = await db.scalar(
        select(CampaignBoardLink).where(
            CampaignBoardLink.id == link_id, CampaignBoardLink.campaign_id == campaign.id
        )
    )
    if link is None:
        raise ApiError(404, "board_link_not_found", "Linha não encontrada.")
    return link


async def add_link(
    db: AsyncSession, campaign: Campaign, body: BoardLinkCreate
) -> tuple[int, CampaignBoardLink, bool]:
    """Liga duas peças e devolve `(revisão, linha, criada)`; par já ligado devolve a linha que existe."""
    await _lock(db, campaign)
    found = await db.scalar(
        select(func.count())
        .select_from(CampaignBoardItem)
        .where(
            CampaignBoardItem.campaign_id == campaign.id,
            CampaignBoardItem.id.in_((body.a_id, body.b_id)),
        )
    )
    if found != 2:
        raise ApiError(404, "board_item_not_found", "Peça não encontrada.")
    existing = await db.scalar(
        select(CampaignBoardLink)
        .where(
            CampaignBoardLink.campaign_id == campaign.id,
            or_(
                and_(CampaignBoardLink.a_id == body.a_id, CampaignBoardLink.b_id == body.b_id),
                and_(CampaignBoardLink.a_id == body.b_id, CampaignBoardLink.b_id == body.a_id),
            ),
        )
        .order_by(CampaignBoardLink.id)
        .limit(1)
    )
    if existing is not None:
        return await _current_rev(db, campaign), existing, False
    count = await db.scalar(
        select(func.count())
        .select_from(CampaignBoardLink)
        .where(CampaignBoardLink.campaign_id == campaign.id)
    )
    if (count or 0) >= MAX_BOARD_LINKS:
        raise ApiError(
            409,
            "board_link_limit",
            f"O quadro chegou ao limite de {MAX_BOARD_LINKS} linhas.",
            limit=MAX_BOARD_LINKS,
        )
    rev = await _bump(db, campaign)
    link = CampaignBoardLink(
        campaign_id=campaign.id,
        a_id=body.a_id,
        b_id=body.b_id,
        label=body.label,
        rev=rev,
        created_at=utcnow(),
    )
    db.add(link)
    await db.flush()
    return rev, link, True


async def update_link(
    db: AsyncSession, campaign: Campaign, link_id: int, label: str
) -> tuple[int, CampaignBoardLink]:
    await _lock(db, campaign)
    link = await _get_link(db, campaign, link_id)
    if link.label == label:
        return await _current_rev(db, campaign), link
    rev = await _bump(db, campaign)
    link.label = label
    link.rev = rev
    await db.flush()
    return rev, link


async def delete_link(db: AsyncSession, campaign: Campaign, link_id: int) -> int:
    await _lock(db, campaign)
    link = await _get_link(db, campaign, link_id)
    await db.delete(link)
    rev = await _bump(db, campaign)
    await db.flush()
    return rev


# --- fotos -------------------------------------------------------------------------------


async def check_image(db: AsyncSession, campaign: Campaign, name: str) -> str:
    """Devolve o nome do arquivo só se for desta mesa e estiver em uso numa peça dela."""
    if re.fullmatch(rf"{campaign.id}-[0-9a-f]{{24}}\.(?:jpg|png|webp)", name) is None:
        raise _image_not_found()
    filename = await db.scalar(
        select(CampaignBoardItem.image_file)
        .where(
            CampaignBoardItem.campaign_id == campaign.id,
            CampaignBoardItem.kind == "photo",
            CampaignBoardItem.image_file == name,
        )
        .limit(1)
    )
    if filename is None:
        raise _image_not_found()
    return filename
