"""Mesas: criação, convite, entrada, saída, vínculo de ficha e limites (contrato de campanhas)."""
import re

import pytest

from helpers import (
    add_user, code_of, create_campaign, data_with, join_campaign, link_sheet, new_campaign,
    new_sheet, use_token,
)

ALPHABET = set("ABCDEFGHJKMNPQRSTUVWXYZ23456789")


@pytest.fixture
def tokens(client, alice_token):
    return {"alice": alice_token, "bob": add_user(client, "bob"), "carol": add_user(client, "carol")}


def as_(client, tokens, who):
    use_token(client, tokens[who])


def test_criar_mesa_como_mestre(client):
    body = new_campaign(client, "  Mesa do Fim  ", description="Noite")
    assert body["name"] == "Mesa do Fim"
    assert body["role"] == "gm" and body["archived"] is False and body["invite_enabled"] is True
    assert re.fullmatch(r"[A-Z2-9]{8}", body["invite_code"]) and set(body["invite_code"]) <= ALPHABET
    assert len(body["members"]) == 1 and body["members"][0]["role"] == "gm"
    assert body["members"][0]["username"] == "alice"
    assert body["my_sheet_id"] is None


@pytest.mark.parametrize("name", ["ab", "x" * 61, "   ", ""])
def test_nome_invalido_e_422(client, name):
    assert create_campaign(client, name).status_code == 422


def test_descricao_longa_demais_e_campo_desconhecido_422(client):
    assert create_campaign(client, "Mesa", description="x" * 501).status_code == 422
    assert create_campaign(client, "Mesa", surpresa=1).status_code == 422


def test_listar_mesas_por_atualizacao_e_papel(client, tokens):
    a = new_campaign(client, "Primeira")
    b = new_campaign(client, "Segunda")
    client.patch(f"/api/campaigns/{a['id']}", json={"description": "mexi"})
    listed = client.get("/api/campaigns").json()
    assert [c["id"] for c in listed] == [a["id"], b["id"]]
    assert set(listed[0]) == {"id", "name", "role", "member_count", "my_sheet_id", "archived", "updated_at"}
    as_(client, tokens, "bob")
    assert client.get("/api/campaigns").json() == []


def test_exige_sessao(anon):
    assert anon.get("/api/campaigns").status_code == 401
    assert anon.post("/api/campaigns/join", json={"code": "ABCDEFGH"}).status_code == 401


def test_entrar_com_codigo_formatado(client, tokens):
    camp = new_campaign(client)
    code = camp["invite_code"]
    as_(client, tokens, "bob")
    resp = join_campaign(client, f" {code[:4].lower()}-{code[4:].lower()} ")
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["role"] == "player" and body["id"] == camp["id"]
    assert [m["username"] for m in body["members"]] == ["alice", "bob"]
    assert body["members"][0]["role"] == "gm"
    assert client.get("/api/campaigns").json()[0]["member_count"] == 2


def test_entrar_duas_vezes_e_conflito_com_campaign_id(client, tokens):
    camp = new_campaign(client)
    resp = join_campaign(client, camp["invite_code"])  # o mestre já é membro
    assert resp.status_code == 409 and code_of(resp) == "already_member"
    assert resp.json()["detail"]["campaign_id"] == camp["id"]


def test_codigo_invalido_desligado_arquivado_tem_mesma_resposta(client, tokens):
    camp = new_campaign(client)
    code = camp["invite_code"]
    bad = []
    as_(client, tokens, "bob")
    bad.append(join_campaign(client, "ZZZZZZZZ"))
    bad.append(join_campaign(client, "curto"))
    as_(client, tokens, "alice")
    client.patch(f"/api/campaigns/{camp['id']}", json={"invite_enabled": False})
    as_(client, tokens, "bob")
    bad.append(join_campaign(client, code))
    as_(client, tokens, "alice")
    client.patch(f"/api/campaigns/{camp['id']}", json={"invite_enabled": True, "archived": True})
    as_(client, tokens, "bob")
    bad.append(join_campaign(client, code))
    assert {r.status_code for r in bad} == {404}
    assert {code_of(r) for r in bad} == {"invalid_invite"}
    assert len({r.text for r in bad}) == 1


def test_desligar_e_religar_convite(client, tokens):
    camp = new_campaign(client)
    cid, code = camp["id"], camp["invite_code"]
    assert client.patch(f"/api/campaigns/{cid}", json={"invite_enabled": False}).json()["invite_enabled"] is False
    as_(client, tokens, "bob")
    assert code_of(join_campaign(client, code)) == "invalid_invite"
    as_(client, tokens, "alice")
    client.patch(f"/api/campaigns/{cid}", json={"invite_enabled": True})
    as_(client, tokens, "bob")
    assert join_campaign(client, code).status_code == 200


def test_trocar_codigo_invalida_o_antigo(client, tokens):
    camp = new_campaign(client)
    old = camp["invite_code"]
    resp = client.post(f"/api/campaigns/{camp['id']}/invite/rotate")
    assert resp.status_code == 200 and set(resp.json()) == {"invite_code"}
    new = resp.json()["invite_code"]
    assert new != old and re.fullmatch(r"[A-Z2-9]{8}", new)
    assert client.get(f"/api/campaigns/{camp['id']}").json()["invite_code"] == new
    as_(client, tokens, "bob")
    assert code_of(join_campaign(client, old)) == "invalid_invite"
    assert join_campaign(client, new).status_code == 200


def test_trocar_convite_so_o_mestre(client, tokens):
    camp = new_campaign(client)
    as_(client, tokens, "bob")
    join_campaign(client, camp["invite_code"])
    resp = client.post(f"/api/campaigns/{camp['id']}/invite/rotate")
    assert resp.status_code == 403 and code_of(resp) == "gm_only"


def test_limite_de_membros(make_client):
    from helpers import register, token_of
    c = make_client(max_campaign_members=2)
    register(c, "alice")
    camp = new_campaign(c)
    for name, expected in (("bob", 200), ("carol", 409)):
        c.cookies.clear()
        register(c, name)
        resp = join_campaign(c, camp["invite_code"])
        assert resp.status_code == expected
    assert code_of(resp) == "campaign_full"
    assert token_of(c)


def test_limite_de_mesas_criadas(make_client):
    from helpers import register
    c = make_client(max_campaigns_per_user=2)
    register(c, "alice")
    new_campaign(c, "Um aaa")
    new_campaign(c, "Dois aa")
    resp = create_campaign(c, "Tres aa")
    assert resp.status_code == 409 and code_of(resp) == "campaign_limit_reached"


def test_limite_de_tentativas_do_join(make_client):
    from helpers import register
    c = make_client(campaign_join_max_attempts=3)
    register(c, "alice")
    camp = new_campaign(c)
    c.cookies.clear()
    register(c, "bob")
    for _ in range(3):
        assert code_of(join_campaign(c, "ZZZZZZZZ")) == "invalid_invite"
    blocked = join_campaign(c, camp["invite_code"])
    assert blocked.status_code == 429 and code_of(blocked) == "too_many_attempts"


def test_acertar_zera_a_contagem_e_limite_e_por_usuario(make_client):
    from helpers import register, token_of, use_token
    c = make_client(campaign_join_max_attempts=3)
    register(c, "alice")
    camp = new_campaign(c)
    c.cookies.clear()
    register(c, "bob")
    for _ in range(2):
        join_campaign(c, "ZZZZZZZZ")
    assert join_campaign(c, camp["invite_code"]).status_code == 200  # acerto zera
    for _ in range(2):
        assert code_of(join_campaign(c, "ZZZZZZZZ")) == "invalid_invite"
    c.cookies.clear()
    register(c, "carol")  # outro usuário, contagem própria
    assert code_of(join_campaign(c, "ZZZZZZZZ")) == "invalid_invite"
    assert token_of(c)
    use_token(c, None)


def test_nao_membro_recebe_404_em_toda_rota_com_id(client, tokens):
    camp = new_campaign(client)
    cid = camp["id"]
    sheet = new_sheet(client)
    link_sheet(client, cid, sheet["id"])
    as_(client, tokens, "carol")  # nunca entrou
    probes = [
        client.get(f"/api/campaigns/{cid}"),
        client.patch(f"/api/campaigns/{cid}", json={"name": "Invadida"}),
        client.delete(f"/api/campaigns/{cid}"),
        client.post(f"/api/campaigns/{cid}/invite/rotate"),
        client.delete(f"/api/campaigns/{cid}/members/1"),
        client.delete(f"/api/campaigns/{cid}/members/3"),
        client.put(f"/api/campaigns/{cid}/my-sheet", json={"sheet_id": None}),
        client.get(f"/api/campaigns/{cid}/sheets/{sheet['id']}"),
    ]
    assert [r.status_code for r in probes] == [404] * len(probes)
    assert {code_of(r) for r in probes} == {"campaign_not_found"}
    assert client.get("/api/campaigns/99999").status_code == 404


def test_jogador_nao_edita_nem_apaga_mesa(client, tokens):
    camp = new_campaign(client)
    cid = camp["id"]
    as_(client, tokens, "bob")
    join_campaign(client, camp["invite_code"])
    for resp in (
        client.patch(f"/api/campaigns/{cid}", json={"name": "Golpe de estado"}),
        client.delete(f"/api/campaigns/{cid}"),
    ):
        assert resp.status_code == 403 and code_of(resp) == "gm_only"
    as_(client, tokens, "alice")
    assert client.get(f"/api/campaigns/{cid}").json()["name"] == "Mesa Teste"


def test_patch_renomeia_arquiva_e_desarquiva(client):
    camp = new_campaign(client)
    cid = camp["id"]
    body = client.patch(f"/api/campaigns/{cid}", json={"name": "Nova", "description": "d"}).json()
    assert body["name"] == "Nova" and body["description"] == "d"
    assert client.patch(f"/api/campaigns/{cid}", json={"archived": True}).json()["archived"] is True
    assert client.get("/api/campaigns").json()[0]["archived"] is True
    assert client.patch(f"/api/campaigns/{cid}", json={"archived": False}).json()["archived"] is False


def test_linhas_e_veus_mestre_grava_e_jogador_le(client, tokens):
    camp = new_campaign(client)
    cid = camp["id"]
    assert camp["lines_and_veils"] == ""
    texto = "Sem violência com crianças.\nVéu: cenas de luto."
    body = client.patch(f"/api/campaigns/{cid}", json={"lines_and_veils": texto}).json()
    assert body["lines_and_veils"] == texto
    assert client.get(f"/api/campaigns/{cid}").json()["lines_and_veils"] == texto
    assert "lines_and_veils" not in client.get("/api/campaigns").json()[0]
    as_(client, tokens, "bob")
    join_campaign(client, camp["invite_code"])
    assert client.get(f"/api/campaigns/{cid}").json()["lines_and_veils"] == texto
    resp = client.patch(f"/api/campaigns/{cid}", json={"lines_and_veils": "trocado"})
    assert resp.status_code == 403 and code_of(resp) == "gm_only"
    assert client.get(f"/api/campaigns/{cid}").json()["lines_and_veils"] == texto


def test_linhas_e_veus_nao_membro_404_sem_vazar(client, tokens):
    cid = new_campaign(client)["id"]
    client.patch(f"/api/campaigns/{cid}", json={"lines_and_veils": "SEGREDO-LV"})
    as_(client, tokens, "carol")
    for resp in (
        client.get(f"/api/campaigns/{cid}"),
        client.patch(f"/api/campaigns/{cid}", json={"lines_and_veils": "x"}),
    ):
        assert resp.status_code == 404
        assert "SEGREDO-LV" not in resp.text


def test_linhas_e_veus_limite_4000(client):
    cid = new_campaign(client)["id"]
    ok = client.patch(f"/api/campaigns/{cid}", json={"lines_and_veils": "x" * 4000})
    assert ok.status_code == 200
    assert client.patch(f"/api/campaigns/{cid}", json={"lines_and_veils": "x" * 4001}).status_code == 422


@pytest.mark.parametrize("body", [{"name": "ab"}, {"name": None},{"archived": "talvez"}, {"x": 1}])
def test_patch_invalido_422(client, body):
    camp = new_campaign(client)
    assert client.patch(f"/api/campaigns/{camp['id']}", json=body).status_code == 422


def test_mesa_arquivada_continua_visivel_mas_trava_vinculo(client, tokens):
    camp = new_campaign(client)
    cid = camp["id"]
    as_(client, tokens, "bob")
    join_campaign(client, camp["invite_code"])
    sheet = new_sheet(client)
    as_(client, tokens, "alice")
    client.patch(f"/api/campaigns/{cid}", json={"archived": True})
    as_(client, tokens, "bob")
    assert client.get(f"/api/campaigns/{cid}").json()["archived"] is True
    resp = link_sheet(client, cid, sheet["id"])
    assert resp.status_code == 409 and code_of(resp) == "campaign_archived"
    assert code_of(link_sheet(client, cid, None)) == "campaign_archived"
    # Sair continua valendo.
    me = client.get("/api/auth/me").json()["id"]
    assert client.delete(f"/api/campaigns/{cid}/members/{me}").status_code == 204


def test_vincular_trocar_e_desvincular(client):
    camp = new_campaign(client)
    cid = camp["id"]
    s1, s2 = new_sheet(client), new_sheet(client)
    body = link_sheet(client, cid, s1["id"]).json()
    assert body["my_sheet_id"] == s1["id"]
    got = client.get(f"/api/sheets/{s1['id']}").json()
    assert got["campaign_id"] == cid and got["campaign_name"] == "Mesa Teste"
    assert got["version"] == s1["version"] and got["updated_at"] == s1["updated_at"]
    assert link_sheet(client, cid, s1["id"]).status_code == 200  # mesma ficha: sem mudança
    assert link_sheet(client, cid, s2["id"]).json()["my_sheet_id"] == s2["id"]  # troca
    assert client.get(f"/api/sheets/{s1['id']}").json()["campaign_id"] is None
    assert client.get(f"/api/sheets/{s1['id']}").json()["campaign_name"] is None
    assert link_sheet(client, cid, None).json()["my_sheet_id"] is None
    assert link_sheet(client, cid, None).status_code == 200  # sem ficha: 200 também
    assert client.get(f"/api/sheets/{s2['id']}").json()["campaign_id"] is None
    summaries = {s["id"]: s for s in client.get("/api/sheets").json()}
    assert summaries[s2["id"]]["campaign_name"] is None


def test_resumo_da_ficha_traz_campaign_name(client):
    camp = new_campaign(client, "Mesa Bonita")
    sheet = new_sheet(client)
    link_sheet(client, camp["id"], sheet["id"])
    listed = client.get("/api/sheets").json()
    assert listed[0]["campaign_name"] == "Mesa Bonita"


def test_ficha_de_outro_dono_ou_inexistente_404_sheet_not_found(client, tokens):
    camp = new_campaign(client)
    as_(client, tokens, "bob")
    bob_sheet = new_sheet(client)
    as_(client, tokens, "alice")
    for sid in (bob_sheet["id"], "nao-existe"):
        resp = link_sheet(client, camp["id"], sid)
        assert resp.status_code == 404 and code_of(resp) == "sheet_not_found"


def test_ficha_em_duas_mesas_e_conflito(client):
    a, b = new_campaign(client, "Mesa A"), new_campaign(client, "Mesa B")
    sheet = new_sheet(client)
    link_sheet(client, a["id"], sheet["id"])
    resp = link_sheet(client, b["id"], sheet["id"])
    assert resp.status_code == 409 and code_of(resp) == "sheet_in_other_campaign"


def test_put_nao_aceita_campaign_id_no_corpo(client):
    sheet = new_sheet(client)
    resp = client.put(
        f"/api/sheets/{sheet['id']}",
        json={"version": 1, "data": sheet["data"], "campaign_id": 1},
    )
    assert resp.status_code == 422


def test_jogador_sai_e_ficha_fica_desvinculada(client, tokens):
    camp = new_campaign(client)
    cid = camp["id"]
    as_(client, tokens, "bob")
    join_campaign(client, camp["invite_code"])
    sheet = new_sheet(client)
    link_sheet(client, cid, sheet["id"])
    me = client.get("/api/auth/me").json()["id"]
    assert client.delete(f"/api/campaigns/{cid}/members/{me}").status_code == 204
    assert client.get(f"/api/sheets/{sheet['id']}").json()["campaign_id"] is None
    assert client.get(f"/api/campaigns/{cid}").status_code == 404  # já não é membro


def test_mestre_remove_jogador(client, tokens):
    camp = new_campaign(client)
    cid = camp["id"]
    as_(client, tokens, "bob")
    join_campaign(client, camp["invite_code"])
    sheet = new_sheet(client)
    link_sheet(client, cid, sheet["id"])
    bob_id = client.get("/api/auth/me").json()["id"]
    as_(client, tokens, "alice")
    assert client.delete(f"/api/campaigns/{cid}/members/{bob_id}").status_code == 204
    assert [m["username"] for m in client.get(f"/api/campaigns/{cid}").json()["members"]] == ["alice"]
    as_(client, tokens, "bob")
    assert client.get(f"/api/sheets/{sheet['id']}").json()["campaign_id"] is None
    assert client.get(f"/api/campaigns/{cid}").status_code == 404


def test_remocao_erros(client, tokens):
    camp = new_campaign(client)
    cid = camp["id"]
    alice_id = client.get("/api/auth/me").json()["id"]
    assert code_of(client.delete(f"/api/campaigns/{cid}/members/{alice_id}")) == "gm_cannot_leave"
    assert client.delete(f"/api/campaigns/{cid}/members/{alice_id}").status_code == 409
    resp = client.delete(f"/api/campaigns/{cid}/members/424242")
    assert resp.status_code == 404 and code_of(resp) == "member_not_found"
    as_(client, tokens, "bob")
    join_campaign(client, camp["invite_code"])
    resp = client.delete(f"/api/campaigns/{cid}/members/{alice_id}")  # jogador removendo outro
    assert resp.status_code == 403 and code_of(resp) == "gm_only"


def test_apagar_mesa_desvincula_e_nao_apaga_fichas(client, tokens):
    camp = new_campaign(client)
    cid = camp["id"]
    mine = new_sheet(client)
    link_sheet(client, cid, mine["id"])
    as_(client, tokens, "bob")
    join_campaign(client, camp["invite_code"])
    theirs = new_sheet(client)
    link_sheet(client, cid, theirs["id"])
    as_(client, tokens, "alice")
    assert client.delete(f"/api/campaigns/{cid}").status_code == 204
    assert client.get(f"/api/campaigns/{cid}").status_code == 404
    assert client.get("/api/campaigns").json() == []
    got = client.get(f"/api/sheets/{mine['id']}").json()
    assert got["campaign_id"] is None and got["version"] == mine["version"]
    as_(client, tokens, "bob")
    assert client.get(f"/api/sheets/{theirs['id']}").json()["campaign_id"] is None
    assert client.get(f"/api/campaigns/{cid}").status_code == 404


def test_apagar_ficha_vinculada_e_permitido(client):
    camp = new_campaign(client)
    sheet = new_sheet(client)
    link_sheet(client, camp["id"], sheet["id"])
    assert client.delete(f"/api/sheets/{sheet['id']}").status_code == 204
    body = client.get(f"/api/campaigns/{camp['id']}").json()
    assert body["my_sheet_id"] is None and body["members"][0]["sheet"] is None
