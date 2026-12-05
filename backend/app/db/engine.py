"""Engine assíncrono, pragmas do SQLite e migração até `head` (chamado no lifespan)."""

from collections.abc import AsyncIterator
from pathlib import Path
from typing import Any

from alembic import command
from alembic.config import Config
from fastapi import Request
from sqlalchemy import Connection, event
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine

BACKEND_DIR = Path(__file__).resolve().parents[2]
ALEMBIC_INI = BACKEND_DIR / "alembic.ini"
ALEMBIC_DIR = BACKEND_DIR / "alembic"


def sqlite_file_path(database_url: str) -> Path | None:
    """Caminho do arquivo SQLite da URL, ou None para banco em memória / outro dialeto."""
    url = make_url(database_url)
    if not url.get_backend_name() == "sqlite":
        return None
    database = url.database
    if not database or database == ":memory:" or database.startswith("file:"):
        return None
    return Path(database)


def build_engine(database_url: str) -> AsyncEngine:
    """Cria o engine (não abre conexão) e liga foreign_keys e WAL a cada conexão nova."""
    engine = create_async_engine(database_url)
    if make_url(database_url).get_backend_name() == "sqlite":
        use_wal = sqlite_file_path(database_url) is not None

        @event.listens_for(engine.sync_engine, "connect")
        def _sqlite_pragmas(dbapi_connection: Any, connection_record: Any) -> None:
            cursor = dbapi_connection.cursor()
            try:
                cursor.execute("PRAGMA foreign_keys=ON")
                if use_wal:
                    cursor.execute("PRAGMA journal_mode=WAL")
            finally:
                cursor.close()

    return engine


def build_sessionmaker(engine: AsyncEngine) -> async_sessionmaker[AsyncSession]:
    return async_sessionmaker(engine, expire_on_commit=False)


def alembic_config() -> Config:
    """Config do Alembic com caminhos absolutos (não depende do diretório atual)."""
    cfg = Config(str(ALEMBIC_INI))
    cfg.set_main_option("script_location", str(ALEMBIC_DIR))
    return cfg


def _upgrade_with_connection(connection: Connection) -> None:
    cfg = alembic_config()
    # O env.py usa esta conexão em vez de criar engine próprio (sem asyncio.run).
    cfg.attributes["connection"] = connection
    command.upgrade(cfg, "head")


async def migrate_to_head(engine: AsyncEngine) -> None:
    """Leva o banco até a última migração usando a conexão do próprio engine."""
    async with engine.begin() as conn:
        await conn.run_sync(_upgrade_with_connection)


def prepare_directories(database_url: str, media_dir: Path) -> None:
    db_path = sqlite_file_path(database_url)
    if db_path is not None:
        db_path.parent.mkdir(parents=True, exist_ok=True)
    (media_dir / "portraits").mkdir(parents=True, exist_ok=True)


async def get_db(request: Request) -> AsyncIterator[AsyncSession]:
    """Dependência: sessão do banco da aplicação que atende a requisição."""
    sessionmaker: async_sessionmaker[AsyncSession] = request.app.state.sessionmaker
    async with sessionmaker() as session:
        yield session
