"""Migrações sobre banco que já tem dados: nada pode ser apagado no caminho."""

from pathlib import Path

import sqlalchemy as sa
from alembic import command
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.db.engine import alembic_config
from app.main import create_app


def test_0003_preserves_campaign_and_members(tmp_path: Path) -> None:
    """A 0003 acrescenta `lines_and_veils` sem recriar `campaigns`.

    Recriar a tabela (modo batch do Alembic no SQLite) apaga em cascata todos os
    `campaign_members`, porque as chaves estrangeiras ficam ligadas na conexão.
    """
    db = tmp_path / "antigo.sqlite3"
    engine = sa.create_engine("sqlite:///" + db.as_posix())
    with engine.begin() as conn:
        cfg = alembic_config()
        cfg.attributes["connection"] = conn
        command.upgrade(cfg, "0002_campaigns")
    with engine.begin() as conn:
        conn.execute(
            sa.text(
                "INSERT INTO users (id, username, username_key, password_hash, created_at) "
                "VALUES (1, 'Antigo', 'antigo', 'x', '2026-12-04 10:00:00')"
            )
        )
        conn.execute(
            sa.text(
                "INSERT INTO campaigns (id, name, description, owner_id, invite_code, invite_enabled, "
                "created_at, updated_at) VALUES (7, 'Mesa antiga', 'desc', 1, 'ABCDEFGH', 1, "
                "'2026-12-05 10:00:00', '2026-12-05 10:00:00')"
            )
        )
        conn.execute(
            sa.text(
                "INSERT INTO campaign_members (campaign_id, user_id, role, joined_at) "
                "VALUES (7, 1, 'gm', '2026-12-05 10:00:00')"
            )
        )
    engine.dispose()

    settings = Settings(
        _env_file=None,
        database_url="sqlite+aiosqlite:///" + db.as_posix(),
        media_dir=tmp_path / "media",
        frontend_dist=None,
    )
    with TestClient(create_app(settings)) as client:
        assert client.get("/api/health").status_code == 200

    engine = sa.create_engine("sqlite:///" + db.as_posix())
    with engine.begin() as conn:
        row = conn.execute(
            sa.text("SELECT id, name, description, invite_code, lines_and_veils FROM campaigns")
        ).one()
        assert tuple(row) == (7, "Mesa antiga", "desc", "ABCDEFGH", "")
        members = conn.execute(sa.text("SELECT campaign_id, user_id, role FROM campaign_members")).all()
        assert [tuple(m) for m in members] == [(7, 1, "gm")]
        assert conn.execute(sa.text("PRAGMA foreign_key_check")).all() == []
    engine.dispose()
