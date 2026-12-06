"""Rodada C5: o mestre edita as fichas vinculadas à mesa dele (contrato de campanhas, seção 6.6)."""
import pytest

from helpers import (
    add_user, code_of, data_with, deep, join_campaign, link_sheet, new_campaign, new_sheet,
    put_sheet, use_token,
)

NOTE = {"type": "doc", "content": [{"type": "paragraph", "content": [
    {"type": "text", "text": "nota do mestre"}]}]}


@pytest.fixture
def mesa(client, alice_token):
    """alice = mestre; bob e carol = jogadores com ficha; dan = de fora."""
    tokens = {"alice": alice_token, "bob": add_user(client, "bob"),
              "carol": add_user(client, "carol"), "dan": add_user(client, "dan")}
    camp = new_campaign(client)
    cid = camp["id"]
    sheets = {}
    for who in ("bob", "carol"):
        use_token(client, tokens[who])
        assert join_campaign(client, camp["invite_code"]).status_code == 200
        sheets[who] = new_sheet(client, data_with(**{"identity.name": who.capitalize()}))
        assert link_sheet(client, cid, sheets[who]["id"]).status_code == 200
    use_token(client, tokens["alice"])

    class Mesa:
        pass

    m = Mesa()
    m.client, m.cid, m.sheets, m.tokens = client, cid, sheets, tokens
    m.as_ = lambda who: use_token(client, tokens[who])
    m.url = lambda who: f"/api/campaigns/{cid}/sheets/{sheets[who]['id']}"
    return m


def gm_put(mesa, who, data, version=None):
    version = mesa.sheets[who]["version"] if version is None else version
    return mesa.client.put(mesa.url(who), json={"version": version, "data": data})


def test_mestre_grava_campo_caderno_e_relacao_e_o_dono_le(mesa):
    bob = mesa.sheets["bob"]
    data = deep(bob["data"])
    data["identity"]["name"] = "Bob editado"
    data["notebook"]["pages"] = [{"id": "p1", "title": "Anotação", "content": NOTE}]
    data["relationships"] = [{"id": "r1", "target_sheet_id": mesa.sheets["carol"]["id"],
                              "name": "Carol", "description": "amiga"}]
    resp = gm_put(mesa, "bob", data)
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["version"] == bob["version"] + 1
    assert body["campaign_name"] == "Mesa Teste"
    assert body["data"]["identity"]["name"] == "Bob editado"
    mesa.as_("bob")
    own = mesa.client.get(f"/api/sheets/{bob['id']}").json()
    assert own["version"] == bob["version"] + 1
    assert own["name"] == "Bob editado"
    assert own["data"]["notebook"]["pages"][0]["title"] == "Anotação"
    assert own["data"]["relationships"][0]["target_sheet_id"] == mesa.sheets["carol"]["id"]
    mesa.as_("alice")
    lido = mesa.client.get(mesa.url("bob")).json()
    assert lido["data"]["notebook"]["pages"][0]["content"] == NOTE


def test_relacao_para_fora_da_mesa_e_zerada_tambem_pelo_mestre(mesa):
    data = deep(mesa.sheets["bob"]["data"])
    data["relationships"] = [{"id": "r1", "target_sheet_id": "outra-ficha", "name": "X"}]
    resp = gm_put(mesa, "bob", data)
    assert resp.status_code == 200
    assert resp.json()["data"]["relationships"][0]["target_sheet_id"] is None


def test_conflito_de_versao_nos_dois_sentidos(mesa):
    bob = mesa.sheets["bob"]
    # dono grava primeiro; o mestre com a versão velha leva 409
    mesa.as_("bob")
    assert put_sheet(mesa.client, bob, deep(bob["data"])).status_code == 200
    mesa.as_("alice")
    resp = gm_put(mesa, "bob", deep(bob["data"]))
    assert resp.status_code == 409 and code_of(resp) == "version_conflict"
    assert resp.json()["detail"]["current_version"] == bob["version"] + 1
    # mestre grava; o dono com a versão velha leva 409
    ok = gm_put(mesa, "bob", deep(bob["data"]), version=bob["version"] + 1)
    assert ok.status_code == 200
    mesa.as_("bob")
    resp = put_sheet(mesa.client, bob, deep(bob["data"]))
    assert resp.status_code == 409 and code_of(resp) == "version_conflict"
    assert resp.json()["detail"]["current_version"] == bob["version"] + 2


def test_jogador_gm_only_e_nao_membro_404(mesa):
    data = deep(mesa.sheets["bob"]["data"])
    mesa.as_("carol")
    resp = gm_put(mesa, "bob", data)
    assert resp.status_code == 403 and code_of(resp) == "gm_only"
    mesa.as_("bob")  # nem a própria ficha, por este caminho
    resp = gm_put(mesa, "bob", data)
    assert resp.status_code == 403 and code_of(resp) == "gm_only"
    mesa.as_("dan")
    resp = gm_put(mesa, "bob", data)
    assert resp.status_code == 404 and code_of(resp) == "campaign_not_found"


def test_ficha_de_outra_mesa_ou_sem_mesa_404(mesa):
    mesa.as_("alice")
    solta = new_sheet(mesa.client)
    outra = new_campaign(mesa.client, "Outra mesa")
    propria = new_sheet(mesa.client)
    assert link_sheet(mesa.client, outra["id"], propria["id"]).status_code == 200
    for sid in (solta["id"], propria["id"], "nao-existe"):
        resp = mesa.client.put(f"/api/campaigns/{mesa.cid}/sheets/{sid}",
                               json={"version": 1, "data": solta["data"]})
        assert resp.status_code == 404 and code_of(resp) == "sheet_not_found"
    # e a ficha de fora segue intacta
    assert mesa.client.get(f"/api/sheets/{solta['id']}").json()["version"] == solta["version"]


def test_mesa_arquivada_bloqueia_gravacao_e_libera_leitura(mesa):
    assert mesa.client.patch(f"/api/campaigns/{mesa.cid}", json={"archived": True}).status_code == 200
    resp = gm_put(mesa, "bob", deep(mesa.sheets["bob"]["data"]))
    assert resp.status_code == 409 and code_of(resp) == "campaign_archived"
    assert mesa.client.get(mesa.url("bob")).status_code == 200


def test_corpo_invalido_da_422_como_no_dono(mesa):
    data = deep(mesa.sheets["bob"]["data"])
    data["identity"]["age"] = 500
    mesa.as_("bob")
    dono = put_sheet(mesa.client, mesa.sheets["bob"], data)
    mesa.as_("alice")
    mestre = gm_put(mesa, "bob", data)
    assert dono.status_code == 422 and mestre.status_code == 422
    assert mestre.json()["detail"] == dono.json()["detail"]
    sem_versao = mesa.client.put(mesa.url("bob"), json={"data": data})
    assert sem_versao.status_code == 422


def test_mestre_nao_muda_dono_nem_vinculo(mesa):
    bob = mesa.sheets["bob"]
    resp = mesa.client.put(mesa.url("bob"), json={
        "version": bob["version"], "data": deep(bob["data"]), "campaign_id": None, "owner_id": 1})
    assert resp.status_code == 422  # corpo estrito, como o do dono
    assert gm_put(mesa, "bob", deep(bob["data"])).status_code == 200
    mesa.as_("bob")
    assert mesa.client.get(f"/api/sheets/{bob['id']}").json()["campaign_name"] == "Mesa Teste"
    mesa.as_("alice")
    assert mesa.client.get("/api/sheets").json() == []  # a ficha continua sendo do bob


def test_crianca_grava_cena_e_continua_barrada_em_romance(mesa):
    base = deep(mesa.sheets["bob"]["data"])
    base["identity"]["age_group"] = "child"
    base["identity"]["age"] = 9
    mesa.as_("bob")
    for marcadas in (["on-screen"], ["off-screen", "crush"]):
        base["consent"]["intimacy"] = marcadas
        sheet = mesa.client.get(f"/api/sheets/{mesa.sheets['bob']['id']}").json()
        resp = put_sheet(mesa.client, sheet, base)
        assert resp.status_code == 200 and resp.json()["data"]["consent"]["intimacy"] == marcadas
    sheet = mesa.client.get(f"/api/sheets/{mesa.sheets['bob']['id']}").json()
    for marcadas in (["dating"], ["spouse"], ["on-screen", "off-screen"]):
        base["consent"]["intimacy"] = marcadas
        assert put_sheet(mesa.client, sheet, base).status_code == 422


def test_ficha_sem_faixa_nem_idade_aceita_o_mesmo_que_crianca(client, alice_token):
    sheet = new_sheet(client, data_with(**{"identity.age_group": None, "identity.age": None}))
    data = deep(sheet["data"])
    data["consent"]["intimacy"] = ["on-screen", "crush"]
    assert put_sheet(client, sheet, data).status_code == 200
    data["consent"]["intimacy"] = ["dating"]
    sheet = client.get(f"/api/sheets/{sheet['id']}").json()
    assert put_sheet(client, sheet, data).status_code == 422


def test_mestre_grava_tag_de_relacao_e_o_dono_le(mesa):
    bob = mesa.sheets["bob"]
    data = deep(bob["data"])
    data["relationships"] = [{"id": "r1", "name": "Ana", "tag": "  Tia  "}]
    resp = gm_put(mesa, "bob", data)
    assert resp.status_code == 200
    assert resp.json()["data"]["relationships"][0]["tag"] == "Tia"
    mesa.as_("bob")
    assert mesa.client.get(f"/api/sheets/{bob['id']}").json()["data"]["relationships"][0]["tag"] == "Tia"


def test_mestre_grava_favorito_e_dinheiro(mesa):
    bob = mesa.sheets["bob"]
    data = deep(bob["data"])
    data["backpack"] = [{"id": "i1", "name": "Lanterna", "favorite": True}]
    data["money"] = 42.5
    assert gm_put(mesa, "bob", data).status_code == 200
    mesa.as_("bob")
    got = mesa.client.get(f"/api/sheets/{bob['id']}").json()["data"]
    assert got["money"] == 42.5 and got["backpack"][0]["favorite"] is True
