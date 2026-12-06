"""`SheetData` v1 (contrato, seção 4) e os corpos/respostas das rotas de fichas.

O servidor valida, mas não altera o conteúdo (sem strip, sem reordenar). As duas exceções,
do contrato v1.2: o caderno antigo (um documento só) vira caderno de páginas, e ficha já
gravada com intimidade fora da regra é ajustada na leitura (`upgrade_stored_data`).
"""

import json
from typing import Annotated, Any, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

MAX_NOTEBOOK_BYTES = 200_000  # por página
MAX_NOTEBOOK_PAGES = 12  # v1.3 (era 30)

Die = Literal["d4", "d6", "d8", "d10", "d12", "d20"]
AgeGroup = Literal["child", "teen", "adult"]
AttributeId = Literal["brains", "brawn", "fight", "flight", "charm", "grit"]
ItemId = Annotated[str, StringConstraints(min_length=1, max_length=40)]
ConsentEntry = Annotated[str, StringConstraints(max_length=200)]
RelationshipKind = Literal["positive", "negative", "unknown"]
RelationshipIcon = Literal["heart", "skull"]
IntimacyOption = Literal["on-screen", "off-screen", "crush", "dating", "spouse"]

# --- regra de intimidade (contrato v1.2, seção 4.1) ---------------------------------
# No máximo uma opção de cada grupo; a faixa de idade limita quais opções existem.
INTIMACY_GROUPS: tuple[tuple[str, ...], ...] = (
    ("on-screen", "off-screen"),
    ("crush", "dating", "spouse"),
)
INTIMACY_BY_AGE_GROUP: dict[str, tuple[str, ...]] = {
    "child": ("on-screen", "off-screen", "crush"),
    "teen": ("on-screen", "off-screen", "crush", "dating"),  # v1.3: cena liberada
    "adult": ("on-screen", "off-screen", "crush", "dating", "spouse"),
}
# Sem faixa nem idade, vale a regra mais restrita.
INTIMACY_WITHOUT_AGE_GROUP: tuple[str, ...] = ("on-screen", "off-screen", "crush")
_AGE_GROUP_RANK = {"child": 0, "teen": 1, "adult": 2}


def age_group_from_age(age: int | None) -> str | None:
    """Faixa pela idade: até 12 criança, 13 a 17 adolescente, 18 ou mais adulto."""
    if age is None:
        return None
    if age <= 12:
        return "child"
    if age <= 17:
        return "teen"
    return "adult"


def effective_age_group(age_group: str | None, age: int | None) -> str | None:
    """A faixa que vale para a regra: a mais restrita entre a escolhida e a da idade."""
    known = [g for g in (age_group, age_group_from_age(age)) if g is not None]
    if not known:
        return None
    return min(known, key=_AGE_GROUP_RANK.__getitem__)


def allowed_intimacy(age_group: str | None, age: int | None) -> tuple[str, ...]:
    group = effective_age_group(age_group, age)
    return INTIMACY_WITHOUT_AGE_GROUP if group is None else INTIMACY_BY_AGE_GROUP[group]


def intimacy_errors(intimacy: list[str], age_group: str | None, age: int | None) -> list[str]:
    errors: list[str] = []
    for group in INTIMACY_GROUPS:
        chosen = [option for option in intimacy if option in group]
        if len(chosen) > 1:
            errors.append("só uma opção por grupo de intimidade: " + ", ".join(chosen))
    allowed = allowed_intimacy(age_group, age)
    blocked = [option for option in intimacy if option not in allowed]
    if blocked:
        errors.append("opção de intimidade não permitida para a faixa de idade: " + ", ".join(blocked))
    return errors


def sanitize_intimacy(intimacy: list[str], age_group: str | None, age: int | None) -> list[str]:
    """Tira o que a regra não aceita: fica a primeira de cada grupo, se a faixa permitir."""
    allowed = allowed_intimacy(age_group, age)
    kept: list[str] = []
    for option in intimacy:
        if option not in allowed or option in kept:
            continue
        group = next((g for g in INTIMACY_GROUPS if option in g), ())
        if any(other in kept for other in group):
            continue
        kept.append(option)
    return kept


def upgrade_stored_data(raw: Any) -> Any:
    """Ficha gravada por versão anterior: ajusta intimidade e páginas antes de validar."""
    if not isinstance(raw, dict):
        return raw
    raw = _merge_extra_pages(raw)
    consent = raw.get("consent")
    identity = raw.get("identity") if isinstance(raw.get("identity"), dict) else {}
    if isinstance(consent, dict) and isinstance(consent.get("intimacy"), list):
        age = identity.get("age") if isinstance(identity.get("age"), int) else None
        group = identity.get("age_group") if identity.get("age_group") in _AGE_GROUP_RANK else None
        fixed = sanitize_intimacy(consent["intimacy"], group, age)
        if fixed != consent["intimacy"]:
            raw = {**raw, "consent": {**consent, "intimacy": fixed}}
    return raw


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Identity(_Strict):
    name: str = Field(default="", max_length=80)
    age: int | None = Field(default=None, ge=0, le=120)
    age_group: AgeGroup | None = None
    # Faixa cujo bônus já está somado nos atributos (v1.3): o front troca o bônus ao mudar a faixa.
    age_bonus_group: AgeGroup | None = None
    archetype: str = Field(default="", max_length=60)
    pronouns: str = Field(default="", max_length=40)


class Attribute(_Strict):
    die: Die | None = None
    bonus: int = Field(default=0, ge=-5, le=5)


class Attributes(_Strict):
    brains: Attribute = Field(default_factory=Attribute)
    brawn: Attribute = Field(default_factory=Attribute)
    fight: Attribute = Field(default_factory=Attribute)
    flight: Attribute = Field(default_factory=Attribute)
    charm: Attribute = Field(default_factory=Attribute)
    grit: Attribute = Field(default_factory=Attribute)


class Strength(_Strict):
    id: ItemId
    name: str = Field(default="", max_length=60)
    description: str = Field(default="", max_length=500)
    # Faixa de idade que deu este ponto forte (D7). None = escolhido pelo jogador; só esses contam nos 2 da ficha.
    age_group: AgeGroup | None = None


class Bike(_Strict):
    color: str = Field(default="", max_length=40)
    # Efeito mecânico da cor e da melhoria, copiado do preset ou escrito pelo jogador (v1.2).
    color_effect: str = Field(default="", max_length=300)
    upgrade: str = Field(default="", max_length=300)
    upgrade_effect: str = Field(default="", max_length=300)
    description: str = Field(default="", max_length=1000)
    damaged: bool = False
    damage_notes: str = Field(default="", max_length=300)


class Question(_Strict):
    id: ItemId
    question: str = Field(default="", max_length=200)
    answer: str = Field(default="", max_length=1000)

class Details(_Strict):
    fears: str = Field(default="", max_length=1000)
    flaws: str = Field(default="", max_length=1000)
    talents: str = Field(default="", max_length=1000)
    description: str = Field(default="", max_length=4000)
    history: str = Field(default="", max_length=8000)
    questions: list[Question] = Field(default_factory=list, max_length=12)


class BackpackItem(_Strict):
    id: ItemId
    name: str = Field(min_length=1, max_length=60)
    quantity: int = Field(default=1, ge=1, le=99)
    notes: str = Field(default="", max_length=200)
    favorite: bool = False


class Relationship(_Strict):
    id: ItemId
    target_sheet_id: str | None = Field(default=None, max_length=40)
    name: str = Field(default="", max_length=80)
    description: str = Field(default="", max_length=1000)
    # Força do laço, de 0 a 5 corações (v1.3).
    hearts: int = Field(default=0, ge=0, le=5)
    # Desenho do medidor (v1.4): coração (laço) ou caveira (quem o personagem odeia). A contagem é a de `hearts`.
    icon: RelationshipIcon = "heart"
    # Pergunta de relacionamento do livro (v1.3): tipo, a pergunta sorteada e a resposta.
    kind: RelationshipKind | None = None
    question: str = Field(default="", max_length=300)
    answer: str = Field(default="", max_length=1000)
    # Parentesco ou papel (D2): "Mãe", "Amigo", "Tio". Espaços das pontas são aparados.
    tag: str = Field(default="", max_length=30)

    @field_validator("tag", mode="before")
    @classmethod
    def _strip_tag(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value


class Consent(_Strict):
    # Opções de intimidade que o jogador aceita para o personagem (contrato v1.1).
    # Lista vazia = "Sem intimidade em cena". Na etapa de campanhas, os outros jogadores veem.
    intimacy: list[IntimacyOption] = Field(default_factory=list, max_length=5)
    # `lines` e `veils` saíram da tela na v1.3 (o combinado é feito fora do app); ficam no
    # esquema só para fichas e arquivos antigos continuarem válidos.
    lines: list[ConsentEntry] = Field(default_factory=list, max_length=20)
    veils: list[ConsentEntry] = Field(default_factory=list, max_length=20)
    notes: str = Field(default="", max_length=2000)

    @field_validator("intimacy")
    @classmethod
    def _no_repeated_intimacy(cls, value: list[str]) -> list[str]:
        if len(value) != len(set(value)):
            raise ValueError("opção de intimidade repetida")
        return value


def _merge_extra_pages(raw: dict[str, Any]) -> dict[str, Any]:
    """Caderno gravado com mais páginas que o limite: as que sobram entram no fim da última."""
    notebook = raw.get("notebook")
    pages = notebook.get("pages") if isinstance(notebook, dict) else None
    if not isinstance(pages, list) or len(pages) <= MAX_NOTEBOOK_PAGES:
        return raw
    if not all(isinstance(page, dict) for page in pages):
        return raw
    kept = [dict(page) for page in pages[:MAX_NOTEBOOK_PAGES]]
    merged: list[Any] = []
    for page in pages[MAX_NOTEBOOK_PAGES - 1:]:
        title = page.get("title")
        if page is not pages[MAX_NOTEBOOK_PAGES - 1] and isinstance(title, str) and title.strip():
            merged.append({
                "type": "heading", "attrs": {"level": 3},
                "content": [{"type": "text", "text": title.strip()}],
            })
        content = page.get("content")
        if isinstance(content, dict) and isinstance(content.get("content"), list):
            merged.extend(content["content"])
    kept[-1]["content"] = {"type": "doc", "content": merged} if merged else None
    return {**raw, "notebook": {**notebook, "pages": kept}}


class NotebookPage(_Strict):
    id: ItemId
    title: str = Field(default="", max_length=60)
    # Documento Tiptap (JSON) ou None para página em branco.
    content: dict[str, Any] | None = None

    @field_validator("content")
    @classmethod
    def _check_content(cls, value: dict[str, Any] | None) -> dict[str, Any] | None:
        if value is None:
            return None
        if value.get("type") != "doc":
            raise ValueError('a página precisa ser um documento Tiptap com "type": "doc"')
        # Mesma forma compacta do JSON.stringify do navegador.
        size = len(json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
        if size > MAX_NOTEBOOK_BYTES:
            raise ValueError(f"a página do caderno passa de {MAX_NOTEBOOK_BYTES} bytes")
        return value


class Notebook(_Strict):
    pages: list[NotebookPage] = Field(default_factory=list, max_length=MAX_NOTEBOOK_PAGES)

    @field_validator("pages")
    @classmethod
    def _unique_ids(cls, value: list[NotebookPage]) -> list[NotebookPage]:
        ids = [page.id for page in value]
        if len(ids) != len(set(ids)):
            raise ValueError("id de página repetido")
        return value


class Injury(_Strict):
    """Ferimento (v1.5). A penalidade não entra em `attributes`: a tela a deriva desta lista."""

    id: ItemId
    name: str = Field(default="", max_length=60)
    # Atributo que sofre a penalidade; None = ferimento sem efeito mecânico.
    stat: AttributeId | None = None
    # Só vale quando `stat` não é None.
    penalty: int = Field(default=1, ge=1, le=5)


def _default_tokens() -> list[bool]:
    """Regra de negócio: toda ficha nova começa com 3 tokens acesos."""
    return [True, True, True, False, False]


class SheetData(_Strict):
    schema_version: Literal[1] = 1
    identity: Identity = Field(default_factory=Identity)
    attributes: Attributes = Field(default_factory=Attributes)
    tokens: list[bool] = Field(default_factory=_default_tokens, min_length=5, max_length=5)
    strengths: list[Strength] = Field(default_factory=list, max_length=12)
    injuries: list[Injury] = Field(default_factory=list, max_length=12)
    bike: Bike = Field(default_factory=Bike)
    details: Details = Field(default_factory=Details)
    backpack: list[BackpackItem] = Field(default_factory=list, max_length=60)
    relationships: list[Relationship] = Field(default_factory=list, max_length=50)
    # Dinheiro do personagem em dólares (D6): 0 a 999999.99, duas casas.
    money: float = Field(default=0, ge=0, le=999999.99, allow_inf_nan=False)
    notebook: Notebook = Field(default_factory=Notebook)
    consent: Consent = Field(default_factory=Consent)

    @field_validator("money", mode="before")
    @classmethod
    def _round_money(cls, value: Any) -> Any:
        """Duas casas, antes do limite (999999.999 vira 1000000.00 e é recusado)."""
        if isinstance(value, (bool, str)):
            raise ValueError("dinheiro precisa ser um número")
        if isinstance(value, (int, float)):
            if value != value or abs(value) == float("inf"):
                # Infinity e NaN não cabem no JSON da resposta de erro (viraria 500): troca por um valor
                # que o limite recusa, e a resposta sai como 422.
                return -1.0
            return round(float(value), 2)
        return value

    @model_validator(mode="before")
    @classmethod
    def _legacy_notebook(cls, value: Any) -> Any:
        """Até a v1.1 o caderno era um documento só (ou None); vira a primeira página."""
        if not isinstance(value, dict) or "notebook" not in value:
            return value
        notebook = value["notebook"]
        if notebook is None:
            return {**value, "notebook": {"pages": []}}
        if isinstance(notebook, dict) and "pages" not in notebook and notebook.get("type") == "doc":
            page = {"id": "page-1", "title": "", "content": notebook}
            return {**value, "notebook": {"pages": [page]}}
        return value

    @model_validator(mode="after")
    def _intimacy_rule(self) -> "SheetData":
        errors = intimacy_errors(
            list(self.consent.intimacy), self.identity.age_group, self.identity.age
        )
        if errors:
            raise ValueError("; ".join(errors))
        return self


# --- corpos e respostas -------------------------------------------------------------


class SheetCreate(_Strict):
    data: SheetData = Field(default_factory=SheetData)


class SheetUpdate(_Strict):
    version: int
    data: SheetData


class SheetSummary(BaseModel):
    id: str
    kind: str
    name: str
    archetype: str
    age: int | None
    campaign_id: int | None
    campaign_name: str | None = None
    portrait_url: str | None
    version: int
    updated_at: str


class SheetOut(SheetSummary):
    owner_id: int
    created_at: str
    data: SheetData


class PortraitOut(BaseModel):
    portrait_url: str
