"""Respostas do painel do administrador."""

from pydantic import BaseModel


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
