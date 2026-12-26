"""Rolagens da mesa: a ficha vinculada manda, o mestre lê."""
import re
import sqlite3

import pytest

from helpers import (
    add_user, code_of, data_with, join_campaign, link_sheet, login, new_campaign, new_sheet,
    use_token,
)

ADMIN_PW = "senha-do-admin-de-teste-1"  # só para os testes


@pytest.fixture
def mesa(client, alice_token):
    """alice = mestra; bob e carol = jogadores com ficha vinculada; dan = de fora."""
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
    m.client, m.cid, m.sheets, m.tokens, m.camp = client, cid, sheets, tokens, camp
    m.as_ = lambda who: use_token(client, tokens[who])
    m.url = f"/api/campaigns/{cid}/rolls"
    return m


def body(sheet_id, **over):
    base = {"sheet_id": sheet_id, "attr": "fight", "die": "d6", "faces": [6, 3], "bonus": 2}
    base.update(over)
    return base


def roll(mesa, who="bob", sheet="bob", **over):
    """Rola como `who` na ficha de `sheet`."""
    mesa.as_(who)
    return mesa.client.post(mesa.url, json=body(mesa.sheets[sheet]["id"], **over))


def feed(mesa, **params):
    mesa.as_("alice")
    return mesa.client.get(mesa.url, params=params)


# --- POST: quem pode ---------------------------------------------------------------------


def test_dono_rola_na_propria_ficha(mesa):
    resp = roll(mesa)
    assert resp.status_code == 201, resp.text
    item = resp.json()
    assert set(item) == {"id", "sheet_id", "character_name", "username", "attr", "die", "faces",
                         "bonus", "total", "created_at"}
    assert item["sheet_id"] == mesa.sheets["bob"]["id"]
    assert item["character_name"] == "Bob" and item["username"] == "bob"
    assert (item["attr"], item["die"], item["faces"], item["bonus"]) == ("fight", "d6", [6, 3], 2)
    assert item["total"] == 11
    assert re.match(r"^\d{4}-\d{2}-\d{2}T", item["created_at"])
    assert feed(mesa).json()["rolls"][0]["id"] == item["id"]


def test_mestre_rola_na_ficha_do_jogador(mesa):
    resp = roll(mesa, who="alice", sheet="carol", die="d8", faces=[5], bonus=-1)
    assert resp.status_code == 201, resp.text
    item = resp.json()
    assert item["sheet_id"] == mesa.sheets["carol"]["id"]
    assert item["character_name"] == "Carol"
    assert item["username"] == "alice"  # quem rolou, não o dono da ficha
    assert item["total"] == 4


def test_jogador_nao_rola_na_ficha_de_outro(mesa):
    resp = roll(mesa, who="bob", sheet="carol")
    assert resp.status_code == 404 and code_of(resp) == "sheet_not_found"
    assert feed(mesa).json() == {"rolls": []}


def test_nao_membro_da_404(mesa):
    resp = roll(mesa, who="dan", sheet="bob")
    assert resp.status_code == 404 and code_of(resp) == "campaign_not_found"


def test_mesa_inexistente_da_404(mesa):
    mesa.as_("bob")
    resp = mesa.client.post("/api/campaigns/9999/rolls", json=body(mesa.sheets["bob"]["id"]))
    assert resp.status_code == 404 and code_of(resp) == "campaign_not_found"


def test_ficha_inexistente_da_404(mesa):
    mesa.as_("bob")
    resp = mesa.client.post(mesa.url, json=body("nao-existe"))
    assert resp.status_code == 404 and code_of(resp) == "sheet_not_found"


def test_ficha_nao_vinculada_da_404(mesa):
    mesa.as_("bob")
    solta = new_sheet(mesa.client)
    resp = mesa.client.post(mesa.url, json=body(solta["id"]))
    assert resp.status_code == 404 and code_of(resp) == "sheet_not_found"


def test_ficha_de_outra_mesa_da_404(mesa):
    # bob também joga numa segunda mesa; a ficha dele vinculada lá não vale aqui
    mesa.as_("alice")
    outra = new_campaign(mesa.client, "Outra mesa")
    mesa.as_("bob")
    assert join_campaign(mesa.client, outra["invite_code"]).status_code == 200
    ficha = new_sheet(mesa.client)
    assert link_sheet(mesa.client, outra["id"], ficha["id"]).status_code == 200
    resp = mesa.client.post(mesa.url, json=body(ficha["id"]))
    assert resp.status_code == 404 and code_of(resp) == "sheet_not_found"
    # nem o mestre desta mesa alcança uma ficha vinculada a outra
    mesa.as_("alice")
    resp = mesa.client.post(mesa.url, json=body(ficha["id"]))
    assert resp.status_code == 404 and code_of(resp) == "sheet_not_found"


def test_sem_sessao_da_401(mesa, make_client):
    anon = make_client()
    resp = anon.post(mesa.url, json=body(mesa.sheets["bob"]["id"]))
    assert resp.status_code == 401 and code_of(resp) == "not_authenticated"
    assert anon.get(mesa.url).status_code == 401


def test_mesa_arquivada_da_409_antes_de_olhar_a_ficha(mesa):
    mesa.as_("alice")
    assert mesa.client.patch(f"/api/campaigns/{mesa.cid}", json={"archived": True}).status_code == 200
    resp = roll(mesa)
    assert resp.status_code == 409 and code_of(resp) == "campaign_archived"
    # a ordem da checagem: com ficha inexistente, ainda é 409
    mesa.as_("bob")
    resp = mesa.client.post(mesa.url, json=body("nao-existe"))
    assert resp.status_code == 409 and code_of(resp) == "campaign_archived"


# --- POST: corpo inválido ----------------------------------------------------------------


@pytest.mark.parametrize(
    "over",
    [
        {"faces": []},                       # vazia
        {"faces": [7]},                      # acima do dado
        {"faces": [0]},                      # abaixo de 1
        {"faces": [-2]},                     # negativa
        {"faces": [3, 2]},                   # explosão sem máximo antes
        {"faces": [6, 6, 3, 6]},             # máximo depois de uma face comum
        {"faces": [6]},                      # termina no máximo antes das 21 faces
        {"faces": [6, 6]},                   # idem, com explosão
        {"faces": [6] * 20 + [3, 3]},        # mais de 21 itens
        {"faces": [6] * 22},                 # 22 itens
        {"faces": [6] * 21 + [6]},           # 22 itens, todos no máximo
        {"faces": [True]},                   # booleano não é inteiro
        {"faces": ["3"]},                    # texto
        {"faces": [3.0]},                    # decimal
        {"faces": 3},                        # não é lista
        {"bonus": 100},
        {"bonus": -100},
        {"bonus": True},
        {"bonus": "2"},
        {"bonus": 2.0},
        {"bonus": None},
        {"attr": "luck"},
        {"die": "d7"},
        {"die": "d100"},
        {"campo_extra": 1},
    ],
    ids=lambda o: str(o)[:40],
)
def test_corpo_invalido_da_422(mesa, over):
    resp = roll(mesa, **over)
    assert resp.status_code == 422, resp.text
    assert feed(mesa).json() == {"rolls": []}


@pytest.mark.parametrize("campo", ["sheet_id", "attr", "die", "faces", "bonus"])
def test_campo_faltando_da_422(mesa, campo):
    mesa.as_("bob")
    corpo = body(mesa.sheets["bob"]["id"])
    del corpo[campo]
    assert mesa.client.post(mesa.url, json=corpo).status_code == 422


def test_faces_em_cada_dado_respeita_o_maximo_do_dado(mesa):
    for die, sides in {"d4": 4, "d6": 6, "d8": 8, "d10": 10, "d12": 12, "d20": 20}.items():
        assert roll(mesa, die=die, faces=[sides, 1], bonus=0).status_code == 201, die
        assert roll(mesa, die=die, faces=[sides + 1], bonus=0).status_code == 422, die


def test_limites_validos_de_faces_e_bonus(mesa):
    assert roll(mesa, faces=[1], bonus=-99).json()["total"] == -98
    assert roll(mesa, faces=[6, 6, 5], bonus=99).json()["total"] == 116
    # 21 itens: o último pode ser o máximo (trava de explosões da tela)
    resp = roll(mesa, faces=[6] * 21, bonus=0)
    assert resp.status_code == 201 and resp.json()["total"] == 126


def test_total_e_calculado_pelo_servidor(mesa):
    assert roll(mesa, faces=[10, 10, 4], die="d10", bonus=-3).json()["total"] == 21
    # `total` no corpo é campo desconhecido
    assert roll(mesa, total=999).status_code == 422


# --- GET ---------------------------------------------------------------------------------


def test_get_para_qualquer_membro_da_mesa(mesa):
    roll(mesa)
    for who in ("bob", "carol"):
        mesa.as_(who)
        resp = mesa.client.get(mesa.url)
        assert resp.status_code == 200 and len(resp.json()["rolls"]) == 1
    mesa.as_("dan")
    resp = mesa.client.get(mesa.url)
    assert resp.status_code == 404 and code_of(resp) == "campaign_not_found"
    assert len(feed(mesa).json()["rolls"]) == 1


def test_get_mesa_inexistente_da_404(mesa):
    mesa.as_("alice")
    resp = mesa.client.get("/api/campaigns/9999/rolls")
    assert resp.status_code == 404 and code_of(resp) == "campaign_not_found"


def test_get_vazio(mesa):
    assert feed(mesa).json() == {"rolls": []}


def test_ordem_da_mais_nova_para_a_mais_antiga(mesa):
    ids = [roll(mesa, faces=[n], bonus=0).json()["id"] for n in (1, 2, 3)]
    rolls = feed(mesa).json()["rolls"]
    assert [r["id"] for r in rolls] == ids[::-1]
    assert [r["total"] for r in rolls] == [3, 2, 1]


def test_after_devolve_so_as_mais_novas(mesa):
    ids = [roll(mesa, faces=[n], bonus=0).json()["id"] for n in (1, 2, 3, 4)]
    assert [r["id"] for r in feed(mesa, after=ids[1]).json()["rolls"]] == [ids[3], ids[2]]
    assert feed(mesa, after=ids[3]).json() == {"rolls": []}
    assert len(feed(mesa, after=0).json()["rolls"]) == 4


def test_limit_corta_e_mantem_as_mais_novas(mesa):
    ids = [roll(mesa, faces=[n], bonus=0).json()["id"] for n in (1, 2, 3, 4)]
    assert [r["id"] for r in feed(mesa, limit=2).json()["rolls"]] == [ids[3], ids[2]]
    assert len(feed(mesa, limit=1).json()["rolls"]) == 1
    # padrão de 30: com poucas rolagens, vêm todas
    assert len(feed(mesa).json()["rolls"]) == 4


def test_limit_padrao_e_30_e_maximo_50(mesa):
    for _ in range(55):
        assert roll(mesa, faces=[2], bonus=0).status_code == 201
    assert len(feed(mesa).json()["rolls"]) == 30
    assert len(feed(mesa, limit=50).json()["rolls"]) == 50


@pytest.mark.parametrize("params", [{"after": -1}, {"limit": 0}, {"limit": 51}, {"limit": -3},
                                    {"after": "x"}, {"limit": "x"}])
def test_parametros_fora_da_faixa_dao_422(mesa, params):
    assert feed(mesa, **params).status_code == 422


def test_get_mistura_rolagens_de_varias_fichas_so_desta_mesa(mesa):
    roll(mesa, who="bob", sheet="bob")
    roll(mesa, who="carol", sheet="carol")
    mesa.as_("alice")
    outra = new_campaign(mesa.client, "Outra")
    sheet = new_sheet(mesa.client)
    assert link_sheet(mesa.client, outra["id"], sheet["id"]).status_code == 200
    assert mesa.client.post(f"/api/campaigns/{outra['id']}/rolls", json=body(sheet["id"])).status_code == 201
    rolls = feed(mesa).json()["rolls"]
    assert [r["character_name"] for r in rolls] == ["Carol", "Bob"]


# --- corte em 100, nomes copiados, efeitos colaterais ------------------------------------


def test_mesa_guarda_so_as_100_mais_novas(mesa, tmp_path):
    ids = [roll(mesa, faces=[2], bonus=0).json()["id"] for _ in range(105)]
    # outra mesa não é afetada pelo corte
    mesa.as_("alice")
    outra = new_campaign(mesa.client, "Outra")
    sheet = new_sheet(mesa.client)
    link_sheet(mesa.client, outra["id"], sheet["id"])
    other_id = mesa.client.post(f"/api/campaigns/{outra['id']}/rolls", json=body(sheet["id"])).json()["id"]

    con = _db(tmp_path)
    try:
        guardadas = [r[0] for r in con.execute(
            "SELECT id FROM campaign_rolls WHERE campaign_id = ? ORDER BY id", (mesa.cid,))]
    finally:
        con.close()
    assert guardadas == ids[5:]
    assert len(guardadas) == 100
    mesa.as_("alice")
    assert len(mesa.client.get(f"/api/campaigns/{outra['id']}/rolls").json()["rolls"]) == 1
    assert other_id not in guardadas


def test_rolagem_guarda_o_nome_da_hora_e_sobrevive_a_ficha_desvinculada(mesa):
    item = roll(mesa).json()
    mesa.as_("bob")
    assert link_sheet(mesa.client, mesa.cid, None).status_code == 200
    assert mesa.client.delete(f"/api/sheets/{mesa.sheets['bob']['id']}").status_code == 204
    rolls = feed(mesa).json()["rolls"]
    assert [r["id"] for r in rolls] == [item["id"]]
    assert rolls[0]["character_name"] == "Bob"


def test_sair_da_mesa_nao_apaga_rolagens(mesa):
    roll(mesa)
    mesa.as_("bob")
    me = mesa.client.get("/api/auth/me").json()["id"]
    assert mesa.client.delete(f"/api/campaigns/{mesa.cid}/members/{me}").status_code == 204
    assert len(feed(mesa).json()["rolls"]) == 1


def test_rolar_nao_mexe_na_mesa_nem_na_ficha(mesa):
    mesa.as_("alice")
    antes_mesa = mesa.client.get(f"/api/campaigns/{mesa.cid}").json()
    mesa.as_("bob")
    antes_ficha = mesa.client.get(f"/api/sheets/{mesa.sheets['bob']['id']}").json()
    assert roll(mesa).status_code == 201
    mesa.as_("alice")
    depois_mesa = mesa.client.get(f"/api/campaigns/{mesa.cid}").json()
    assert depois_mesa["updated_at"] == antes_mesa["updated_at"]
    mesa.as_("bob")
    depois_ficha = mesa.client.get(f"/api/sheets/{mesa.sheets['bob']['id']}").json()
    assert depois_ficha["version"] == antes_ficha["version"]
    assert depois_ficha["updated_at"] == antes_ficha["updated_at"]


# --- apagar a mesa e a conta -------------------------------------------------------------


def _db(tmp_path):
    """Banco da fixture (nunca o de verdade)."""
    return sqlite3.connect(tmp_path / "t.sqlite3")


def test_apagar_a_mesa_apaga_as_rolagens(mesa, tmp_path):
    roll(mesa)
    roll(mesa, who="carol", sheet="carol")
    with _db(tmp_path) as con:
        assert con.execute("SELECT COUNT(*) FROM campaign_rolls").fetchone()[0] == 2
    mesa.as_("alice")
    assert mesa.client.delete(f"/api/campaigns/{mesa.cid}").status_code == 204
    con = _db(tmp_path)
    try:
        assert con.execute("SELECT COUNT(*) FROM campaign_rolls").fetchone()[0] == 0
    finally:
        con.close()
    assert feed(mesa).status_code == 404


def test_apagar_a_mesa_nao_toca_nas_rolagens_de_outra(mesa, tmp_path):
    roll(mesa)
    mesa.as_("alice")
    outra = new_campaign(mesa.client, "Outra")
    sheet = new_sheet(mesa.client)
    link_sheet(mesa.client, outra["id"], sheet["id"])
    assert mesa.client.post(f"/api/campaigns/{outra['id']}/rolls", json=body(sheet["id"])).status_code == 201
    assert mesa.client.delete(f"/api/campaigns/{mesa.cid}").status_code == 204
    con = _db(tmp_path)
    try:
        rows = con.execute("SELECT campaign_id FROM campaign_rolls").fetchall()
    finally:
        con.close()
    assert rows == [(outra["id"],)]


def test_excluir_a_conta_de_quem_rolou_mantem_a_rolagem_sem_usuario(make_client, tmp_path):
    anon = make_client(admin_password=ADMIN_PW)
    assert login(anon, "admin", ADMIN_PW).status_code == 200
    admin = anon.cookies.get("kob_session")
    mestre = add_user(anon, "mestre")
    vic = add_user(anon, "vic")

    use_token(anon, mestre)
    camp = new_campaign(anon, "Mesa do GM")
    use_token(anon, vic)
    assert join_campaign(anon, camp["invite_code"]).status_code == 200
    sheet = new_sheet(anon, data_with(**{"identity.name": "Personagem do Vic"}))
    assert link_sheet(anon, camp["id"], sheet["id"]).status_code == 200
    item = anon.post(f"/api/campaigns/{camp['id']}/rolls", json=body(sheet["id"])).json()

    use_token(anon, admin)
    vic_id = next(u["id"] for u in anon.get("/api/admin/users").json() if u["username"] == "vic")
    assert anon.delete(f"/api/admin/users/{vic_id}").status_code == 204

    con = _db(tmp_path)
    try:
        row = con.execute("SELECT user_id, username, character_name FROM campaign_rolls").fetchall()
    finally:
        con.close()
    assert row == [(None, "vic", "Personagem do Vic")]

    use_token(anon, mestre)
    rolls = anon.get(f"/api/campaigns/{camp['id']}/rolls").json()["rolls"]
    assert [r["id"] for r in rolls] == [item["id"]]
    assert rolls[0]["username"] == "vic" and rolls[0]["character_name"] == "Personagem do Vic"
