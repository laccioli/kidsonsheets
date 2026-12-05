"""Formato dos presets (contrato, seção 6)."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.sheet import AgeGroup, Die, IntimacyOption, RelationshipKind

AttributeId = Literal["brains", "brawn", "fight", "flight", "charm", "grit"]
KEBAB = r"^[a-z0-9]+(-[a-z0-9]+)*$"


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class AttributePreset(_Strict):
    id: AttributeId
    label: str
    label_en: str
    hint: str


class AgeGroupPreset(_Strict):
    id: Literal["child", "teen", "adult"]
    label: str
    min_age: int
    max_age: int
    bonuses: dict[AttributeId, int]
    strength_id: str | None


class StrengthPreset(_Strict):
    id: str = Field(pattern=KEBAB)
    name: str
    name_en: str
    description: str


class ArchetypeBikePreset(_Strict):
    # Bike sugerida pelo tropo para uma ou mais faixas de idade.
    age_groups: list[AgeGroup] = Field(min_length=1)
    color_id: str
    upgrade_id: str


class ArchetypePreset(_Strict):
    """Tropo do livro: sugere, o jogador escolhe."""

    id: str = Field(pattern=KEBAB)
    name: str = Field(min_length=1, max_length=60)
    dice: dict[AttributeId, Die]
    age_groups: list[AgeGroup] = Field(min_length=1)
    bikes: list[ArchetypeBikePreset]
    strength_ids: list[str]
    flaws: list[str]
    questions: list[str]


class ItemPreset(_Strict):
    id: str = Field(pattern=KEBAB)
    name: str


class IntimacyOptionPreset(_Strict):
    id: IntimacyOption
    label: str


class IntimacyRulesPreset(_Strict):
    # Grupos em que só uma opção pode ficar marcada.
    groups: list[list[IntimacyOption]]
    allowed_by_age_group: dict[Literal["child", "teen", "adult"], list[IntimacyOption]]
    without_age_group: list[IntimacyOption]


class BikeOptionPreset(_Strict):
    id: str = Field(pattern=KEBAB)
    name: str = Field(min_length=1, max_length=40)
    # Apelido da opção no livro ("Intenso", "Easy Rider"); a ficha guarda "trait: effect".
    trait: str = Field(min_length=1, max_length=40)
    effect: str = Field(min_length=1, max_length=250)


class QuestionPreset(_Strict):
    id: str = Field(pattern=KEBAB)
    text: str = Field(max_length=200)
    # Tropo de onde a pergunta vem, quando vem de um.
    archetype_id: str | None = None


class RelationshipQuestionPreset(_Strict):
    id: str = Field(pattern=KEBAB)
    kind: RelationshipKind
    number: int = Field(ge=1, le=20)
    text: str = Field(min_length=1, max_length=300)
    # True enquanto o texto não foi conferido com o livro (v1.4: as de "Desconhecido").
    draft: bool = False


class Presets(_Strict):
    review_status: Literal["draft", "reviewed"]
    # Listas que ainda não foram conferidas com o livro (vazio quando review_status = reviewed).
    draft_sections: list[str] = Field(default_factory=list)
    # Texto mostrado quando a ficha não marca nenhuma opção de intimidade.
    intimacy_empty_label: str
    intimacy_options: list[IntimacyOptionPreset]
    intimacy_rules: IntimacyRulesPreset
    dice: list[Die]
    attributes: list[AttributePreset]
    age_groups: list[AgeGroupPreset]
    strengths: list[StrengthPreset]
    archetypes: list[ArchetypePreset]
    items: list[ItemPreset]
    bike_colors: list[BikeOptionPreset]
    bike_upgrades: list[BikeOptionPreset]
    questions: list[QuestionPreset]
    relationship_questions: list[RelationshipQuestionPreset]
