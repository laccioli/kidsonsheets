"""Configuração da aplicação (variáveis de ambiente com prefixo KOB_)."""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuração lida do ambiente e do arquivo `.env` (caminhos relativos ao diretório atual)."""

    model_config = SettingsConfigDict(env_prefix="KOB_", env_file=".env", extra="ignore")

    database_url: str = "sqlite+aiosqlite:///./data/kob.sqlite3"
    media_dir: Path = Path("./data/media")
    frontend_dist: Path | None = Path("../frontend/dist")
    cookie_secure: bool = False
    session_days: int = 30
    registration_enabled: bool = True
    registration_default_mode: str = "invite"
    invite_max_attempts: int = 20
    invite_window_seconds: int = 300
    admin_username: str = "admin"
    admin_password: str = ""
    login_max_attempts: int = 10
    login_window_seconds: int = 300
    max_portrait_bytes: int = 2_097_152
    max_scene_image_bytes: int = 8 * 1024 * 1024  # foto de pista, guardada como veio
    max_board_image_bytes: int = 2 * 1024 * 1024  # foto do quadro de investigação
    max_sheets_per_user: int = 50
    max_campaigns_per_user: int = 10
    max_campaign_members: int = 12
    campaign_join_max_attempts: int = 10
    campaign_join_window_seconds: int = 300


@lru_cache
def get_settings() -> Settings:
    """Devolve a instância de configuração em cache."""
    return Settings()
