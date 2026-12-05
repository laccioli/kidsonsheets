"""Mesas: o que cada papel vê, o retrato, e a limpeza de target_sheet_id (contrato de campanhas)."""
import json

import pytest

from helpers import (
    PNG, add_user, code_of, data_with, join_campaign, link_sheet, new_campaign, new_sheet,
    put_sheet, use_token,
)

PUBLIC_KEYS = {"id", "name", "archetype", "portrait_url", "intimacy"}
QUICK_KEYS = {
    "age", "age_group", "pronouns", "attributes", "tokens", "injuries", "strengths",
    "bike_damaged", "updated_at",
}
SECRETS = [
    "SEGREDO-HISTORIA", "SEGREDO-NOTA", "SEGREDO-DESC", "SEGREDO-LINHA", "SEGREDO-VEU",
    "SEGREDO-CADERNO", "SEGREDO-MOCHILA", "SEGREDO-BIKE", "SEGREDO-RELACAO", "SEGREDO-MEDO",
]


def rich_data(name: str, **extra) -> dict:
    return data_with(**{
        "identity.name": name, "identity.archetype": "Atleta", "identity.age": 15,
        "identity.age_group": "teen", "identity.pronouns": "ela/dela",
        "consent.intimacy": ["crush"], "consent.notes": "SEGREDO-NOTA",
        "consent.lines": ["SEGREDO-LINHA"], "consent.veils": ["SEGREDO-VEU"],
        "details.history": "SEGREDO-HISTORIA", "details.fears": "SEGREDO-MEDO",
        "attributes.brawn": {"die": "d8", "bonus": 1},
        "strengths": [{"id": "s1", "name": "Forte", "description": "SEGREDO-DESC"},
                      {"id": "s2", "name": "Rápido", "description": ""}],
        "injuries": [{"id": "i1", "name": "Joelho", "stat": "flight", "penalty": 2}],
        "bike.damaged": True, "bike.description": "SEGREDO-BIKE",
        "backpack": [{"id": "b1", "name": "SEGREDO-MOCHILA", "quantity": 1, "notes": ""}],
        "relationships": [{"id": "r1", "target_sheet_id": None, "name": "Zé",
                           "description": "SEGREDO-RELACAO"}],
        "notebook.pages": [{"id": "p1", "title": "Diário", "content": {
            "type": "doc", "content": [{"type": "paragraph", "content": [
                {"type": "text", "text": "SEGREDO-CADERNO"}]}]}}],
        **extra,
    })


@pytest.fixture
def mesa(client, alice_token):
    """alice = mestre; bob e carol = jogadores com ficha vinculada; dan = de fora."""
    tokens = {"alice": alice_token, "bob": add_user(client, "bob"), "carol": add_user(client, "carol"),
              "dan": add_user(client, "dan")}
    camp = new_campaign(client)
    cid = camp["id"]
    sheets = {}
    for who in ("bob", "carol"):
        use_token(client, tokens[who])
        assert join_campaign(client, camp["invite_code"]).status_code == 200
        sheets[who] = new_sheet(client, rich_data(who.capitalize()))
        assert link_sheet(client, cid, sheets[who]["id"]).status_code == 200
    use_token(client, tokens["alice"])

    class Mesa:
        pass

    m = Mesa()
    m.client, m.tokens, m.cid, m.sheets, m.code = client, tokens, cid, sheets, camp["invite_code"]
    m.as_ = lambda who: use_token(client, tokens[who])
    return m


def member(body: dict, username: str) -> dict:
    return next(m for m in body["members"] if m["username"] == username)


def test_cartao_publico_tem_exatamente_cinco_chaves(mesa):
    mesa.as_("bob")
    body = mesa.client.get(f"/api/campaigns/{mesa.cid}").json()
    card = member(body, "carol")["sheet"]
    assert set(card) == PUBLIC_KEYS
    assert card["name"] == "Carol" and card["archetype"] == "Atleta"
    assert card["intimacy"] == ["crush"]
    assert card["id"] == mesa.sheets["carol"]["id"]


def test_jogador_nao_ve_quick_nem_segredos_nem_invite(mesa):
    mesa.as_("bob")
    resp = mesa.client.get(f"/api/campaigns/{mesa.cid}")
    body = resp.json()
    assert body["role"] == "player" and body["invite_code"] is None
    assert all(m["quick"] is None for m in body["members"])
    for secret in SECRETS:
        assert secret not in resp.text
    for banned in ("age", "pronouns", "tokens", "injuries", "bike", "backpack", "notebook", "attributes"):
        assert f'"{banned}"' not in resp.text
    assert mesa.code not in resp.text


def test_jogador_nao_ve_invite_ao_entrar_nem_na_lista(mesa):
    mesa.as_("dan")
    camp_code = mesa.code
    resp = join_campaign(mesa.client, camp_code)
    assert resp.json()["invite_code"] is None
    assert camp_code not in mesa.client.get("/api/campaigns").text


def test_mestre_ve_quick_de_cada_ficha(mesa):
    body = mesa.client.get(f"/api/campaigns/{mesa.cid}").json()
    assert body["role"] == "gm" and body["invite_code"] == mesa.code
    assert [m["role"] for m in body["members"]] == ["gm", "player", "player"]
    assert member(body, "alice")["quick"] is None and member(body, "alice")["sheet"] is None
    quick = member(body, "bob")["quick"]
    assert set(quick) == QUICK_KEYS
    assert quick["age"] == 15 and quick["age_group"] == "teen" and quick["pronouns"] == "ela/dela"
    assert quick["attributes"]["brawn"] == {"die": "d8", "bonus": 1}
    assert quick["tokens"] == [True, True, True, False, False]
    assert quick["injuries"] == [{"id": "i1", "name": "Joelho", "stat": "flight", "penalty": 2}]
    assert quick["strengths"] == ["Forte", "Rápido"]
    assert quick["bike_damaged"] is True
    assert set(member(body, "bob")["sheet"]) == PUBLIC_KEYS


def test_quick_nao_vaza_texto_livre(mesa):
    resp = mesa.client.get(f"/api/campaigns/{mesa.cid}")
    for secret in SECRETS:
        assert secret not in resp.text


def test_membro_sem_ficha_tem_sheet_e_quick_nulos(mesa):
    mesa.as_("bob")
    link_sheet(mesa.client, mesa.cid, None)
    mesa.as_("alice")
    bob = member(mesa.client.get(f"/api/campaigns/{mesa.cid}").json(), "bob")
    assert bob["sheet"] is None and bob["quick"] is None


def test_mestre_le_ficha_com_caderno(mesa):
    sid = mesa.sheets["bob"]["id"]
    resp = mesa.client.get(f"/api/campaigns/{mesa.cid}/sheets/{sid}")
    assert resp.status_code == 200
    body = resp.json()
    assert body["data"]["notebook"]["pages"][0]["id"] == "p1"
    assert "SEGREDO-CADERNO" in resp.text  # C5: o mestre vê o caderno
    assert body["data"]["details"]["history"] == "SEGREDO-HISTORIA"  # o resto vem inteiro
    assert body["data"]["consent"]["lines"] == ["SEGREDO-LINHA"]
    assert body["campaign_name"] == "Mesa Teste"
    # A ficha do dono continua com o caderno.
    mesa.as_("bob")
    own = mesa.client.get(f"/api/sheets/{sid}").json()
    assert len(own["data"]["notebook"]["pages"]) == 1


def test_leitura_do_mestre_erros(mesa):
    sid = mesa.sheets["bob"]["id"]
    mesa.as_("bob")
    resp = mesa.client.get(f"/api/campaigns/{mesa.cid}/sheets/{mesa.sheets['carol']['id']}")
    assert resp.status_code == 403 and code_of(resp) == "gm_only"
    mesa.as_("dan")
    assert code_of(mesa.client.get(f"/api/campaigns/{mesa.cid}/sheets/{sid}")) == "campaign_not_found"
    mesa.as_("alice")
    solta = new_sheet(mesa.client)  # ficha do mestre, fora da mesa
    for other in (solta["id"], "nao-existe"):
        resp = mesa.client.get(f"/api/campaigns/{mesa.cid}/sheets/{other}")
        assert resp.status_code == 404 and code_of(resp) == "sheet_not_found"


def test_ninguem_alem_do_dono_grava_na_ficha(mesa):
    sheet = mesa.sheets["bob"]
    for who in ("alice", "carol", "dan"):
        mesa.as_(who)
        assert put_sheet(mesa.client, sheet, rich_data("Hack")).status_code == 404
        assert mesa.client.delete(f"/api/sheets/{sheet['id']}").status_code == 404
        assert mesa.client.get(f"/api/sheets/{sheet['id']}").status_code == 404


def test_retrato_liberado_para_membros_e_negado_a_quem_nao_e(mesa):
    sheet = mesa.sheets["bob"]
    mesa.as_("bob")
    up = mesa.client.post(f"/api/sheets/{sheet['id']}/portrait", files={"file": ("a.png", PNG, "image/png")})
    assert up.status_code == 200, up.text
    url = up.json()["portrait_url"]
    assert mesa.client.get(url).status_code == 200
    for who in ("carol", "alice"):  # outro jogador e mestre
        mesa.as_(who)
        assert mesa.client.get(url).status_code == 200
        shown = member(mesa.client.get(f"/api/campaigns/{mesa.cid}").json(), "bob")["sheet"]
        assert shown["portrait_url"] == url
    mesa.as_("dan")
    resp = mesa.client.get(url)
    assert resp.status_code == 404 and code_of(resp) == "sheet_not_found"
    # Membro não grava nem apaga o retrato.
    mesa.as_("carol")
    assert mesa.client.post(
        f"/api/sheets/{sheet['id']}/portrait", files={"file": ("a.png", PNG, "image/png")}
    ).status_code == 404
    assert mesa.client.delete(f"/api/sheets/{sheet['id']}/portrait").status_code == 404
    # Desvinculada a ficha, o antigo colega perde o acesso.
    mesa.as_("bob")
    link_sheet(mesa.client, mesa.cid, None)
    mesa.as_("carol")
    assert mesa.client.get(url).status_code == 404


# --- target_sheet_id -----------------------------------------------------------------------


def rel(target):
    return [{"id": "r1", "target_sheet_id": target, "name": "Colega", "description": ""}]


def relation_target(client, sheet_id):
    return client.get(f"/api/sheets/{sheet_id}").json()["data"]["relationships"][0]["target_sheet_id"]


def point(mesa, who_from, who_to):
    """`who_from` passa a ter uma relação apontando para a ficha de `who_to`."""
    mesa.as_(who_from)
    cur = mesa.client.get(f"/api/sheets/{mesa.sheets[who_from]['id']}").json()
    data = cur["data"]
    data["relationships"] = rel(mesa.sheets[who_to]["id"])
    resp = put_sheet(mesa.client, cur, data)
    assert resp.status_code == 200, resp.text
    mesa.sheets[who_from] = resp.json()
    return resp.json()


def test_target_de_ficha_da_mesa_e_mantido_ao_gravar(mesa):
    out = point(mesa, "bob", "carol")
    assert out["data"]["relationships"][0]["target_sheet_id"] == mesa.sheets["carol"]["id"]


def test_target_fora_da_mesa_ou_proprio_ou_inexistente_vira_null(mesa):
    mesa.as_("dan")
    alheia = new_sheet(mesa.client)
    mesa.as_("bob")
    cur = mesa.sheets["bob"]
    for target in (alheia["id"], cur["id"], "nao-existe"):
        data = rich_data("Bob")
        data["relationships"] = rel(target)
        out = put_sheet(mesa.client, mesa.client.get(f"/api/sheets/{cur['id']}").json(), data).json()
        assert out["data"]["relationships"][0]["target_sheet_id"] is None
        assert out["data"]["relationships"][0]["name"] == "Colega"


def test_ficha_sem_mesa_zera_todos_os_targets_ao_criar_e_gravar(mesa):
    mesa.as_("dan")
    data = rich_data("Dan")
    data["relationships"] = rel(mesa.sheets["bob"]["id"])
    sheet = new_sheet(mesa.client, data)
    assert sheet["data"]["relationships"][0]["target_sheet_id"] is None
    out = put_sheet(mesa.client, sheet, data).json()
    assert out["data"]["relationships"][0]["target_sheet_id"] is None


def snapshot(client, sheet_id):
    body = client.get(f"/api/sheets/{sheet_id}").json()
    return body["version"], body["updated_at"]


def assert_cleaned(mesa, victim_who, other_who, action):
    """Bob e carol apontam um para o outro; depois da ação, ninguém aponta para a ficha da vítima."""
    point(mesa, "bob", "carol")
    point(mesa, "carol", "bob")
    victim, other = mesa.sheets[victim_who]["id"], mesa.sheets[other_who]["id"]
    mesa.as_(other_who)
    before = snapshot(mesa.client, other)
    action()
    mesa.as_(other_who)
    assert relation_target(mesa.client, other) is None
    rel0 = mesa.client.get(f"/api/sheets/{other}").json()["data"]["relationships"][0]
    assert rel0["name"] == "Colega"  # o nome da relação fica
    assert snapshot(mesa.client, other) == before  # sem mexer em version nem updated_at
    return victim, other


def test_limpeza_ao_desvincular(mesa):
    def act():
        mesa.as_("bob")
        link_sheet(mesa.client, mesa.cid, None)
    victim, _ = assert_cleaned(mesa, "bob", "carol", act)
    mesa.as_("bob")
    assert relation_target(mesa.client, victim) is None  # os da própria ficha também


def test_limpeza_ao_trocar_ficha_vinculada(mesa):
    def act():
        mesa.as_("bob")
        nova = new_sheet(mesa.client)
        assert link_sheet(mesa.client, mesa.cid, nova["id"]).status_code == 200
    assert_cleaned(mesa, "bob", "carol", act)


def test_limpeza_ao_sair(mesa):
    def act():
        mesa.as_("bob")
        me = mesa.client.get("/api/auth/me").json()["id"]
        assert mesa.client.delete(f"/api/campaigns/{mesa.cid}/members/{me}").status_code == 204
    victim, _ = assert_cleaned(mesa, "bob", "carol", act)
    mesa.as_("bob")
    assert relation_target(mesa.client, victim) is None


def test_limpeza_ao_ser_removido(mesa):
    def act():
        mesa.as_("bob")
        bob_id = mesa.client.get("/api/auth/me").json()["id"]
        mesa.as_("alice")
        assert mesa.client.delete(f"/api/campaigns/{mesa.cid}/members/{bob_id}").status_code == 204
    assert_cleaned(mesa, "bob", "carol", act)


def test_limpeza_ao_apagar_a_mesa(mesa):
    def act():
        mesa.as_("alice")
        assert mesa.client.delete(f"/api/campaigns/{mesa.cid}").status_code == 204
    assert_cleaned(mesa, "bob", "carol", act)
    mesa.as_("bob")
    assert mesa.client.get(f"/api/sheets/{mesa.sheets['bob']['id']}").status_code == 200  # ficha ficou


def test_limpeza_ao_apagar_a_ficha(mesa):
    def act():
        mesa.as_("bob")
        assert mesa.client.delete(f"/api/sheets/{mesa.sheets['bob']['id']}").status_code == 204
    assert_cleaned(mesa, "bob", "carol", act)


def test_limpeza_nao_causa_version_conflict_em_quem_edita(mesa):
    point(mesa, "bob", "carol")
    mesa.as_("bob")
    editing = mesa.client.get(f"/api/sheets/{mesa.sheets['bob']['id']}").json()
    mesa.as_("carol")
    link_sheet(mesa.client, mesa.cid, None)
    mesa.as_("bob")
    out = put_sheet(mesa.client, editing, editing["data"])
    assert out.status_code == 200, out.text
    assert out.json()["data"]["relationships"][0]["target_sheet_id"] is None  # gravar zera de novo


def test_resposta_da_mesa_so_tem_campos_do_contrato(mesa):
    body = mesa.client.get(f"/api/campaigns/{mesa.cid}").json()
    assert set(body) == {
        "id", "name", "description", "lines_and_veils", "role", "archived", "invite_enabled", "invite_code",
        "my_sheet_id", "members", "created_at", "updated_at",
    }
    assert set(body["members"][0]) == {"user_id", "username", "role", "joined_at", "sheet", "quick"}
    assert "password" not in json.dumps(body).lower()
