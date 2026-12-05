"""Fichas (contrato 5.3)."""
import time
import uuid

import pytest

from helpers import (
    JPEG, PNG, blank_data, code_of, create_sheet, data_with, new_sheet, register, token_of,
    use_token,
)

SUMMARY_KEYS = {
    "id", "kind", "name", "archetype", "age", "campaign_id", "campaign_name", "portrait_url", "version", "updated_at",
}
OUT_KEYS = SUMMARY_KEYS | {"owner_id", "created_at", "data"}


def test_criar_em_branco(client):
    resp = create_sheet(client)  # corpo {}
    assert resp.status_code == 201
    body = resp.json()
    assert set(body) == OUT_KEYS
    assert body["version"] == 1
    assert body["kind"] == "pc"
    assert body["name"] == "" and body["archetype"] == ""
    assert body["age"] is None and body["campaign_id"] is None
    assert body["portrait_url"] is None
    assert body["data"] == blank_data()
    assert len(body["id"]) == 36 and uuid.UUID(body["id"]).version == 4
    assert body["owner_id"] == client.get("/api/auth/me").json()["id"]
    assert body["created_at"].endswith("Z") and body["updated_at"].endswith("Z")


def test_criar_com_data_copia_nome_arquetipo_e_idade(client):
    data = data_with(**{"identity.name": "Zé", "identity.archetype": "Nerd", "identity.age": 13})
    body = new_sheet(client, data)
    assert body["name"] == "Zé"
    assert body["archetype"] == "Nerd"
    assert body["age"] == 13
    assert body["data"] == data


def test_criar_com_data_invalida_da_422(client):
    assert create_sheet(client, data_with(**{"identity.age": 500})).status_code == 422
    assert client.get("/api/sheets").json() == []


def test_ler_devolve_o_mesmo_da_criacao(client):
    criada = new_sheet(client, data_with(**{"identity.name": "Mika"}))
    resp = client.get(f"/api/sheets/{criada['id']}")
    assert resp.status_code == 200
    assert resp.json() == criada


def test_listar_formato_summary_e_so_do_dono(client, bob_token, alice_token):
    mine = new_sheet(client)
    use_token(client, bob_token)
    theirs = new_sheet(client, data_with(**{"identity.name": "Do Bob"}))
    listed = client.get("/api/sheets").json()
    assert [s["id"] for s in listed] == [theirs["id"]]
    assert set(listed[0]) == SUMMARY_KEYS
    use_token(client, alice_token)
    listed = client.get("/api/sheets").json()
    assert [s["id"] for s in listed] == [mine["id"]]


def test_listar_vazio(client):
    resp = client.get("/api/sheets")
    assert resp.status_code == 200 and resp.json() == []


def test_listar_mais_recente_primeiro(client):
    a = new_sheet(client)
    time.sleep(0.05)
    b = new_sheet(client)
    time.sleep(0.05)
    c = new_sheet(client)
    assert [s["id"] for s in client.get("/api/sheets").json()] == [c["id"], b["id"], a["id"]]
    time.sleep(0.05)
    assert client.put(f"/api/sheets/{a['id']}", json={"version": 1, "data": blank_data()}).status_code == 200
    assert [s["id"] for s in client.get("/api/sheets").json()] == [a["id"], c["id"], b["id"]]


def test_put_feliz(client):
    sheet = new_sheet(client)
    data = data_with(**{"identity.name": "Nova", "identity.archetype": "Atleta", "identity.age": 15})
    resp = client.put(f"/api/sheets/{sheet['id']}", json={"version": 1, "data": data})
    assert resp.status_code == 200
    body = resp.json()
    assert set(body) == OUT_KEYS
    assert body["version"] == 2
    assert body["data"] == data
    assert body["created_at"] == sheet["created_at"]
    assert body["updated_at"] >= sheet["updated_at"]
    # Resumo acompanha identity.
    summary = client.get("/api/sheets").json()[0]
    assert (summary["name"], summary["archetype"], summary["age"], summary["version"]) == ("Nova", "Atleta", 15, 2)
    assert client.get(f"/api/sheets/{sheet['id']}").json() == body


def test_put_em_sequencia_sobe_a_versao(client):
    sheet = new_sheet(client)
    for esperado in (2, 3, 4):
        resp = client.put(f"/api/sheets/{sheet['id']}", json={"version": esperado - 1, "data": blank_data()})
        assert resp.json()["version"] == esperado


def test_put_com_versao_velha_da_409_e_nada_muda(client):
    sheet = new_sheet(client, data_with(**{"identity.name": "Original"}))
    ok = client.put(
        f"/api/sheets/{sheet['id']}",
        json={"version": 1, "data": data_with(**{"identity.name": "Segunda"})},
    )
    assert ok.status_code == 200
    antes = client.get(f"/api/sheets/{sheet['id']}").json()

    resp = client.put(
        f"/api/sheets/{sheet['id']}",
        json={"version": 1, "data": data_with(**{"identity.name": "Velha"})},
    )
    assert resp.status_code == 409
    assert code_of(resp) == "version_conflict"
    assert resp.json()["detail"]["current_version"] == 2
    assert client.get(f"/api/sheets/{sheet['id']}").json() == antes


def test_put_com_versao_futura_tambem_da_409(client):
    sheet = new_sheet(client)
    resp = client.put(f"/api/sheets/{sheet['id']}", json={"version": 99, "data": blank_data()})
    assert resp.status_code == 409
    assert resp.json()["detail"]["current_version"] == 1


def test_put_com_data_invalida_da_422_e_nada_muda(client):
    sheet = new_sheet(client)
    resp = client.put(
        f"/api/sheets/{sheet['id']}",
        json={"version": 1, "data": data_with(**{"identity.name": "x" * 81})},
    )
    assert resp.status_code == 422
    assert client.get(f"/api/sheets/{sheet['id']}").json() == sheet


def test_put_sem_version_da_422(client):
    sheet = new_sheet(client)
    assert client.put(f"/api/sheets/{sheet['id']}", json={"data": blank_data()}).status_code == 422


def test_apagar(client):
    sheet = new_sheet(client)
    resp = client.delete(f"/api/sheets/{sheet['id']}")
    assert resp.status_code == 204 and resp.content == b""
    gone = client.get(f"/api/sheets/{sheet['id']}")
    assert gone.status_code == 404 and code_of(gone) == "sheet_not_found"
    assert client.delete(f"/api/sheets/{sheet['id']}").status_code == 404
    assert client.get("/api/sheets").json() == []


def test_ficha_inexistente_da_404(client):
    fake = str(uuid.uuid4())
    for resp in (
        client.get(f"/api/sheets/{fake}"),
        client.put(f"/api/sheets/{fake}", json={"version": 1, "data": blank_data()}),
        client.delete(f"/api/sheets/{fake}"),
    ):
        assert resp.status_code == 404
        assert code_of(resp) == "sheet_not_found"


def test_limite_de_fichas(make_client):
    c = make_client(max_sheets_per_user=2)
    register(c, "alice")
    first = new_sheet(c)
    new_sheet(c)
    resp = create_sheet(c)
    assert resp.status_code == 409
    assert code_of(resp) == "sheet_limit_reached"
    assert len(c.get("/api/sheets").json()) == 2
    # O limite é por usuário...
    alice = token_of(c)
    c.cookies.clear()
    register(c, "bob")
    assert create_sheet(c).status_code == 201
    # ...e apagar libera vaga.
    use_token(c, alice)
    assert c.delete(f"/api/sheets/{first['id']}").status_code == 204
    assert create_sheet(c).status_code == 201


# --- posse ---------------------------------------------------------------

def test_outro_usuario_recebe_404_em_leitura_save_e_delete(client, bob_token, alice_token):
    sheet = new_sheet(client, data_with(**{"identity.name": "Da Alice"}))
    sid = sheet["id"]
    use_token(client, bob_token)

    inexistente = client.get(f"/api/sheets/{uuid.uuid4()}")
    respostas = [
        client.get(f"/api/sheets/{sid}"),
        client.put(f"/api/sheets/{sid}", json={"version": 1, "data": data_with(**{"identity.name": "Roubada"})}),
        client.delete(f"/api/sheets/{sid}"),
    ]
    for resp in respostas:
        assert resp.status_code == 404
        assert code_of(resp) == "sheet_not_found"
    # Não revela que existe: mesma resposta que uma ficha inexistente.
    assert respostas[0].json() == inexistente.json()

    use_token(client, alice_token)
    assert client.get(f"/api/sheets/{sid}").json() == sheet  # nada mudou


def test_outro_usuario_recebe_404_nas_rotas_de_retrato(client, bob_token, alice_token):
    sheet = new_sheet(client)
    sid = sheet["id"]
    up = client.post(f"/api/sheets/{sid}/portrait", files={"file": ("a.png", PNG, "image/png")})
    assert up.status_code == 200
    use_token(client, bob_token)
    respostas = [
        client.post(f"/api/sheets/{sid}/portrait", files={"file": ("b.jpg", JPEG, "image/jpeg")}),
        client.get(f"/api/sheets/{sid}/portrait"),
        client.delete(f"/api/sheets/{sid}/portrait"),
    ]
    for resp in respostas:
        assert resp.status_code == 404
        assert code_of(resp) == "sheet_not_found"
    use_token(client, alice_token)
    assert client.get(f"/api/sheets/{sid}/portrait").content == PNG  # retrato intacto


def test_sem_sessao_da_401_em_todas_as_rotas(client):
    sid = new_sheet(client)["id"]
    client.cookies.clear()
    chamadas = [
        client.get("/api/sheets"),
        client.post("/api/sheets", json={}),
        client.get(f"/api/sheets/{sid}"),
        client.put(f"/api/sheets/{sid}", json={"version": 1, "data": blank_data()}),
        client.delete(f"/api/sheets/{sid}"),
        client.post(f"/api/sheets/{sid}/portrait", files={"file": ("a.png", PNG, "image/png")}),
        client.get(f"/api/sheets/{sid}/portrait"),
        client.delete(f"/api/sheets/{sid}/portrait"),
        client.get("/api/presets"),
    ]
    for resp in chamadas:
        assert resp.status_code == 401, resp.request.url
        assert code_of(resp) == "not_authenticated"


def test_rota_api_desconhecida_da_404_em_json(client):
    resp = client.get("/api/nao-existe")
    assert resp.status_code == 404
    assert resp.headers["content-type"].startswith("application/json")
    assert "detail" in resp.json()
