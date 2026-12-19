"""Mesas (campanhas): corpos de entrada e respostas.

As respostas usam `extra="forbid"`: um campo a mais é erro, não vazamento.
"""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StrictInt, StringConstraints, model_validator

from app.schemas.sheet import AgeGroup, AttributeId, Attributes, Die, Injury, IntimacyOption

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
