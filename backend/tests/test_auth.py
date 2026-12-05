"""Autenticação (contrato 5.2)."""
import pytest

from helpers import PASSWORD, code_of, login, register, token_of, use_token


# --- cadastro -------------------------------------------------------------

def test_cadastro_feliz_ja_entra_logado(anon):
    resp = register(anon, "Alice")
    assert resp.status_code == 201
    body = resp.json()
    assert set(body) == {"id", "username", "created_at", "is_admin", "must_change_password"}
    assert body["is_admin"] is False and body["must_change_password"] is False
    assert isinstance(body["id"], int)
    assert body["username"] == "Alice"
    assert body["created_at"].endswith("Z")

    me = anon.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json() == body


def test_cookie_de_sessao_e_httponly(anon):
    resp = register(anon)
    header = resp.headers["set-cookie"]
    lowered = header.lower()
    assert header.startswith("kob_session=")
    assert "httponly" in lowered
    assert "samesite=lax" in lowered
    assert "path=/" in lowered
    assert "max-age=2592000" in lowered  # session_days padrão = 30
    assert "secure" not in lowered.replace("httponly", "")  # cookie_secure=False


def test_cookie_secure_quando_configurado(make_client):
    c = make_client(cookie_secure=True)
    resp = register(c)
    assert "secure" in resp.headers["set-cookie"].lower().replace("httponly", "")


def test_cookie_respeita_session_days(make_client):
    c = make_client(session_days=2)
    resp = register(c)
    assert f"max-age={2 * 86400}" in resp.headers["set-cookie"].lower()


def test_nome_repetido_com_outra_caixa_da_409(client):
    resp = register(client, "ALICE")
    assert resp.status_code == 409
    assert code_of(resp) == "username_taken"
    resp = register(client, "alice")
    assert resp.status_code == 409


@pytest.mark.parametrize("username", [
    "ab", "a" * 33, "", "com espaco", "arroba@x", "acentuação", "barra/x", "emoji😀x",
])
def test_nome_invalido_da_422(anon, username):
    resp = register(anon, username)
    assert resp.status_code == 422


@pytest.mark.parametrize("username", ["abc", "a" * 32, "A.b-c_9"])
def test_nome_valido_nos_limites(anon, username):
    resp = register(anon, username)
    assert resp.status_code == 201
    assert resp.json()["username"] == username


@pytest.mark.parametrize("password", ["", "1234567", "a" * 129])
def test_senha_fora_de_8_a_128_da_422(anon, password):
    assert register(anon, "alice", password).status_code == 422


@pytest.mark.parametrize("password", ["12345678", "x" * 128, "sem regra nenhuma"])
def test_senha_valida_nos_limites(anon, password):
    assert register(anon, "alice", password).status_code == 201


@pytest.mark.parametrize("body", [{}, {"username": "alice"}, {"password": PASSWORD}])
def test_cadastro_sem_campos_da_422(anon, body):
    assert anon.post("/api/auth/register", json=body).status_code == 422


def test_cadastro_desligado_da_403(make_client):
    c = make_client(registration_enabled=False)
    resp = register(c)
    assert resp.status_code == 403
    assert code_of(resp) == "registration_disabled"
    assert c.get("/api/auth/me").status_code == 401


# --- login ----------------------------------------------------------------

def test_login_nao_diferencia_maiusculas(anon):
    register(anon, "Alice")
    anon.cookies.clear()
    resp = login(anon, "ALICE")
    assert resp.status_code == 200
    assert resp.json()["username"] == "Alice"  # como foi cadastrado
    assert anon.get("/api/auth/me").status_code == 200


def test_senha_errada_e_usuario_inexistente_tem_a_mesma_mensagem(anon):
    register(anon, "alice")
    anon.cookies.clear()
    wrong = login(anon, "alice", "senha-errada-999")
    ghost = login(anon, "fantasma", PASSWORD)
    assert wrong.status_code == ghost.status_code == 401
    assert code_of(wrong) == code_of(ghost) == "invalid_credentials"
    assert wrong.json()["detail"]["message"] == ghost.json()["detail"]["message"]
    assert "kob_session" not in wrong.headers.get("set-cookie", "")


def test_login_dado_invalido_da_422(anon):
    assert anon.post("/api/auth/login", json={}).status_code == 422


def test_limite_de_tentativas_da_429(make_client):
    c = make_client(login_max_attempts=3)
    register(c, "alice")
    c.cookies.clear()
    for _ in range(3):
        assert login(c, "alice", "errada-errada").status_code == 401
    bloqueado = login(c, "alice", "errada-errada")
    assert bloqueado.status_code == 429
    assert code_of(bloqueado) == "too_many_attempts"
    # Mesmo a senha certa fica bloqueada até a janela passar.
    assert login(c, "alice").status_code == 429
    assert c.get("/api/auth/me").status_code == 401


def test_limite_vale_por_usuario(make_client):
    c = make_client(login_max_attempts=2)
    register(c, "alice")
    register(c, "bob")
    c.cookies.clear()
    for _ in range(3):
        login(c, "alice", "errada-errada")
    assert login(c, "alice").status_code == 429
    assert login(c, "bob").status_code == 200


def test_limite_conta_variacoes_de_caixa_juntas(make_client):
    c = make_client(login_max_attempts=2)
    register(c, "alice")
    c.cookies.clear()
    login(c, "ALICE", "errada-errada")
    login(c, "Alice", "errada-errada")
    assert login(c, "alice").status_code == 429


def test_login_certo_zera_a_contagem(make_client):
    c = make_client(login_max_attempts=3)
    register(c, "alice")
    c.cookies.clear()
    for _ in range(2):
        assert login(c, "alice", "errada-errada").status_code == 401
    assert login(c, "alice").status_code == 200
    for _ in range(2):
        assert login(c, "alice", "errada-errada").status_code == 401  # não foi 429
    assert login(c, "alice").status_code == 200


# --- me / logout ----------------------------------------------------------

def test_me_sem_sessao_da_401(anon):
    resp = anon.get("/api/auth/me")
    assert resp.status_code == 401
    assert code_of(resp) == "not_authenticated"


def test_me_com_token_inventado_da_401(anon):
    use_token(anon, "token-que-nao-existe")
    assert anon.get("/api/auth/me").status_code == 401


def test_logout_apaga_a_sessao(client):
    old = token_of(client)
    resp = client.post("/api/auth/logout")
    assert resp.status_code == 204
    assert resp.content == b""
    assert "kob_session" in resp.headers.get("set-cookie", "")
    # O cookie antigo, reapresentado, deixou de valer no servidor.
    use_token(client, old)
    assert client.get("/api/auth/me").status_code == 401


def test_logout_sem_sessao_da_204(anon):
    assert anon.post("/api/auth/logout").status_code == 204


def test_logout_nao_derruba_outra_sessao_do_mesmo_usuario(client, alice_token):
    client.cookies.clear()
    login(client, "alice")
    second = token_of(client)
    assert second != alice_token
    client.post("/api/auth/logout")
    use_token(client, alice_token)
    assert client.get("/api/auth/me").status_code == 200


# --- a senha nunca aparece -----------------------------------------------

def test_senha_nunca_aparece_nas_respostas(anon):
    senha = "Segredo-Unico-77431"
    textos = []
    textos.append(register(anon, "alice", senha).text)
    textos.append(anon.get("/api/auth/me").text)
    textos.append(register(anon, "alice", senha).text)  # 409
    anon.cookies.clear()
    textos.append(login(anon, "alice", senha).text)
    textos.append(login(anon, "alice", senha + "x").text)  # 401
    textos.append(register(anon, "a b", senha).text)  # 422 por nome inválido
    for texto in textos:
        assert senha not in texto
        assert "password_hash" not in texto.lower()
    # Nenhum campo de hash em UserOut.
    assert "hash" not in textos[0].lower()


def test_422_das_rotas_de_login_nao_devolve_o_que_foi_digitado(anon):
    # O 422 padrão do FastAPI traria o valor recusado em `input`.
    curta = "Xy-9042"  # 7 caracteres: recusada pelo tamanho
    for rota in ("/api/auth/register", "/api/auth/login"):
        resposta = anon.post(rota, json={"username": "alice", "password": curta})
        assert resposta.status_code == 422
        assert curta not in resposta.text
        assert all("input" not in erro for erro in resposta.json()["detail"])

    # Campo faltando: o `input` seria o corpo inteiro, com a senha junto.
    senha = "Segredo-Unico-77431"
    resposta = anon.post("/api/auth/register", json={"password": senha})
    assert resposta.status_code == 422
    assert senha not in resposta.text
    # O formato continua o do FastAPI: lista de erros com `loc` e `msg`.
    assert resposta.json()["detail"][0]["loc"] == ["body", "username"]


def test_422_das_fichas_continua_com_o_formato_padrao(client):
    resposta = client.post("/api/sheets", json={"data": {"tokens": [True]}})
    assert resposta.status_code == 422
    erro = resposta.json()["detail"][0]
    assert {"loc", "msg", "type", "input"} <= set(erro)
