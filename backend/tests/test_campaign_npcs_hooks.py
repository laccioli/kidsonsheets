"""NPCs e rumores/ganchos da mesa: só o mestre lê e escreve."""
import re

import pytest

from app.services import campaigns as campaigns_service
from helpers import add_user, code_of, join_campaign, new_campaign, use_token

KINDS = {
    "npcs": {"item": "npc", "list_key": "npcs", "create": {"name": "Vera", "category": "Professores"},
             "fields": {"id", "name", "category", "note", "created_at"}, "limit": "MAX_NPCS_PER_CAMPAIGN"},
    "hooks": {"item": "hook", "list_key": "hooks", "create": {"text": "Barulho no porão da escola"},
              "fields": {"id", "text", "used", "created_at"}, "limit": "MAX_HOOKS_PER_CAMPAIGN"},
}


@pytest.fixture
def mesa(client, alice_token):
    """alice = mestra; bob = jogador; dan = de fora."""
    tokens = {"alice": alice_token, "bob": add_user(client, "bob"), "dan": add_user(client, "dan")}
    camp = new_campaign(client)
    use_token(client, tokens["bob"])
    assert join_campaign(client, camp["invite_code"]).status_code == 200
    use_token(client, tokens["alice"])

    class Mesa:
        pass

    m = Mesa()
    m.client, m.cid, m.tokens, m.camp = client, camp["id"], tokens, camp
    m.as_ = lambda who: use_token(client, tokens[who])
    m.url = lambda kind: f"/api/campaigns/{m.cid}/{kind}"
    return m


@pytest.fixture(params=["npcs", "hooks"])
def kind(request):
    return request.param


def make(mesa, kind, **over):
    mesa.as_("alice")
    resp = mesa.client.post(mesa.url(kind), json={**KINDS[kind]["create"], **over})
    assert resp.status_code == 201, resp.text
    return resp.json()


def archive(mesa):
    mesa.as_("alice")
    assert mesa.client.patch(f"/api/campaigns/{mesa.cid}", json={"archived": True}).status_code == 200


# --- quem pode ---------------------------------------------------------------------------


def test_mestre_cria_e_lista(mesa, kind):
    item = make(mesa, kind)
    assert set(item) == KINDS[kind]["fields"]
    assert re.match(r"^\d{4}-\d{2}-\d{2}T", item["created_at"])
    resp = mesa.client.get(mesa.url(kind))
    assert resp.status_code == 200
    assert resp.json() == {KINDS[kind]["list_key"]: [item]}


def test_sem_sessao_da_401(mesa, kind):
    mesa.client.cookies.clear()
    item_url = mesa.url(kind) + "/1"
    for resp in (
        mesa.client.get(mesa.url(kind)),
        mesa.client.post(mesa.url(kind), json=KINDS[kind]["create"]),
        mesa.client.patch(item_url, json={}),
        mesa.client.delete(item_url),
    ):
        assert resp.status_code == 401 and code_of(resp) == "not_authenticated"


def test_jogador_da_403(mesa, kind):
    item = make(mesa, kind)
    mesa.as_("bob")
    url = f"{mesa.url(kind)}/{item['id']}"
    for resp in (
        mesa.client.get(mesa.url(kind)),
        mesa.client.post(mesa.url(kind), json=KINDS[kind]["create"]),
        mesa.client.patch(url, json={}),
        mesa.client.delete(url),
    ):
        assert resp.status_code == 403 and code_of(resp) == "gm_only"
    mesa.as_("alice")
    assert len(mesa.client.get(mesa.url(kind)).json()[KINDS[kind]["list_key"]]) == 1


def test_nao_membro_da_404(mesa, kind):
    item = make(mesa, kind)
    mesa.as_("dan")
    url = f"{mesa.url(kind)}/{item['id']}"
    for resp in (
        mesa.client.get(mesa.url(kind)),
        mesa.client.post(mesa.url(kind), json=KINDS[kind]["create"]),
        mesa.client.patch(url, json={}),
        mesa.client.delete(url),
    ):
        assert resp.status_code == 404 and code_of(resp) == "campaign_not_found"


def test_mesa_inexistente_da_404(mesa, kind):
    mesa.as_("alice")
    base = f"/api/campaigns/9999/{kind}"
    for resp in (
        mesa.client.get(base),
        mesa.client.post(base, json=KINDS[kind]["create"]),
        mesa.client.patch(base + "/1", json={}),
        mesa.client.delete(base + "/1"),
    ):
        assert resp.status_code == 404 and code_of(resp) == "campaign_not_found"


# --- listar, criar, apagar ---------------------------------------------------------------


def test_lista_vazia_e_em_ordem_de_id(mesa, kind):
    mesa.as_("alice")
    assert mesa.client.get(mesa.url(kind)).json() == {KINDS[kind]["list_key"]: []}
    key = "name" if kind == "npcs" else "text"
    ids = [make(mesa, kind, **{key: f"item {n}"})["id"] for n in range(3)]
    got = mesa.client.get(mesa.url(kind)).json()[KINDS[kind]["list_key"]]
    assert [i["id"] for i in got] == ids == sorted(ids)
    assert [i[key] for i in got] == ["item 0", "item 1", "item 2"]


def test_apagar_devolve_204_e_some_da_lista(mesa, kind):
    a, b = make(mesa, kind), make(mesa, kind)
    resp = mesa.client.delete(f"{mesa.url(kind)}/{a['id']}")
    assert resp.status_code == 204 and resp.content == b""
    got = mesa.client.get(mesa.url(kind)).json()[KINDS[kind]["list_key"]]
    assert [i["id"] for i in got] == [b["id"]]
    again = mesa.client.delete(f"{mesa.url(kind)}/{a['id']}")
    assert again.status_code == 404 and code_of(again) == f"{KINDS[kind]['item']}_not_found"


def test_item_inexistente_da_404_com_codigo_certo(mesa, kind):
    mesa.as_("alice")
    code = f"{KINDS[kind]['item']}_not_found"
    for resp in (
        mesa.client.patch(f"{mesa.url(kind)}/9999", json={}),
        mesa.client.delete(f"{mesa.url(kind)}/9999"),
    ):
        assert resp.status_code == 404 and code_of(resp) == code


def test_item_de_outra_mesa_da_404(mesa, kind):
    item = make(mesa, kind)
    outra = new_campaign(mesa.client, "Outra mesa")
    url = f"/api/campaigns/{outra['id']}/{kind}/{item['id']}"
    code = f"{KINDS[kind]['item']}_not_found"
    for resp in (mesa.client.patch(url, json={}), mesa.client.delete(url)):
        assert resp.status_code == 404 and code_of(resp) == code
    # segue intacto na mesa de origem
    assert len(mesa.client.get(mesa.url(kind)).json()[KINDS[kind]["list_key"]]) == 1


def test_isolamento_entre_mesas(mesa, kind):
    make(mesa, kind)
    outra = new_campaign(mesa.client, "Outra mesa")
    other_url = f"/api/campaigns/{outra['id']}/{kind}"
    assert mesa.client.get(other_url).json() == {KINDS[kind]["list_key"]: []}
    assert mesa.client.post(other_url, json=KINDS[kind]["create"]).status_code == 201
    assert len(mesa.client.get(mesa.url(kind)).json()[KINDS[kind]["list_key"]]) == 1


def test_apagar_a_mesa_apaga_os_itens(mesa):
    make(mesa, "npcs")
    make(mesa, "hooks")
    assert mesa.client.delete(f"/api/campaigns/{mesa.cid}").status_code == 204
    for kind in KINDS:
        resp = mesa.client.get(mesa.url(kind))
        assert resp.status_code == 404 and code_of(resp) == "campaign_not_found"
    # uma mesa nova (id novo) começa limpa
    nova = new_campaign(mesa.client, "Nova")
    for kind in KINDS:
        assert mesa.client.get(f"/api/campaigns/{nova['id']}/{kind}").json()[KINDS[kind]["list_key"]] == []


# --- NPCs: campos e validação ------------------------------------------------------------


def test_npc_note_padrao_e_strip(mesa):
    item = make(mesa, "npcs", name="  Vera Lins  ", category="  Professores ", note="  fuma escondida  ")
    assert (item["name"], item["category"], item["note"]) == ("Vera Lins", "Professores", "fuma escondida")
    sem_nota = make(mesa, "npcs", name="Joel")
    assert sem_nota["note"] == ""


def test_npc_patch_campo_a_campo(mesa):
    item = make(mesa, "npcs", note="antiga")
    url = f"{mesa.url('npcs')}/{item['id']}"
    r = mesa.client.patch(url, json={"name": "  Nova  "})
    assert r.status_code == 200 and r.json()["name"] == "Nova"
    assert (r.json()["category"], r.json()["note"]) == (item["category"], "antiga")
    r = mesa.client.patch(url, json={"category": "Policiais"})
    assert r.json()["category"] == "Policiais" and r.json()["name"] == "Nova"
    r = mesa.client.patch(url, json={"note": ""})
    assert r.status_code == 200 and r.json()["note"] == ""
    r = mesa.client.patch(url, json={})
    assert r.status_code == 200 and r.json()["name"] == "Nova" and r.json()["category"] == "Policiais"
    assert r.json()["id"] == item["id"] and r.json()["created_at"] == item["created_at"]


@pytest.mark.parametrize(
    "payload",
    [
        {"name": "", "category": "x"},
        {"name": "   ", "category": "x"},
        {"name": "a" * 81, "category": "x"},
        {"name": "x", "category": ""},
        {"name": "x", "category": "  "},
        {"name": "x", "category": "c" * 41},
        {"name": "x", "category": "y", "note": "n" * 501},
        {"name": "x", "category": "y", "extra": 1},
        {"category": "y"},
        {"name": "x"},
        {"name": None, "category": "y"},
    ],
)
def test_npc_post_invalido_da_422(mesa, payload):
    mesa.as_("alice")
    assert mesa.client.post(mesa.url("npcs"), json=payload).status_code == 422
    assert mesa.client.get(mesa.url("npcs")).json() == {"npcs": []}


def test_npc_post_nos_limites_de_tamanho(mesa):
    item = make(mesa, "npcs", name="a" * 80, category="c" * 40, note="n" * 500)
    assert len(item["name"]) == 80 and len(item["category"]) == 40 and len(item["note"]) == 500


@pytest.mark.parametrize(
    "payload",
    [
        {"name": ""}, {"name": "  "}, {"name": "a" * 81}, {"category": ""}, {"category": "c" * 41},
        {"note": "n" * 501}, {"extra": 1}, {"name": None}, {"category": None}, {"note": None},
    ],
)
def test_npc_patch_invalido_da_422(mesa, payload):
    item = make(mesa, "npcs")
    r = mesa.client.patch(f"{mesa.url('npcs')}/{item['id']}", json=payload)
    assert r.status_code == 422
    assert mesa.client.get(mesa.url("npcs")).json()["npcs"] == [item]


# --- ganchos: campos e validação ---------------------------------------------------------


def test_gancho_comeca_nao_usado_e_alterna(mesa):
    item = make(mesa, "hooks")
    assert item["used"] is False
    url = f"{mesa.url('hooks')}/{item['id']}"
    r = mesa.client.patch(url, json={"used": True})
    assert r.status_code == 200 and r.json()["used"] is True and r.json()["text"] == item["text"]
    assert mesa.client.get(mesa.url("hooks")).json()["hooks"][0]["used"] is True
    r = mesa.client.patch(url, json={"used": False})
    assert r.json()["used"] is False


def test_gancho_patch_texto_e_corpo_vazio(mesa):
    item = make(mesa, "hooks", text="  rumor antigo  ")
    assert item["text"] == "rumor antigo"
    url = f"{mesa.url('hooks')}/{item['id']}"
    r = mesa.client.patch(url, json={"text": "  rumor novo "})
    assert r.status_code == 200 and r.json()["text"] == "rumor novo" and r.json()["used"] is False
    r = mesa.client.patch(url, json={})
    assert r.status_code == 200 and r.json()["text"] == "rumor novo"
    r = mesa.client.patch(url, json={"text": "outro", "used": True})
    assert (r.json()["text"], r.json()["used"]) == ("outro", True)


@pytest.mark.parametrize(
    "payload",
    [{"text": ""}, {"text": "   "}, {"text": "t" * 301}, {"extra": 1}, {"text": "x", "used": True},
     {}, {"used": True}, {"text": None}],
)
def test_gancho_post_invalido_da_422(mesa, payload):
    mesa.as_("alice")
    assert mesa.client.post(mesa.url("hooks"), json=payload).status_code == 422
    assert mesa.client.get(mesa.url("hooks")).json() == {"hooks": []}


def test_gancho_post_no_limite_de_tamanho(mesa):
    assert len(make(mesa, "hooks", text="t" * 300)["text"]) == 300


@pytest.mark.parametrize(
    "payload",
    [{"text": ""}, {"text": "  "}, {"text": "t" * 301}, {"extra": 1}, {"text": None}, {"used": None},
     {"used": "sim"}, {"used": [True]}],
)
def test_gancho_patch_invalido_da_422(mesa, payload):
    item = make(mesa, "hooks")
    r = mesa.client.patch(f"{mesa.url('hooks')}/{item['id']}", json=payload)
    assert r.status_code == 422
    assert mesa.client.get(mesa.url("hooks")).json()["hooks"] == [item]


# --- mesa arquivada ----------------------------------------------------------------------


def test_mesa_arquivada_le_mas_nao_escreve(mesa, kind):
    item = make(mesa, kind)
    archive(mesa)
    url = f"{mesa.url(kind)}/{item['id']}"
    got = mesa.client.get(mesa.url(kind))
    assert got.status_code == 200 and got.json()[KINDS[kind]["list_key"]] == [item]
    for resp in (
        mesa.client.post(mesa.url(kind), json=KINDS[kind]["create"]),
        mesa.client.patch(url, json={}),
        mesa.client.delete(url),
        # a recusa vem antes de procurar o item
        mesa.client.patch(f"{mesa.url(kind)}/9999", json={}),
        mesa.client.delete(f"{mesa.url(kind)}/9999"),
    ):
        assert resp.status_code == 409 and code_of(resp) == "campaign_archived"
    assert mesa.client.get(mesa.url(kind)).json()[KINDS[kind]["list_key"]] == [item]


def test_desarquivar_libera_a_escrita(mesa, kind):
    archive(mesa)
    assert mesa.client.patch(f"/api/campaigns/{mesa.cid}", json={"archived": False}).status_code == 200
    make(mesa, kind)


# --- limite por mesa ---------------------------------------------------------------------


def test_limite_por_mesa(mesa, kind, monkeypatch):
    monkeypatch.setattr(campaigns_service, KINDS[kind]["limit"], 2)
    a = make(mesa, kind)
    make(mesa, kind)
    resp = mesa.client.post(mesa.url(kind), json=KINDS[kind]["create"])
    assert resp.status_code == 409 and code_of(resp) == f"{KINDS[kind]['item']}_limit"
    assert len(mesa.client.get(mesa.url(kind)).json()[KINDS[kind]["list_key"]]) == 2
    # a outra mesa tem a própria cota
    outra = new_campaign(mesa.client, "Outra mesa")
    assert mesa.client.post(f"/api/campaigns/{outra['id']}/{kind}", json=KINDS[kind]["create"]).status_code == 201
    # apagar um abre vaga
    assert mesa.client.delete(f"{mesa.url(kind)}/{a['id']}").status_code == 204
    make(mesa, kind)


def test_limites_padrao():
    assert campaigns_service.MAX_NPCS_PER_CAMPAIGN == 300
    assert campaigns_service.MAX_HOOKS_PER_CAMPAIGN == 200
