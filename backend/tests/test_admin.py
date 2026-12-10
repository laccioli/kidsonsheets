"""Painel do administrador, troca de senha e troca obrigatória."""
import re

import pytest

from helpers import PASSWORD, add_user, code_of, login, new_sheet, register, token_of, use_token

NEW = "outra-senha-456"
ADMIN_PW = "senha-do-admin-de-teste-1"  # só para os testes: o servidor de verdade lê da variável
TEMP_RE = re.compile(r"^[a-km-z2-9]{4}-[a-km-z2-9]{4}-[a-km-z2-9]{4}$")


@pytest.fixture
def anon(make_client):
    """Cliente sem sessão, em um servidor com conta de administrador configurada."""
    return make_client(admin_password=ADMIN_PW)


@pytest.fixture
def client(anon):
    """Cliente já logado como administrador (`admin`)."""
    resp = login(anon, "admin", ADMIN_PW)
    assert resp.status_code == 200, resp.text
    return anon


@pytest.fixture
def user_client(make_client):
    """Servidor sem administrador configurado, cliente logado como `alice` (conta comum)."""
    c = make_client()
    assert register(c, "alice").status_code == 201
    return c


@pytest.fixture
def user_token(user_client):
    return token_of(user_client)


def _id_of(client, token: str) -> int:
    use_token(client, token)
    return client.get("/api/auth/me").json()["id"]


def _reset(client, user_id: int):
    return client.post(f"/api/admin/users/{user_id}/reset-password")


@pytest.fixture
def pending(client, bob_token):
    """admin redefine bob; devolve (id do bob, senha provisória). Cliente volta para o admin."""
    admin = token_of(client)
    bob_id = _id_of(client, bob_token)
    use_token(client, admin)
    resp = _reset(client, bob_id)
    assert resp.status_code == 200, resp.text
    return bob_id, resp.json()["temporary_password"]


# --- quem é administrador (seção 8) ----------------------------------------------------------

def test_so_a_conta_configurada_e_admin(client, bob_token):
    me = client.get("/api/auth/me").json()
    assert me["username"] == "admin" and me["is_admin"] is True
    use_token(client, bob_token)
    assert client.get("/api/auth/me").json()["is_admin"] is False


def test_primeira_conta_comum_nao_e_admin(make_client):
    c = make_client()
    assert register(c, "alice").json()["is_admin"] is False
    assert c.get("/api/admin/users").status_code == 403


@pytest.mark.parametrize("password", ["", "curta-demai", "x" * 129])
def test_senha_vazia_ou_invalida_nao_ha_administrador(make_client, password):
    c = make_client(admin_password=password)
    assert login(c, "admin", password or "qualquer-coisa-123").status_code != 200
    assert register(c, "alice").json()["is_admin"] is False


def test_nome_invalido_nao_ha_administrador(make_client):
    c = make_client(admin_username="a b", admin_password=ADMIN_PW)
    assert login(c, "a b", ADMIN_PW).status_code in (401, 422)


def test_nome_configurado_diferente_de_admin(make_client):
    c = make_client(admin_username="Chefe", admin_password=ADMIN_PW)
    resp = login(c, "chefe", ADMIN_PW)
    assert resp.status_code == 200 and resp.json()["is_admin"] is True


# --- subida: criação e sincronização (8.2) ---------------------------------------------------

def test_subida_cria_a_conta_sem_troca_pendente(anon):
    resp = login(anon, "admin", ADMIN_PW)
    assert resp.status_code == 200
    assert resp.json()["must_change_password"] is False



def test_subida_com_senha_que_confere_nao_derruba_sessao(make_client):
    c1 = make_client(admin_password=ADMIN_PW)
    login(c1, "admin", ADMIN_PW)
    token = token_of(c1)
    c2 = make_client(admin_password=ADMIN_PW)
    use_token(c2, token)
    assert c2.get("/api/auth/me").status_code == 200


def test_subida_com_senha_nova_sincroniza_e_derruba_sessoes(make_client):
    c1 = make_client(admin_password=ADMIN_PW)
    login(c1, "admin", ADMIN_PW)
    token = token_of(c1)
    novo = "outra-senha-do-admin-2"
    c2 = make_client(admin_password=novo)
    use_token(c2, token)
    assert c2.get("/api/auth/me").status_code == 401
    use_token(c2, None)
    assert login(c2, "admin", ADMIN_PW).status_code == 401
    assert login(c2, "admin", novo).status_code == 200


def test_sincronizacao_zera_a_troca_pendente(make_client):
    c1 = make_client(admin_password=ADMIN_PW)
    # marca troca pendente direto no banco da aplicação
    import sqlalchemy as sa

    url = str(c1.app.state.settings.database_url).replace("sqlite+aiosqlite", "sqlite")
    eng = sa.create_engine(url)
    with eng.begin() as conn:
        conn.execute(sa.text("UPDATE users SET must_change_password = 1 WHERE username_key = 'admin'"))
    eng.dispose()
    c2 = make_client(admin_password="outra-senha-do-admin-2")
    assert login(c2, "admin", "outra-senha-do-admin-2").json()["must_change_password"] is False


# --- proteções (8.3) -------------------------------------------------------------------------

@pytest.mark.parametrize("name", ["admin", "ADMIN", "Admin"])
@pytest.mark.parametrize("configured", [True, False])
def test_nome_reservado_no_cadastro(make_client, name, configured):
    c = make_client(admin_password=ADMIN_PW if configured else "")
    resp = register(c, name)
    assert resp.status_code == 409
    assert code_of(resp) == "username_taken"


def test_admin_nao_troca_a_propria_senha(client):
    resp = client.post(
        "/api/auth/password", json={"current_password": ADMIN_PW, "new_password": NEW + "xxxx"}
    )
    assert resp.status_code == 400
    assert code_of(resp) == "password_managed_by_config"


def test_admin_nao_redefine_a_propria_senha(client):
    me = client.get("/api/auth/me").json()["id"]
    assert code_of(_reset(client, me)) == "cannot_reset_self"



# --- GET /admin/users -----------------------------------------------------------------------

def test_lista_sem_sessao_da_401(anon):
    assert anon.get("/api/admin/users").status_code == 401


def test_lista_para_nao_admin_da_403(client, bob_token):
    use_token(client, bob_token)
    resp = client.get("/api/admin/users")
    assert resp.status_code == 403
    assert code_of(resp) == "admin_required"


def test_lista_campos_exatos_contagem_e_sem_hash(client, bob_token):
    new_sheet(client)
    new_sheet(client)
    resp = client.get("/api/admin/users")
    assert resp.status_code == 200
    rows = resp.json()
    assert [r["username"] for r in rows] == ["admin", "bob"]
    for row in rows:
        assert set(row) == {"id", "username", "created_at", "is_admin", "must_change_password", "sheet_count", "campaign_count"}
    assert [r["sheet_count"] for r in rows] == [2, 0]
    assert [r["is_admin"] for r in rows] == [True, False]
    assert "argon2" not in resp.text and "password_hash" not in resp.text


# --- redefinir ------------------------------------------------------------------------------

def test_redefinir_usuario_inexistente_da_404(client):
    resp = _reset(client, 9999)
    assert resp.status_code == 404
    assert code_of(resp) == "user_not_found"


def test_redefinir_a_propria_conta_da_400(client):
    me = client.get("/api/auth/me").json()["id"]
    resp = _reset(client, me)
    assert resp.status_code == 400
    assert code_of(resp) == "cannot_reset_self"


def test_redefinir_por_nao_admin_da_403(client, bob_token):
    admin_id = client.get("/api/auth/me").json()["id"]
    use_token(client, bob_token)
    resp = _reset(client, admin_id)
    assert resp.status_code == 403
    assert code_of(resp) == "admin_required"


def test_redefinir_sem_sessao_da_401(anon):
    assert _reset(anon, 1).status_code == 401


def test_redefinir_formato_e_no_store(client, bob_token):
    bob_id = _id_of(client, bob_token)
    use_token(client, None)
    login(client, "admin", ADMIN_PW)
    resp = _reset(client, bob_id)
    assert resp.status_code == 200
    assert resp.headers["cache-control"] == "no-store"
    body = resp.json()
    assert set(body) == {"user_id", "username", "temporary_password"}
    assert body["user_id"] == bob_id and body["username"] == "bob"
    assert TEMP_RE.match(body["temporary_password"])
    row = next(r for r in client.get("/api/admin/users").json() if r["id"] == bob_id)
    assert row["must_change_password"] is True


def test_redefinir_troca_as_senhas_e_derruba_sessoes(client, bob_token, pending):
    _, temp = pending
    use_token(client, bob_token)
    assert client.get("/api/auth/me").status_code == 401  # sessão antiga caiu
    use_token(client, None)
    assert login(client, "bob").status_code == 401  # senha antiga
    resp = login(client, "bob", temp)
    assert resp.status_code == 200
    assert resp.json()["must_change_password"] is True


def test_redefinir_zera_o_limitador(make_client):
    c = make_client(login_max_attempts=3, admin_password=ADMIN_PW)
    c.cookies.clear()
    bob_id = register(c, "bob").json()["id"]
    c.cookies.clear()
    for _ in range(3):
        assert login(c, "bob", "errada-errada").status_code == 401
    assert login(c, "bob").status_code == 429
    login(c, "admin", ADMIN_PW)
    temp = _reset(c, bob_id).json()["temporary_password"]
    c.cookies.clear()
    assert login(c, "bob", temp).status_code == 200


def test_provisoria_nao_vai_para_o_log(client, bob_token, caplog):
    bob_id = _id_of(client, bob_token)
    use_token(client, None)
    login(client, "admin", ADMIN_PW)
    with caplog.at_level("DEBUG"):
        temp = _reset(client, bob_id).json()["temporary_password"]
    assert temp not in caplog.text
    assert "admin" in caplog.text and "bob" in caplog.text


# --- troca pendente -------------------------------------------------------------------------

# Os presets são públicos (respondem até sem sessão), por isso não entram aqui.
@pytest.mark.parametrize("path", ["/api/sheets", "/api/campaigns", "/api/admin/users"])
def test_troca_pendente_bloqueia_rotas(client, pending, path):
    use_token(client, None)
    login(client, "bob", pending[1])
    resp = client.get(path)
    assert resp.status_code == 403
    assert code_of(resp) == "password_change_required"


def test_troca_pendente_deixa_me_logout_e_password(client, pending):
    use_token(client, None)
    login(client, "bob", pending[1])
    assert client.get("/api/auth/me").status_code == 200
    assert client.post("/api/auth/password", json={"current_password": pending[1], "new_password": NEW}).status_code == 200
    assert client.get("/api/sheets").status_code == 200
    assert client.post("/api/auth/logout").status_code == 204


def test_logout_com_troca_pendente(client, pending):
    use_token(client, None)
    login(client, "bob", pending[1])
    assert client.post("/api/auth/logout").status_code == 204
    assert client.get("/api/auth/me").status_code == 401


def test_depois_da_troca_tudo_volta(client, pending):
    use_token(client, None)
    login(client, "bob", pending[1])
    resp = client.post("/api/auth/password", json={"current_password": pending[1], "new_password": NEW})
    assert resp.json()["must_change_password"] is False
    for path in ("/api/sheets", "/api/campaigns", "/api/presets"):
        assert client.get(path).status_code == 200, path


# --- POST /auth/password --------------------------------------------------------------------

def _pw(user_client, current=PASSWORD, new=NEW):
    return user_client.post("/api/auth/password", json={"current_password": current, "new_password": new})


def test_trocar_senha_sem_sessao_da_401(anon):
    assert _pw(anon).status_code == 401


def test_trocar_senha_atual_errada(user_client):
    resp = _pw(user_client, current="nao-e-essa-123")
    assert resp.status_code == 400
    assert code_of(resp) == "wrong_current_password"


def test_trocar_senha_igual_a_atual(user_client):
    resp = _pw(user_client, new=PASSWORD)
    assert resp.status_code == 400
    assert code_of(resp) == "same_password"


@pytest.mark.parametrize("new", ["curta", "x" * 129])
def test_trocar_senha_fora_do_tamanho_da_422(user_client, new):
    assert _pw(user_client, new=new).status_code == 422


def test_trocar_senha_campo_extra_da_422(user_client):
    resp = user_client.post(
        "/api/auth/password", json={"current_password": PASSWORD, "new_password": NEW, "x": 1}
    )
    assert resp.status_code == 422


def test_trocar_senha_derruba_as_outras_sessoes_e_mantem_a_atual(user_client, user_token):
    use_token(user_client, None)
    login(user_client, "alice")
    other = token_of(user_client)
    assert other != user_token
    resp = _pw(user_client)
    assert resp.status_code == 200
    assert set(resp.json()) == {"id", "username", "created_at", "is_admin", "must_change_password"}
    assert user_client.get("/api/auth/me").status_code == 200
    use_token(user_client, user_token)
    assert user_client.get("/api/auth/me").status_code == 401
    use_token(user_client, None)
    assert login(user_client, "alice").status_code == 401
    assert login(user_client, "alice", NEW).status_code == 200


def test_trocar_senha_estourando_o_limite_da_429(make_client):
    c = make_client(login_max_attempts=3)
    register(c, "alice")
    for _ in range(3):
        assert code_of(_pw(c, current="errada-errada")) == "wrong_current_password"
    resp = _pw(c, current="errada-errada")
    assert resp.status_code == 429
    assert code_of(resp) == "too_many_attempts"
    assert _pw(c).status_code == 429


# --- DELETE /admin/users/{id} ----------------------------------------------

from helpers import PNG, create_campaign, join_campaign, link_sheet, new_campaign, put_sheet  # noqa: E402


def _delete(client, user_id: int):
    return client.delete(f"/api/admin/users/{user_id}")


def test_excluir_sem_sessao_da_401(anon):
    assert _delete(anon, 2).status_code == 401


def test_excluir_por_nao_admin_da_403(client, bob_token):
    admin_id = client.get("/api/auth/me").json()["id"]
    use_token(client, bob_token)
    resp = _delete(client, admin_id)
    assert resp.status_code == 403
    assert code_of(resp) == "admin_required"


def test_excluir_inexistente_da_404(client):
    resp = _delete(client, 9999)
    assert resp.status_code == 404
    assert code_of(resp) == "user_not_found"


def test_excluir_a_si_mesmo_da_400(client):
    resp = _delete(client, client.get("/api/auth/me").json()["id"])
    assert resp.status_code == 400
    assert code_of(resp) == "cannot_delete_self"


def _relation_to(client, sheet_id: str, target: str):
    cur = client.get(f"/api/sheets/{sheet_id}").json()
    data = cur["data"]
    data["relationships"] = [
        {"id": "r1", "target_sheet_id": target, "name": "Colega", "description": ""}
    ]
    resp = put_sheet(client, cur, data)
    assert resp.status_code == 200, resp.text


def test_excluir_conta_completa(client, media_dir, bob_token):
    admin = token_of(client)
    vic = add_user(client, "vic")
    carol = add_user(client, "carol")

    # vic: ficha com retrato, e uma mesa que ele mestra
    use_token(client, vic)
    vic_sheet = new_sheet(client)
    assert client.post(
        f"/api/sheets/{vic_sheet['id']}/portrait", files={"file": ("a.png", PNG, "image/png")}
    ).status_code == 200
    vic_sheet_b = new_sheet(client)
    own = new_campaign(client, "Mesa do Vic")
    assert link_sheet(client, own["id"], vic_sheet_b["id"]).status_code == 200
    portraits = list((media_dir / "portraits").iterdir())
    assert len(portraits) == 1

    # carol joga na mesa do vic com uma ficha
    use_token(client, carol)
    carol_in_own = new_sheet(client)
    assert join_campaign(client, own["invite_code"]).status_code == 200
    assert link_sheet(client, own["id"], carol_in_own["id"]).status_code == 200

    # bob mestra outra mesa, vic joga nela e bob aponta uma relação para a ficha do vic
    use_token(client, bob_token)
    bob_sheet = new_sheet(client)
    other = new_campaign(client, "Mesa do Bob")
    assert link_sheet(client, other["id"], bob_sheet["id"]).status_code == 200
    use_token(client, vic)
    assert join_campaign(client, other["invite_code"]).status_code == 200
    # a ficha do vic usada na mesa do bob é a primeira (a segunda está na mesa dele)
    assert link_sheet(client, other["id"], vic_sheet["id"]).status_code == 200
    use_token(client, bob_token)
    _relation_to(client, bob_sheet["id"], vic_sheet["id"])

    use_token(client, admin)
    row = next(r for r in client.get("/api/admin/users").json() if r["username"] == "vic")
    assert row["sheet_count"] == 2 and row["campaign_count"] == 1
    vic_id = row["id"]
    victim_pw = PASSWORD

    resp = _delete(client, vic_id)
    assert resp.status_code == 204 and resp.content == b""

    # retrato saiu do disco
    assert list((media_dir / "portraits").iterdir()) == []
    # a lista não tem mais o vic; as outras contas continuam
    names = [r["username"] for r in client.get("/api/admin/users").json()]
    assert names == ["admin", "bob", "carol"]
    # sessão e login
    use_token(client, vic)
    assert client.get("/api/auth/me").status_code == 401
    use_token(client, None)
    assert login(client, "vic", victim_pw).status_code == 401

    # relação do bob: alvo zerado, nome fica; ficha e mesa do bob intactas
    use_token(client, bob_token)
    data = client.get(f"/api/sheets/{bob_sheet['id']}").json()["data"]
    assert data["relationships"][0]["target_sheet_id"] is None
    assert data["relationships"][0]["name"] == "Colega"
    camp = client.get(f"/api/campaigns/{other['id']}")
    assert camp.status_code == 200
    assert all(m["username"] != "vic" for m in camp.json()["members"])

    # mesa do vic sumiu; a ficha da carol sobrevive, sem mesa
    use_token(client, carol)
    assert client.get(f"/api/campaigns/{own['id']}").status_code == 404
    got = client.get(f"/api/sheets/{carol_in_own['id']}")
    assert got.status_code == 200 and got.json()["campaign_id"] is None

    # o nome fica livre e a conta nova nasce vazia
    use_token(client, None)
    again = register(client, "vic")
    assert again.status_code == 201
    assert client.get("/api/sheets").json() == []
    assert client.get("/api/campaigns").json() == []
