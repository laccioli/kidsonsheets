"""Quadro de investigação da mesa: corpos de entrada e respostas."""

from typing import Annotated, Literal

from pydantic import Field, StrictBool, StrictInt, StringConstraints, Strict, model_validator

from app.schemas.campaign import _In, _Out, _PatchIn

BoardKind = Literal["note", "photo", "text", "clipping"]
NoteColor = Literal["yellow", "pink", "blue", "green", "orange"]
DEFAULT_NOTE_COLOR: NoteColor = "yellow"
# Vazio = a letra padrão do tipo de peça.
BoardFont = Literal["", "brush", "hand", "sans", "serif", "mono", "display"]

# Faixas do quadro (px e graus). NaN e infinito são recusados.
Coord = Annotated[float, Field(ge=-6000, le=6000, allow_inf_nan=False)]
Width = Annotated[float, Field(ge=120, le=520, allow_inf_nan=False)]
Rotation = Annotated[float, Field(ge=-12, le=12, allow_inf_nan=False)]
# No JSON só vale número; no formulário o número chega como texto.
JsonCoord = Annotated[Coord, Strict()]
JsonWidth = Annotated[Width, Strict()]
JsonRotation = Annotated[Rotation, Strict()]

BoardTitle = Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)]
BoardBody = Annotated[str, StringConstraints(strip_whitespace=True, max_length=600)]
LinkLabel = Annotated[str, StringConstraints(strip_whitespace=True, max_length=40)]
# Limite do inteiro do SQLite: acima disso a consulta falharia em vez de não achar.
ItemRef = Annotated[StrictInt, Field(ge=-(2**63), le=2**63 - 1)]


# --- entrada ---------------------------------------------------------------------------


class BoardItemCreate(_In):
    kind: Literal["note", "text", "clipping"]  # foto tem rota própria
    x: JsonCoord
    y: JsonCoord
    w: JsonWidth
    rotation: JsonRotation
    color: NoteColor | Literal[""] = ""
    title: BoardTitle = ""
    body: BoardBody = ""
    font: BoardFont = ""
    bold: StrictBool = False
    italic: StrictBool = False
    underline: StrictBool = False
    signed: StrictBool = False  # mostra o autor; o nome é achado pelo servidor

    @model_validator(mode="after")
    def _text_required(self) -> "BoardItemCreate":
        if self.kind == "text" and not self.title:
            raise ValueError("a peça de texto precisa do texto em title")
        return self


class BoardPhotoFields(_In):
    """Campos de texto do formulário da foto."""

    x: Coord
    y: Coord
    w: Width
    rotation: Rotation
    title: BoardTitle = ""


class BoardItemPatch(_PatchIn):
    x: JsonCoord | None = None
    y: JsonCoord | None = None
    w: JsonWidth | None = None
    rotation: JsonRotation | None = None
    color: NoteColor | None = None
    title: BoardTitle | None = None
    body: BoardBody | None = None
    font: BoardFont | None = None
    bold: StrictBool | None = None
    italic: StrictBool | None = None
    underline: StrictBool | None = None
    front: StrictBool | None = None
    signed: StrictBool | None = None  # liga ou desliga o autor à mostra

    @model_validator(mode="after")
    def _something(self) -> "BoardItemPatch":
        if not self.model_fields_set:
            raise ValueError("envie pelo menos um campo")
        return self


class BoardLinkCreate(_In):
    a_id: ItemRef
    b_id: ItemRef
    label: LinkLabel = ""

    @model_validator(mode="after")
    def _two_items(self) -> "BoardLinkCreate":
        if self.a_id == self.b_id:
            raise ValueError("a linha precisa de duas peças diferentes")
        return self


class BoardLinkPatch(_In):
    label: LinkLabel


# --- resposta --------------------------------------------------------------------------


class BoardItemOut(_Out):
    id: int
    kind: BoardKind
    x: float
    y: float
    w: float
    rotation: float
    z: int
    color: str
    title: str
    body: str
    image_url: str | None
    author: str  # vazio = sem autor à mostra
    font: str
    bold: bool
    italic: bool
    underline: bool
    rev: int
    created_at: str
    updated_at: str


class BoardLinkOut(_Out):
    id: int
    a_id: int
    b_id: int
    label: str
    rev: int


class BoardOut(_Out):
    """Sem mudança, só `rev` e `changed` saem (os outros campos não são preenchidos)."""

    rev: int
    changed: bool
    items: list[BoardItemOut] | None = None
    links: list[BoardLinkOut] | None = None
    item_ids: list[int] | None = None
    link_ids: list[int] | None = None
    can_edit: bool | None = None


class BoardItemSaved(_Out):
    rev: int
    item: BoardItemOut


class BoardLinkSaved(_Out):
    rev: int
    link: BoardLinkOut


class BoardRev(_Out):
    rev: int
