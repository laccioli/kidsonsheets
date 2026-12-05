"""Mesas (campanhas): corpos de entrada e respostas (contrato de campanhas, seção 5).

As respostas usam `extra="forbid"`: um campo a mais é erro, não vazamento.
"""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from app.schemas.sheet import AgeGroup, Attributes, Injury, IntimacyOption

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
