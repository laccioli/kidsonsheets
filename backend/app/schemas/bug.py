"""Relatos de bug (contrato D1, seção 6)."""

from pydantic import BaseModel, ConfigDict, Field, field_validator


class BugReportCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    message: str = Field(max_length=2000)
    page: str = Field(default="", max_length=300)

    @field_validator("message")
    @classmethod
    def _message_length(cls, value: str) -> str:
        value = value.strip()
        if not 5 <= len(value) <= 2000:
            raise ValueError("O relato precisa ter de 5 a 2000 caracteres.")
        return value


class BugReportCreated(BaseModel):
    id: int


class BugReportPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")

    resolved: bool


class BugReportOut(BaseModel):
    id: int
    username: str
    message: str
    page: str
    user_agent: str
    created_at: str
    resolved_at: str | None
