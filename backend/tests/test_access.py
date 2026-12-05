"""Código de convite e modo aberto/fechado do cadastro (contrato_admin seção 12, API 1.9)."""
import re

import pytest

from helpers import PASSWORD, code_of, login, register, token_of, use_token

ADMIN_PW = "senha-do-admin-de-teste-1"
CODE_RE = re.compile(r"^KIDS-[A-HJKMN-Z2-9]{4}-[A-HJKMN-Z2-9]{4}$")


def reg(client, username, invite=None):
    body = {"username": username, "password": PASSWORD}
    if invite is not None:
        body["invite_code"] = invite
    return client.post("/api/auth/register", json=body)


@pytest.fixture
def site(make_client):
    """Servidor fechado (modo invite) com administrador configurado; devolve (cliente, código)."""

    def build(**overrides):
        c = make_client(registration_default_mode="invite", admin_password=ADMIN_PW, **overrides)
        assert login(c, "admin", ADMIN_PW).status_code == 200
        code = c.get("/api/admin/registration").json()["invite_code"]
        admin = token_of(c)
        use_token(c, None)
        return c, code, admin

    return build


def test_codigo_gerado_no_formato(site):
    _, code, _ = site()
    assert CODE_RE.match(code)


def test_fechado_sem_codigo(site):
    c, _, _ = site()
    resp = reg(c, "bob")
    assert resp.status_code == 403 and code_of(resp) == "invite_required"
    assert code_of(reg(c, "bob", "  ")) == "invite_required"


def test_fechado_codigo_errado(site):
    c, _, _ = site()
    resp = reg(c, "bob", "KIDS-AAAA-BBBB")
    assert resp.status_code == 403 and code_of(resp) == "invalid_invite_code"


def test_codigo_certo_em_outra_caixa_com_espacos_e_hifens(site):
    c, code, _ = site()
    mangled = " " + code.lower().replace("-", " ") + " "
    assert reg(c, "bob", mangled).status_code == 201
    use_token(c, None)
    assert reg(c, "carol", code.replace("-", "")).status_code == 201  # reutilizável


def test_nome_existente_com_codigo_errado_nao_vaza(site):
    c, code, _ = site()
    assert reg(c, "bob", code).status_code == 201
    use_token(c, None)
    assert code_of(reg(c, "bob", "KIDS-AAAA-BBBB")) == "invalid_invite_code"
    assert code_of(reg(c, "admin", "KIDS-AAAA-BBBB")) == "invalid_invite_code"
    assert code_of(reg(c, "bob", code)) == "username_taken"


def test_modo_aberto_ignora_o_campo(make_client):
    c = make_client(registration_default_mode="open")
    assert reg(c, "bob", "qualquer").status_code == 201
    assert code_of(reg(make_client(), "x_x")) is None


def test_registro_desligado_vence_tudo(make_client):
    c = make_client(registration_enabled=False, registration_default_mode="open")
    assert code_of(reg(c, "bob")) == "registration_disabled"
    assert c.get("/api/auth/registration").json() == {"enabled": False, "invite_required": False}


def test_rota_publica_nao_vaza_o_codigo(site):
    c, code, _ = site()
    resp = c.get("/api/auth/registration")
    assert resp.status_code == 200
    assert resp.json() == {"enabled": True, "invite_required": True}
    assert code not in resp.text


def test_modo_padrao_open_na_rota_publica(make_client):
    assert make_client(registration_default_mode="open").get("/api/auth/registration").json() == {
        "enabled": True,
        "invite_required": False,
    }


def test_painel_patch_abre_e_fecha(site):
    c, code, admin = site()
    use_token(c, admin)
    resp = c.patch("/api/admin/registration", json={"mode": "open"})
    assert resp.status_code == 200
    assert resp.headers["cache-control"] == "no-store"
    assert resp.json() == {"mode": "open", "invite_code": code, "env_enabled": True}
    use_token(c, None)
    assert c.get("/api/auth/registration").json()["invite_required"] is False
    assert reg(c, "bob").status_code == 201
    use_token(c, admin)
    assert c.patch("/api/admin/registration", json={"mode": "invite"}).json()["mode"] == "invite"
    use_token(c, None)
    assert code_of(reg(c, "carol")) == "invite_required"


@pytest.mark.parametrize("body", [{"mode": "x"}, {}, {"mode": "open", "a": 1}])
def test_patch_invalido_da_422(site, body):
    c, _, admin = site()
    use_token(c, admin)
    assert c.patch("/api/admin/registration", json=body).status_code == 422


def test_rotacao_invalida_o_codigo_antigo(site):
    c, old, admin = site()
    use_token(c, admin)
    resp = c.post("/api/admin/registration/rotate-code")
    assert resp.status_code == 200 and resp.headers["cache-control"] == "no-store"
    new = resp.json()["invite_code"]
    assert new != old and CODE_RE.match(new)
    use_token(c, None)
    assert code_of(reg(c, "bob", old)) == "invalid_invite_code"
    assert reg(c, "bob", new).status_code == 201


def test_rotas_do_painel_recusam_nao_admin_e_anonimo(site):
    c, code, _ = site()
    calls = [
        lambda: c.get("/api/admin/registration"),
        lambda: c.patch("/api/admin/registration", json={"mode": "open"}),
        lambda: c.post("/api/admin/registration/rotate-code"),
    ]
    for call in calls:
        assert call().status_code == 401
    assert reg(c, "bob", code).status_code == 201
    for call in calls:
        resp = call()
        assert resp.status_code == 403 and code_of(resp) == "admin_required"


def test_env_enabled_falso_no_painel(site):
    c, _, admin = site(registration_enabled=False)
    use_token(c, admin)
    assert c.get("/api/admin/registration").json()["env_enabled"] is False


def test_limite_de_tentativas_erradas_e_codigo_certo_nao_conta(site):
    c, code, _ = site(invite_max_attempts=3)
    for _ in range(3):
        assert code_of(reg(c, "bob", "KIDS-AAAA-BBBB")) == "invalid_invite_code"
    resp = reg(c, "bob", code)
    assert resp.status_code == 429 and code_of(resp) == "too_many_attempts"


def test_codigo_certo_nao_gasta_tentativas(site):
    c, code, _ = site(invite_max_attempts=2)
    for i in range(4):
        use_token(c, None)
        assert reg(c, f"user{i}", code).status_code == 201
    use_token(c, None)
    assert code_of(reg(c, "zzz", "KIDS-AAAA-BBBB")) == "invalid_invite_code"


def test_subir_de_novo_nao_troca_o_codigo(make_client):
    a = make_client(registration_default_mode="invite", admin_password=ADMIN_PW)
    login(a, "admin", ADMIN_PW)
    code = a.get("/api/admin/registration").json()["invite_code"]
    b = make_client(registration_default_mode="invite", admin_password=ADMIN_PW)
    login(b, "admin", ADMIN_PW)
    assert b.get("/api/admin/registration").json()["invite_code"] == code


def test_login_nao_muda_com_o_modo(site):
    c, code, _ = site()
    reg(c, "bob", code)
    use_token(c, None)
    assert login(c, "bob").status_code == 200
