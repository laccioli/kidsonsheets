"""Respostas do painel do administrador."""

from typing import Literal

from pydantic import BaseModel, ConfigDict


class AdminUserOut(BaseModel):
    id: int
    username: str
    created_at: str
    is_admin: bool
    must_change_password: bool
    sheet_count: int
    campaign_count: int


class AdminPasswordReset(BaseModel):
    user_id: int
    username: str
    temporary_password: str


class RegistrationAdminOut(BaseModel):
    mode: str
    invite_code: str
    env_enabled: bool


class RegistrationPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")

    mode: Literal["invite", "open"]
