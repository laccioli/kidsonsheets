"""Mesas (campanhas): corpos de entrada e respostas.

As respostas usam `extra="forbid"`: um campo a mais é erro, não vazamento.
"""

from datetime import date as calendar_date
from typing import Annotated, ClassVar, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    StrictBool,
    StrictInt,
    StringConstraints,
    model_validator,
)

from app.schemas.sheet import (
    AgeGroup,
    AttributeId,
    Attributes,
    Die,
    Injury,
    IntimacyOption,
    RelationshipIcon,
)

Role = Literal["gm", "player"]
CampaignName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=60)]


class _In(BaseModel):
    model_config = ConfigDict(extra="forbid")


class _Out(BaseModel):
    model_config = ConfigDict(extra="forbid")


# --- entrada ---------------------------------------------------------------------------


class CampaignCreate(_In):
    name: CampaignName
    description: str = Field(default="", max_length=500)


class CampaignPatch(_In):
    name: CampaignName | None = None
    description: str | None = Field(default=None, max_length=500)
    lines_and_veils: str | None = Field(default=None, max_length=4000)
    invite_enabled: bool | None = None
    archived: bool | None = None

    @model_validator(mode="after")
    def _no_explicit_null(self) -> "CampaignPatch":
        # Campo omitido = não muda; null explícito não significa nada e é recusado.
        for field in self.model_fields_set:
            if getattr(self, field) is None:
                raise ValueError(f"{field} não pode ser null")
        return self


class JoinBody(_In):
    code: str = Field(max_length=64)


class MySheetBody(_In):
    # Obrigatório (pode ser null para desvincular).
    sheet_id: str | None = Field(max_length=40)


DIE_SIDES: dict[str, int] = {"d4": 4, "d6": 6, "d8": 8, "d10": 10, "d12": 12, "d20": 20}
MAX_ROLL_FACES = 21  # 1 rolagem + até 20 explosões (mesma trava da ficha)


class RollCreate(_In):
    sheet_id: str = Field(min_length=1, max_length=40)
    attr: AttributeId
    die: Die
    faces: list[StrictInt] = Field(min_length=1, max_length=MAX_ROLL_FACES)
    bonus: StrictInt = Field(ge=-99, le=99)

    @model_validator(mode="after")
    def _valid_faces(self) -> "RollCreate":
        sides = DIE_SIDES[self.die]
        for value in self.faces:
            if not 1 <= value <= sides:
                raise ValueError(f"cada face precisa estar entre 1 e {sides}")
        # Cada explosão vem de um máximo: todas menos a última são o máximo do dado.
        if any(value != sides for value in self.faces[:-1]):
            raise ValueError("só o valor máximo do dado explode")
        # A última só é o máximo quando a trava de explosões foi atingida.
        if self.faces[-1] == sides and len(self.faces) < MAX_ROLL_FACES:
            raise ValueError("rolagem que explodiu precisa trazer o dado seguinte")
        return self


# `strip` antes de medir: só espaços conta como vazio.
NpcName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
NpcCategory = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]
NpcNote = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]
HookText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]


class _PatchIn(_In):
    # Campos em que `null` explícito tem sentido (limpar o valor).
    NULLABLE: ClassVar[frozenset[str]] = frozenset()

    @model_validator(mode="after")
    def _no_explicit_null(self) -> "_PatchIn":
        # Campo omitido = não muda; null explícito é recusado (fora de `NULLABLE`).
        for field in self.model_fields_set:
            if field not in self.NULLABLE and getattr(self, field) is None:
                raise ValueError(f"{field} não pode ser null")
        return self


NpcTrope = Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)]
NpcAge = Annotated[str, StringConstraints(strip_whitespace=True, max_length=20)]
NpcRelationText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]
MAX_NPC_RELATIONS = 30
MAX_NPC_RELATION_HEARTS = 3
NPC_ATTRIBUTES: tuple[str, ...] = ("brains", "brawn", "fight", "flight", "charm", "grit")


class NpcAttributesIn(_In):
    """Qualquer subconjunto dos seis atributos; `null` limpa o dado. Só as chaves enviadas contam."""

    brains: Die | None = None
    brawn: Die | None = None
    fight: Die | None = None
    flight: Die | None = None
    charm: Die | None = None
    grit: Die | None = None

    def sent(self) -> dict[str, str | None]:
        return {key: getattr(self, key) for key in NPC_ATTRIBUTES if key in self.model_fields_set}


class NpcRelationIn(_In):
    sheet_id: str = Field(min_length=1, max_length=64)
    text: NpcRelationText
    icon: RelationshipIcon = "heart"
    hearts: StrictInt = Field(default=0, ge=0, le=MAX_NPC_RELATION_HEARTS)


NpcRelations = Annotated[list[NpcRelationIn], Field(max_length=MAX_NPC_RELATIONS)]


def _unique_relations(relations: list[NpcRelationIn] | None) -> None:
    if relations is None:
        return
    ids = [rel.sheet_id for rel in relations]
    if len(ids) != len(set(ids)):
        raise ValueError("sheet_id repetido em relations")


class NpcCreate(_In):
    name: NpcName
    category: NpcCategory
    note: NpcNote = ""
    trope: NpcTrope = ""
    age: NpcAge = ""
    age_group: AgeGroup | None = None
    attributes: NpcAttributesIn = Field(default_factory=NpcAttributesIn)
    relations: NpcRelations = Field(default_factory=list)

    @model_validator(mode="after")
    def _check_relations(self) -> "NpcCreate":
        _unique_relations(self.relations)
        return self


class NpcPatch(_PatchIn):
    NULLABLE: ClassVar[frozenset[str]] = frozenset({"age_group"})

    name: NpcName | None = None
    category: NpcCategory | None = None
    note: NpcNote | None = None
    trope: NpcTrope | None = None
    age: NpcAge | None = None
    age_group: AgeGroup | None = None
    attributes: NpcAttributesIn | None = None
    relations: NpcRelations | None = None

    @model_validator(mode="after")
    def _check_relations(self) -> "NpcPatch":
        _unique_relations(self.relations)
        return self


class HookCreate(_In):
    text: HookText


HookStatus = Literal["open", "heard", "debunked"]


class HookPatch(_PatchIn):
    text: HookText | None = None
    # `used` continua aceito: true vira `heard` (se estava `open`), false vira `open`.
    # Se vierem os dois, vale `status`.
    used: StrictBool | None = None
    status: HookStatus | None = None


# Atmosfera: relógio, notas secretas, quadro da cena e ameaças.
ClockDay = Annotated[str, StringConstraints(strip_whitespace=True, max_length=30)]
# Horário: vazio ou HH:MM de 00:00 a 23:59 (valores antigos gravados continuam saindo).
HOUR_PATTERN = r"^(?:|(?:[01]\d|2[0-3]):[0-5]\d)$"
ClockTime = Annotated[str, StringConstraints(strip_whitespace=True, pattern=HOUR_PATTERN)]
ClockScene = Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)]
SecretNotes = Annotated[str, StringConstraints(max_length=20000)]  # guardado como veio
SceneCardKind = Literal["clue", "npc"]
# Vazio só vale em cartão com imagem (conferido no esquema e no serviço).
SceneCardTitle = Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)]
SceneCardBody = Annotated[str, StringConstraints(max_length=1000)]
ThreatName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
ThreatPsyche = Annotated[StrictInt, Field(ge=0, le=99)]
ThreatRules = Annotated[str, StringConstraints(max_length=2000)]
SceneSourceKind = Literal["npc", "hook"]


def _existing_date(value: str) -> str:
    # O formato já foi conferido; aqui recusa data impossível (1986-02-30, ano 0000).
    calendar_date.fromisoformat(value)
    return value


ClockDate = Annotated[
    str, StringConstraints(pattern=r"^\d{4}-\d{2}-\d{2}$"), AfterValidator(_existing_date)
]


class AtmospherePatch(_PatchIn):
    NULLABLE: ClassVar[frozenset[str]] = frozenset({"date"})

    day: ClockDay | None = None
    time: ClockTime | None = None
    scene: ClockScene | None = None
    date: ClockDate | None = None  # `null` explícito apaga a data
    notes: SecretNotes | None = None


class SceneCardSource(_In):
    kind: SceneSourceKind
    id: StrictInt


class SceneCardCreate(_In):
    kind: SceneCardKind
    title: SceneCardTitle
    body: SceneCardBody = ""
    source: SceneCardSource | None = None
    image_id: StrictInt | None = None

    @model_validator(mode="after")
    def _title_or_image(self) -> "SceneCardCreate":
        if not self.title and self.image_id is None:
            raise ValueError("o título só pode ficar vazio em cartão com imagem")
        return self


class SceneCardPatch(_PatchIn):
    NULLABLE: ClassVar[frozenset[str]] = frozenset({"image_id"})

    kind: SceneCardKind | None = None
    title: SceneCardTitle | None = None
    body: SceneCardBody | None = None
    archived: StrictBool | None = None
    revealed: StrictBool | None = None
    image_id: StrictInt | None = None  # `null` explícito tira a imagem


PlannedTitle = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
PlannedTime = ClockTime
PlannedNpcName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
PlannedClueTitle = Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)]
PlannedClueText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)]
PlannedDescription = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]
MAX_PLANNED_NPCS = 20
MAX_PLANNED_CLUES = 20


class PlannedSceneNpcIn(_In):
    name: PlannedNpcName
    npc_id: StrictInt | None = None  # NPC da lista da mesa; `null` = só o nome


class PlannedSceneClueIn(_In):
    title: PlannedClueTitle = ""
    text: PlannedClueText = ""
    image_id: StrictInt | None = None

    @model_validator(mode="after")
    def _something(self) -> "PlannedSceneClueIn":
        if not self.title and not self.text and self.image_id is None:
            raise ValueError("a pista precisa de nome, texto ou imagem")
        return self


PlannedNpcs = Annotated[list[PlannedSceneNpcIn], Field(max_length=MAX_PLANNED_NPCS)]
PlannedClues = Annotated[list[PlannedSceneClueIn], Field(max_length=MAX_PLANNED_CLUES)]


def _unique_planned_npcs(npcs: list[PlannedSceneNpcIn] | None) -> None:
    if npcs is None:
        return
    ids = [npc.npc_id for npc in npcs if npc.npc_id is not None]
    if len(ids) != len(set(ids)):
        raise ValueError("npc_id repetido na cena")


class PlannedSceneCreate(_In):
    title: PlannedTitle
    time: PlannedTime = ""
    description: PlannedDescription = ""
    npcs: PlannedNpcs = Field(default_factory=list)
    clues: PlannedClues = Field(default_factory=list)

    @model_validator(mode="after")
    def _check_npcs(self) -> "PlannedSceneCreate":
        _unique_planned_npcs(self.npcs)
        return self


class PlannedScenePatch(_PatchIn):
    title: PlannedTitle | None = None
    time: PlannedTime | None = None
    description: PlannedDescription | None = None
    npcs: PlannedNpcs | None = None
    clues: PlannedClues | None = None
    done: StrictBool | None = None

    @model_validator(mode="after")
    def _check_npcs(self) -> "PlannedScenePatch":
        _unique_planned_npcs(self.npcs)
        return self


class ThreatCreate(_In):
    name: ThreatName
    psyche: ThreatPsyche | None = None
    rules: ThreatRules = ""


class ThreatPatch(_PatchIn):
    NULLABLE: ClassVar[frozenset[str]] = frozenset({"psyche"})

    name: ThreatName | None = None
    psyche: ThreatPsyche | None = None
    rules: ThreatRules | None = None


# --- resposta --------------------------------------------------------------------------


class PublicSheetCard(_Out):
    id: str
    name: str
    archetype: str
    portrait_url: str | None
    intimacy: list[IntimacyOption]


class QuickSheetCard(_Out):
    age: int | None
    age_group: AgeGroup | None
    pronouns: str
    attributes: Attributes
    tokens: list[bool]
    injuries: list[Injury]
    strengths: list[str]
    bike_damaged: bool
    updated_at: str


class MemberOut(_Out):
    user_id: int
    username: str
    role: Role
    joined_at: str
    sheet: PublicSheetCard | None
    quick: QuickSheetCard | None


class CampaignSummary(_Out):
    id: int
    name: str
    role: Role
    member_count: int
    my_sheet_id: str | None
    archived: bool
    updated_at: str


class CampaignOut(_Out):
    id: int
    name: str
    description: str
    lines_and_veils: str
    role: Role
    archived: bool
    invite_enabled: bool
    invite_code: str | None
    my_sheet_id: str | None
    members: list[MemberOut]
    created_at: str
    updated_at: str


class InviteOut(_Out):
    invite_code: str


class RollOut(_Out):
    id: int
    sheet_id: str | None
    character_name: str
    username: str
    attr: AttributeId
    die: Die
    faces: list[int]
    bonus: int
    total: int
    created_at: str


class RollList(_Out):
    rolls: list[RollOut]


class NpcAttributesOut(_Out):
    brains: Die | None
    brawn: Die | None
    fight: Die | None
    flight: Die | None
    charm: Die | None
    grit: Die | None


class NpcRelationOut(_Out):
    sheet_id: str
    text: str
    icon: RelationshipIcon
    hearts: int


class NpcOut(_Out):
    id: int
    name: str
    category: str
    note: str
    trope: str
    age: str
    age_group: AgeGroup | None
    attributes: NpcAttributesOut
    relations: list[NpcRelationOut]
    portrait_url: str | None
    created_at: str


class NpcList(_Out):
    npcs: list[NpcOut]


class HookOut(_Out):
    id: int
    text: str
    used: bool  # `status != "open"`
    status: HookStatus
    created_at: str


class HookList(_Out):
    hooks: list[HookOut]


class AtmosphereClock(_Out):
    day: str
    time: str
    scene: str
    date: str | None  # 'AAAA-MM-DD'


class AtmosphereStateOut(_Out):
    clock: AtmosphereClock
    notes: str


class SceneCardOut(_Out):
    id: int
    kind: SceneCardKind
    title: str
    body: str
    archived: bool
    revealed: bool
    source_kind: SceneSourceKind | None
    source_id: int | None
    image_url: str | None
    portrait_url: str | None  # foto do NPC de origem
    created_at: str


class ThreatOut(_Out):
    id: int
    name: str
    psyche: int | None
    rules: str
    created_at: str


class PlannedSceneNpcOut(_Out):
    name: str
    npc_id: int | None


class PlannedSceneClueOut(_Out):
    title: str
    text: str
    image_id: int | None
    image_url: str | None


class PlannedSceneOut(_Out):
    id: int
    title: str
    time: str
    description: str
    npcs: list[PlannedSceneNpcOut]
    clues: list[PlannedSceneClueOut]
    done: bool
    playing: bool
    started_at: str | None
    created_at: str


class ImageOut(_Out):
    id: int
    url: str


class AtmosphereOut(_Out):
    clock: AtmosphereClock
    notes: str
    cards: list[SceneCardOut]
    threats: list[ThreatOut]
    scenes: list[PlannedSceneOut]


class SceneState(_Out):
    """Estado da cena depois de tocar, parar ou excluir uma cena planejada."""

    clock: AtmosphereClock
    cards: list[SceneCardOut]
    scenes: list[PlannedSceneOut]
