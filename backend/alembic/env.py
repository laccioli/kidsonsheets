"""Ambiente do Alembic.

Dois caminhos:
- Dentro da aplicação (lifespan): `config.attributes["connection"]` traz uma conexão já aberta
  pelo engine assíncrono (via `run_sync`); usamos ela direto, sem `asyncio.run` e sem mexer no logging.
- Linha de comando: cria um engine assíncrono com a URL de `Settings` e roda com `asyncio.run`.
"""

import asyncio
from logging.config import fileConfig

from alembic import context
from sqlalchemy import Connection

from app.db.models import Base

config = context.config
target_metadata = Base.metadata


def _run_migrations(connection: Connection) -> None:
    context.configure(
        connection=connection,
        target_metadata=target_metadata,
        render_as_batch=True,  # SQLite não tem ALTER completo; batch recria a tabela quando preciso
    )
    with context.begin_transaction():
        context.run_migrations()


def _database_url() -> str:
    url = config.get_main_option("sqlalchemy.url")
    if url:
        return url
    from app.core.config import get_settings

    return get_settings().database_url


def run_migrations_offline() -> None:
    context.configure(
        url=_database_url(),
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        render_as_batch=True,
    )
    with context.begin_transaction():
        context.run_migrations()


async def _run_async_cli() -> None:
    from app.db.engine import build_engine, prepare_directories
    from app.core.config import get_settings

    url = _database_url()
    prepare_directories(url, get_settings().media_dir)
    engine = build_engine(url)
    try:
        async with engine.begin() as conn:
            await conn.run_sync(_run_migrations)
    finally:
        await engine.dispose()


def run_migrations_online() -> None:
    connection = config.attributes.get("connection")
    if connection is not None:
        _run_migrations(connection)
        return
    if config.config_file_name is not None:
        fileConfig(config.config_file_name, disable_existing_loggers=False)
    asyncio.run(_run_async_cli())


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
