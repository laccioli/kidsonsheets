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


def test_0004_preserves_users_sessions_sheets_and_campaigns(tmp_path: Path) -> None:
    """A 0004 acrescenta `must_change_password` sem recriar `users` (cascata apagaria os filhos)."""
    db = tmp_path / "antigo.sqlite3"
    engine = sa.create_engine("sqlite:///" + db.as_posix())
    with engine.begin() as conn:
        cfg = alembic_config()
        cfg.attributes["connection"] = conn
        command.upgrade(cfg, "0003_lines_and_veils")
    with engine.begin() as conn:
        conn.execute(
            sa.text(
                "INSERT INTO users (id, username, username_key, password_hash, created_at) "
                "VALUES (1, 'Antigo', 'antigo', 'x', '2026-12-04 10:00:00')"
            )
        )
        conn.execute(
            sa.text(
                "INSERT INTO sessions (user_id, token_hash, created_at, expires_at) "
                "VALUES (1, 'abc', '2026-12-04 10:00:00', '2099-01-01 00:00:00')"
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
        cols = [r[1] for r in conn.execute(sa.text("PRAGMA table_info(sheets)")).all()]
        notnull = [r[1] for r in conn.execute(sa.text("PRAGMA table_info(sheets)")).all() if r[3] and r[4] is None and r[1] != "id"]
        values = {"id": "'s1'", "owner_id": "1", "data": "'{}'", "created_at": "'2026-12-04 10:00:00'", "updated_at": "'2026-12-04 10:00:00'"}
        use = [c for c in cols if c in values or c in notnull]
        vals = [values.get(c, "''") for c in use]
        conn.execute(sa.text(f"INSERT INTO sheets ({', '.join(use)}) VALUES ({', '.join(vals)})"))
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
        row = conn.execute(sa.text("SELECT id, username, must_change_password FROM users")).one()
        assert tuple(row) == (1, "Antigo", 0)
        assert conn.execute(sa.text("SELECT token_hash FROM sessions")).scalar_one() == "abc"
        assert conn.execute(sa.text("SELECT id FROM sheets")).scalar_one() == "s1"
        assert conn.execute(sa.text("SELECT name FROM campaigns")).scalar_one() == "Mesa antiga"
        members = conn.execute(sa.text("SELECT campaign_id, user_id, role FROM campaign_members")).all()
        assert [tuple(m) for m in members] == [(7, 1, "gm")]
        assert conn.execute(sa.text("PRAGMA foreign_key_check")).all() == []
    engine.dispose()


def test_0005_creates_app_settings_and_keeps_data(tmp_path: Path) -> None:
    """A 0005 só cria `app_settings`: nada do que já existe é tocado."""
    db = tmp_path / "antigo.sqlite3"
    engine = sa.create_engine("sqlite:///" + db.as_posix())
    with engine.begin() as conn:
        cfg = alembic_config()
        cfg.attributes["connection"] = conn
        command.upgrade(cfg, "0004_must_change_password")
    with engine.begin() as conn:
        conn.execute(
            sa.text(
                "INSERT INTO users (id, username, username_key, password_hash, created_at) "
                "VALUES (1, 'Antigo', 'antigo', 'x', '2026-12-04 10:00:00')"
            )
        )
        conn.execute(
            sa.text(
                "INSERT INTO sessions (user_id, token_hash, created_at, expires_at) "
                "VALUES (1, 'abc', '2026-12-04 10:00:00', '2099-01-01 00:00:00')"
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
        info = conn.execute(sa.text("PRAGMA table_info(sheets)")).all()
        cols = [r[1] for r in info]
        required = {r[1] for r in info if r[3] and r[4] is None}
        values = {
            "id": "'s1'",
            "owner_id": "1",
            "data": "'{}'",
            "created_at": "'2026-12-04 10:00:00'",
            "updated_at": "'2026-12-04 10:00:00'",
        }
        use = [c for c in cols if c in values or c in required]
        vals = [values.get(c, "''") for c in use]
        conn.execute(sa.text(f"INSERT INTO sheets ({', '.join(use)}) VALUES ({', '.join(vals)})"))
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
        assert conn.execute(sa.text("SELECT username FROM users")).scalar_one() == "Antigo"
        assert conn.execute(sa.text("SELECT token_hash FROM sessions")).scalar_one() == "abc"
        assert conn.execute(sa.text("SELECT id FROM sheets")).scalar_one() == "s1"
        assert conn.execute(sa.text("SELECT name FROM campaigns")).scalar_one() == "Mesa antiga"
        members = conn.execute(sa.text("SELECT campaign_id, user_id, role FROM campaign_members")).all()
        assert [tuple(m) for m in members] == [(7, 1, "gm")]
        keys = {r[0] for r in conn.execute(sa.text("SELECT key FROM app_settings")).all()}
        assert keys == {"invite_code"}
        assert conn.execute(sa.text("PRAGMA foreign_key_check")).all() == []
    engine.dispose()


def _seed_0006(db: Path) -> None:
    """Banco na 0006 com usuário, mesa, membro e ficha."""
    engine = sa.create_engine("sqlite:///" + db.as_posix())
    with engine.begin() as conn:
        cfg = alembic_config()
        cfg.attributes["connection"] = conn
        command.upgrade(cfg, "0006_bug_reports")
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
        info = conn.execute(sa.text("PRAGMA table_info(sheets)")).all()
        cols = [r[1] for r in info]
        required = {r[1] for r in info if r[3] and r[4] is None}
        values = {
            "id": "'s1'",
            "owner_id": "1",
            "data": "'{}'",
            "created_at": "'2026-12-04 10:00:00'",
            "updated_at": "'2026-12-04 10:00:00'",
        }
        use = [c for c in cols if c in values or c in required]
        vals = [values.get(c, "''") for c in use]
        conn.execute(sa.text(f"INSERT INTO sheets ({', '.join(use)}) VALUES ({', '.join(vals)})"))
    engine.dispose()


def test_0007_creates_campaign_rolls_and_keeps_data(tmp_path: Path) -> None:
    """A 0007 só cria `campaign_rolls`: usuários, mesas, membros e fichas ficam intactos."""
    db = tmp_path / "antigo.sqlite3"
    _seed_0006(db)

    engine = sa.create_engine("sqlite:///" + db.as_posix())
    with engine.connect() as conn:
        tables = {r[0] for r in conn.execute(sa.text("SELECT name FROM sqlite_master WHERE type='table'"))}
        assert "campaign_rolls" not in tables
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
        assert conn.execute(sa.text("SELECT username FROM users")).scalar_one() == "Antigo"
        assert conn.execute(sa.text("SELECT id FROM sheets")).scalar_one() == "s1"
        assert conn.execute(sa.text("SELECT name FROM campaigns")).scalar_one() == "Mesa antiga"
        members = conn.execute(sa.text("SELECT campaign_id, user_id, role FROM campaign_members")).all()
        assert [tuple(m) for m in members] == [(7, 1, "gm")]
        cols = {r[1] for r in conn.execute(sa.text("PRAGMA table_info(campaign_rolls)")).all()}
        assert cols == {
            "id", "campaign_id", "sheet_id", "user_id", "username", "character_name", "attr", "die",
            "faces", "bonus", "total", "created_at",
        }
        assert conn.execute(sa.text("SELECT COUNT(*) FROM campaign_rolls")).scalar_one() == 0
        indexes = {r[1] for r in conn.execute(sa.text("PRAGMA index_list(campaign_rolls)")).all()}
        assert "ix_campaign_rolls_campaign_id" in indexes
        assert conn.execute(sa.text("PRAGMA foreign_key_check")).all() == []
    engine.dispose()


def test_0007_downgrade_drops_only_campaign_rolls(tmp_path: Path) -> None:
    """Voltar da 0007 para a 0006 apaga a tabela nova e não toca no resto."""
    db = tmp_path / "antigo.sqlite3"
    _seed_0006(db)
    engine = sa.create_engine("sqlite:///" + db.as_posix())
    with engine.begin() as conn:
        cfg = alembic_config()
        cfg.attributes["connection"] = conn
        command.upgrade(cfg, "0007_campaign_rolls")
    with engine.begin() as conn:
        conn.execute(
            sa.text(
                "INSERT INTO campaign_rolls (campaign_id, sheet_id, user_id, username, character_name, "
                "attr, die, faces, bonus, total, created_at) VALUES (7, 's1', 1, 'Antigo', 'Noah', "
                "'fight', 'd6', '[6, 3]', 2, 11, '2026-12-19 10:00:00')"
            )
        )
    with engine.begin() as conn:
        cfg = alembic_config()
        cfg.attributes["connection"] = conn
        command.downgrade(cfg, "0006_bug_reports")
    with engine.begin() as conn:
        tables = {r[0] for r in conn.execute(sa.text("SELECT name FROM sqlite_master WHERE type='table'"))}
        assert "campaign_rolls" not in tables
        indexes = {r[0] for r in conn.execute(sa.text("SELECT name FROM sqlite_master WHERE type='index'"))}
        assert "ix_campaign_rolls_campaign_id" not in indexes
        assert conn.execute(sa.text("SELECT username FROM users")).scalar_one() == "Antigo"
        assert conn.execute(sa.text("SELECT id FROM sheets")).scalar_one() == "s1"
        assert conn.execute(sa.text("SELECT name FROM campaigns")).scalar_one() == "Mesa antiga"
        assert conn.execute(sa.text("SELECT COUNT(*) FROM campaign_members")).scalar_one() == 1
    engine.dispose()


def test_0008_creates_npcs_and_hooks_tables(tmp_path: Path) -> None:
    """A 0008 cria `campaign_npcs` e `campaign_hooks` a partir de um banco na 0007 e deixa o resto."""
    db = tmp_path / "antigo.sqlite3"
    _seed_0006(db)
    engine = sa.create_engine("sqlite:///" + db.as_posix())
    with engine.begin() as conn:
        cfg = alembic_config()
        cfg.attributes["connection"] = conn
        command.upgrade(cfg, "0007_campaign_rolls")
    with engine.begin() as conn:
        tables = {r[0] for r in conn.execute(sa.text("SELECT name FROM sqlite_master WHERE type='table'"))}
        assert "campaign_npcs" not in tables and "campaign_hooks" not in tables
    with engine.begin() as conn:
        cfg = alembic_config()
        cfg.attributes["connection"] = conn
        command.upgrade(cfg, "0008_campaign_npcs_hooks")
    with engine.begin() as conn:
        npc_cols = {r[1] for r in conn.execute(sa.text("PRAGMA table_info(campaign_npcs)")).all()}
        assert npc_cols == {"id", "campaign_id", "name", "category", "note", "created_at"}
        hook_cols = {r[1] for r in conn.execute(sa.text("PRAGMA table_info(campaign_hooks)")).all()}
        assert hook_cols == {"id", "campaign_id", "text", "used", "created_at"}
        indexes = {r[1] for r in conn.execute(sa.text("PRAGMA index_list(campaign_npcs)")).all()}
        assert "ix_campaign_npcs_campaign_id" in indexes
        indexes = {r[1] for r in conn.execute(sa.text("PRAGMA index_list(campaign_hooks)")).all()}
        assert "ix_campaign_hooks_campaign_id" in indexes
        assert conn.execute(sa.text("SELECT COUNT(*) FROM campaign_npcs")).scalar_one() == 0
        assert conn.execute(sa.text("SELECT COUNT(*) FROM campaign_hooks")).scalar_one() == 0
        # padrões das colunas: nota vazia e gancho não usado
        conn.execute(sa.text(
            "INSERT INTO campaign_npcs (campaign_id, name, category, created_at) "
            "VALUES (7, 'Vera', 'Professores', '2026-12-20 10:00:00')"))
        conn.execute(sa.text(
            "INSERT INTO campaign_hooks (campaign_id, text, created_at) "
            "VALUES (7, 'Barulho no porão', '2026-12-20 10:00:00')"))
        assert conn.execute(sa.text("SELECT note FROM campaign_npcs")).scalar_one() == ""
        assert not conn.execute(sa.text("SELECT used FROM campaign_hooks")).scalar_one()
        assert conn.execute(sa.text("SELECT username FROM users")).scalar_one() == "Antigo"
        assert conn.execute(sa.text("SELECT name FROM campaigns")).scalar_one() == "Mesa antiga"
        assert conn.execute(sa.text("PRAGMA foreign_key_check")).all() == []
    engine.dispose()


def test_0008_app_start_applies_head_with_new_tables(tmp_path: Path) -> None:
    """Abrir o app sobre um banco antigo leva até a 0008 e as tabelas existem."""
    db = tmp_path / "antigo.sqlite3"
    _seed_0006(db)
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
        tables = {r[0] for r in conn.execute(sa.text("SELECT name FROM sqlite_master WHERE type='table'"))}
        assert {"campaign_npcs", "campaign_hooks"} <= tables
        assert conn.execute(sa.text("SELECT name FROM campaigns")).scalar_one() == "Mesa antiga"
    engine.dispose()


def test_0008_downgrade_drops_both_tables(tmp_path: Path) -> None:
    """Voltar da 0008 para a 0007 apaga as duas tabelas e não toca no resto."""
    db = tmp_path / "antigo.sqlite3"
    _seed_0006(db)
    engine = sa.create_engine("sqlite:///" + db.as_posix())
    with engine.begin() as conn:
        cfg = alembic_config()
        cfg.attributes["connection"] = conn
        command.upgrade(cfg, "0008_campaign_npcs_hooks")
    with engine.begin() as conn:
        conn.execute(sa.text(
            "INSERT INTO campaign_npcs (campaign_id, name, category, created_at) "
            "VALUES (7, 'Vera', 'Professores', '2026-12-20 10:00:00')"))
        conn.execute(sa.text(
            "INSERT INTO campaign_hooks (campaign_id, text, created_at) "
            "VALUES (7, 'Barulho no porão', '2026-12-20 10:00:00')"))
    with engine.begin() as conn:
        cfg = alembic_config()
        cfg.attributes["connection"] = conn
        command.downgrade(cfg, "0007_campaign_rolls")
    with engine.begin() as conn:
        tables = {r[0] for r in conn.execute(sa.text("SELECT name FROM sqlite_master WHERE type='table'"))}
        assert "campaign_npcs" not in tables and "campaign_hooks" not in tables
        assert "campaign_rolls" in tables
        indexes = {r[0] for r in conn.execute(sa.text("SELECT name FROM sqlite_master WHERE type='index'"))}
        assert "ix_campaign_npcs_campaign_id" not in indexes
        assert "ix_campaign_hooks_campaign_id" not in indexes
        assert conn.execute(sa.text("SELECT username FROM users")).scalar_one() == "Antigo"
        assert conn.execute(sa.text("SELECT name FROM campaigns")).scalar_one() == "Mesa antiga"
    engine.dispose()
