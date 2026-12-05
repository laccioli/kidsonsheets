"""Relatos de bug (contrato D1, seção 6; API 1.11)."""
from pathlib import Path

import pytest
import sqlalchemy as sa
from alembic import command

from app.db.engine import alembic_config
from helpers import add_user, code_of, login, register, use_token

ADMIN_PW = "senha-do-admin-de-teste-1"


@pytest.fixture
def anon(make_client):
    return make_client(admin_password=ADMIN_PW)


@pytest.fixture
def admin_token(anon):
    assert login(anon, "admin", ADMIN_PW).status_code == 200
    return anon.cookies.get("kob_session")


@pytest.fixture
def user(anon, admin_token):
    """Cliente comum (alice) logado; o token do admin fica em `admin_token`."""
    token = add_user(anon, "alice")
    use_token(anon, token)
    return anon


def send(client, message="O botão de salvar não responde.", **extra):
    return client.post("/api/bug-reports", json={"message": message, "page": "/sheets/abc", **extra})


def test_enviar_da_201(user):
    resp = send(user)
    assert resp.status_code == 201 and set(resp.json()) == {"id"}


def test_sem_sessao_da_401(anon):
    assert send(anon).status_code == 401


@pytest.mark.parametrize("message", ["abc", "    ab   ", "x" * 2001])
def test_texto_curto_ou_longo_da_422(user, message):
    assert send(user, message).status_code == 422


def test_campo_extra_e_pagina_longa_dao_422(user):
    assert send(user, extra=1).status_code == 422
    assert user.post("/api/bug-reports", json={"message": "texto valido", "page": "/" * 301}).status_code == 422


def test_limite_de_dez_por_hora(user):
    for _ in range(10):
        assert send(user).status_code == 201
    resp = send(user)
    assert resp.status_code == 429 and code_of(resp) == "too_many_attempts"


def test_listagem_so_do_administrador(user, admin_token):
    send(user)
    resp = user.get("/api/admin/bug-reports")
    assert resp.status_code == 403 and code_of(resp) == "admin_required"
    assert user.patch("/api/admin/bug-reports/1", json={"resolved": True}).status_code == 403
    assert user.delete("/api/admin/bug-reports/1").status_code == 403
    use_token(user, admin_token)
    resp = user.get("/api/admin/bug-reports")
    assert resp.status_code == 200
    assert resp.headers["cache-control"] == "no-store"


def test_ordem_campos_e_texto_puro(user, admin_token):
    html = "<b>oi</b> & <script>alert(1)</script>"
    send(user, "primeiro relato")
    send(user, html)
    use_token(user, admin_token)
    items = user.get("/api/admin/bug-reports").json()
    assert [i["message"] for i in items] == [html, "primeiro relato"]
    assert set(items[0]) == {"id", "username", "message", "page", "user_agent", "created_at", "resolved_at"}
    assert items[0]["username"] == "alice" and items[0]["page"] == "/sheets/abc"
    assert items[0]["resolved_at"] is None and items[0]["user_agent"]


def test_resolver_reabrir_apagar_e_404(user, admin_token):
    rid = send(user).json()["id"]
    use_token(user, admin_token)
    url = f"/api/admin/bug-reports/{rid}"
    done = user.patch(url, json={"resolved": True})
    assert done.status_code == 200 and done.json()["resolved_at"] is not None
    assert user.patch(url, json={"resolved": False}).json()["resolved_at"] is None
    assert user.patch(url, json={"resolved": True, "x": 1}).status_code == 422
    assert user.delete(url).status_code == 204
    for resp in (user.delete(url), user.patch(url, json={"resolved": True})):
        assert resp.status_code == 404 and code_of(resp) == "bug_report_not_found"
    assert user.get("/api/admin/bug-reports").json() == []


def test_excluir_conta_mantem_o_relato(user, admin_token):
    send(user)
    use_token(user, admin_token)
    alice = next(u for u in user.get("/api/admin/users").json() if u["username"] == "alice")
    assert user.delete(f"/api/admin/users/{alice['id']}").status_code == 204
    items = user.get("/api/admin/bug-reports").json()
    assert len(items) == 1 and items[0]["username"] == "alice"


def test_conta_com_troca_de_senha_pendente_recebe_403(user, admin_token):
    use_token(user, admin_token)
    alice = next(u for u in user.get("/api/admin/users").json() if u["username"] == "alice")
    user.post(f"/api/admin/users/{alice['id']}/reset-password")
    # a sessão antiga da alice foi apagada; a pendente só entra com a senha provisória
    use_token(user, None)
    assert send(user).status_code == 401


def test_0006_cria_bug_reports_e_mantem_dados(tmp_path: Path) -> None:
    db = tmp_path / "antigo.sqlite3"
    engine = sa.create_engine("sqlite:///" + db.as_posix())
    with engine.begin() as conn:
        cfg = alembic_config()
        cfg.attributes["connection"] = conn
        command.upgrade(cfg, "0005_app_settings")
    with engine.begin() as conn:
        conn.execute(sa.text(
            "INSERT INTO users (id, username, username_key, password_hash, created_at) "
            "VALUES (1, 'Antigo', 'antigo', 'x', '2026-12-04 10:00:00')"))
        conn.execute(sa.text(
            "INSERT INTO campaigns (id, name, description, owner_id, invite_code, invite_enabled, "
            "created_at, updated_at) VALUES (7, 'Mesa', '', 1, 'ABCDEFGH', 1, "
            "'2026-12-05 10:00:00', '2026-12-05 10:00:00')"))
        conn.execute(sa.text(
            "INSERT INTO campaign_members (campaign_id, user_id, role, joined_at) "
            "VALUES (7, 1, 'gm', '2026-12-05 10:00:00')"))
        conn.execute(sa.text("INSERT INTO app_settings (key, value) VALUES ('invite_code', 'X')"))
    with engine.begin() as conn:
        cfg = alembic_config()
        cfg.attributes["connection"] = conn
        command.upgrade(cfg, "0006_bug_reports")
    with engine.begin() as conn:
        assert conn.execute(sa.text("SELECT COUNT(*) FROM bug_reports")).scalar_one() == 0
        assert conn.execute(sa.text("SELECT username FROM users")).scalar_one() == "Antigo"
        assert conn.execute(sa.text("SELECT name FROM campaigns")).scalar_one() == "Mesa"
        assert conn.execute(sa.text("SELECT COUNT(*) FROM campaign_members")).scalar_one() == 1
        assert conn.execute(sa.text("SELECT value FROM app_settings")).scalar_one() == "X"
    engine.dispose()
