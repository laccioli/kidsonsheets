"""SheetData (contrato, seção 4): limites, formas e ida-e-volta."""
import copy

import pytest

from helpers import blank_data, create_sheet, new_sheet, set_path

# --- fábricas de itens de lista (válidos) --------------------------------

ITEMS = {
    "strengths": lambda i=0: {"id": f"s{i}", "name": "Força", "description": "Faz algo", "age_group": None},
    "backpack": lambda i=0: {"id": f"b{i}", "name": "Lanterna", "quantity": 1, "notes": "", "favorite": False},
    "relationships": lambda i=0: {"id": f"r{i}", "target_sheet_id": None, "name": "Ana", "description": "", "hearts": 0, "icon": "heart",
                                 "kind": None, "question": "", "answer": "", "tag": ""},
    "details.questions": lambda i=0: {"id": f"q{i}", "question": "Por quê?", "answer": "Porque sim"},
}


def with_list(path: str, items: list) -> dict:
    return set_path(blank_data(), path, items)


def with_item_field(path: str, field: str, value) -> dict:
    item = ITEMS[path]()
    item[field] = value
    return with_list(path, [item])


def ok(client, data) -> dict:
    resp = create_sheet(client, data)
    assert resp.status_code == 201, resp.text
    return resp.json()


def store_raw(tmp_path, sheet_id: str, data: dict) -> None:
    """Grava o JSON direto no banco temporário do teste, como uma versão antiga teria gravado."""
    import json
    import sqlite3

    con = sqlite3.connect(tmp_path / "t.sqlite3")
    changed = con.execute("update sheets set data = ? where id = ?", (json.dumps(data), sheet_id)).rowcount
    con.commit()
    con.close()
    assert changed == 1, "a ficha não foi encontrada no banco do teste"


def rejected(client, data):
    resp = create_sheet(client, data)
    assert resp.status_code == 422, resp.text
    assert client.get("/api/sheets").json() == []


# --- limites de texto ----------------------------------------------------

TEXT_LIMITS = [
    ("identity.name", 80), ("identity.archetype", 60), ("identity.pronouns", 40),
    ("bike.color", 40), ("bike.upgrade", 300), ("bike.damage_notes", 300),
    ("bike.color_effect", 300), ("bike.upgrade_effect", 300), ("bike.description", 1000),
    ("details.fears", 1000), ("details.flaws", 1000), ("details.talents", 1000),
    ("details.description", 4000), ("details.history", 8000), ("consent.notes", 2000),
]


@pytest.mark.parametrize("path,limit", TEXT_LIMITS)
def test_texto_no_limite_passa_e_um_acima_da_422(client, path, limit):
    data = blank_data()
    set_path(data, path, "x" * limit)
    assert ok(client, data)["data"] == data
    client.delete(f"/api/sheets/{client.get('/api/sheets').json()[0]['id']}")
    set_path(data, path, "x" * (limit + 1))
    rejected(client, data)


ITEM_FIELD_LIMITS = [
    ("strengths", "name", 60), ("strengths", "description", 500),
    ("backpack", "notes", 200), ("backpack", "name", 60),
    ("relationships", "name", 80), ("relationships", "description", 1000),
    ("relationships", "target_sheet_id", 40),
    ("relationships", "question", 300), ("relationships", "answer", 1000), ("relationships", "tag", 30),
    ("details.questions", "question", 200), ("details.questions", "answer", 1000),
    ("strengths", "id", 40), ("backpack", "id", 40), ("relationships", "id", 40),
    ("details.questions", "id", 40),
]


@pytest.mark.parametrize("path,field,limit", ITEM_FIELD_LIMITS)
def test_campo_de_item_no_limite_e_um_acima(client, path, field, limit):
    data = with_item_field(path, field, "y" * limit)
    saved = ok(client, data)["data"]
    if field == "target_sheet_id":
        # Contrato de campanhas, seção 4: ficha sem mesa zera todo target_sheet_id ao gravar.
        data["relationships"][0]["target_sheet_id"] = None
    assert saved == data
    client.delete(f"/api/sheets/{client.get('/api/sheets').json()[0]['id']}")
    rejected(client, with_item_field(path, field, "y" * (limit + 1)))


@pytest.mark.parametrize("path", ["strengths", "backpack", "relationships", "details.questions"])
def test_id_de_item_nao_pode_ser_vazio(client, path):
    rejected(client, with_item_field(path, "id", ""))


def test_nome_do_item_da_mochila_nao_pode_ser_vazio(client):
    rejected(client, with_item_field("backpack", "name", ""))


@pytest.mark.parametrize("quantity,valid", [(1, True), (99, True), (0, False), (100, False), (-1, False)])
def test_quantidade_da_mochila(client, quantity, valid):
    data = with_item_field("backpack", "quantity", quantity)
    if valid:
        assert ok(client, data)["data"] == data
    else:
        rejected(client, data)


# --- limites de lista ----------------------------------------------------

LIST_LIMITS = [("strengths", 12), ("backpack", 60), ("relationships", 50), ("details.questions", 12)]


@pytest.mark.parametrize("path,limit", LIST_LIMITS)
def test_lista_no_limite_passa_e_um_acima_da_422(client, path, limit):
    data = with_list(path, [ITEMS[path](i) for i in range(limit)])
    assert ok(client, data)["data"] == data
    client.delete(f"/api/sheets/{client.get('/api/sheets').json()[0]['id']}")
    rejected(client, with_list(path, [ITEMS[path](i) for i in range(limit + 1)]))


@pytest.mark.parametrize("path", ["consent.lines", "consent.veils"])
def test_linhas_e_veus_limite_de_itens_e_de_texto(client, path):
    data = with_list(path, ["a" * 200] * 20)
    assert ok(client, data)["data"] == data
    client.delete(f"/api/sheets/{client.get('/api/sheets').json()[0]['id']}")
    rejected(client, with_list(path, ["a"] * 21))
    rejected(client, with_list(path, ["a" * 201]))


# --- consentimento: opções de intimidade (contrato v1.1) -----------------

INTIMACY = ["on-screen", "off-screen", "crush", "dating", "spouse"]


def test_ficha_em_branco_nao_marca_intimidade(client):
    assert ok(client, blank_data())["data"]["consent"]["intimacy"] == []


def with_intimacy(marcadas, age_group=None, age=None) -> dict:
    data = set_path(blank_data(), "consent.intimacy", marcadas)
    set_path(data, "identity.age_group", age_group)
    set_path(data, "identity.age", age)
    return data


# Contrato v1.2: uma opção por grupo (cena / romance) e a faixa de idade limita as opções.
@pytest.mark.parametrize("marcadas, age_group, age", [
    ([], None, None),
    (["crush"], None, None),
    (["crush"], "child", 10),
    (["crush"], "teen", None),
    (["dating"], "teen", 15),
    (["dating"], None, 15),
    (["on-screen"], "teen", 16),                     # v1.3: adolescente pode cena
    (["off-screen", "dating"], "teen", None),
    (["on-screen", "crush"], "adult", 15),           # a idade conta como adolescente
    (["on-screen"], "adult", None),
    (["on-screen", "crush"], "child", 9),            # C5: criança pode cena
    (["off-screen"], None, None),                    # C5: sem faixa vale o mesmo que criança
    (["off-screen", "spouse"], "adult", 30),
    (["spouse", "on-screen"], None, 40),
    (["dating", "off-screen"], "adult", 18),
])
def test_intimidade_dentro_da_regra_volta_igual(client, marcadas, age_group, age):
    sheet = ok(client, with_intimacy(marcadas, age_group, age))
    assert sheet["data"]["consent"]["intimacy"] == marcadas


@pytest.mark.parametrize("marcadas, age_group, age", [
    (["on-screen", "off-screen"], "adult", 30),      # duas do grupo de cena
    (["crush", "dating"], "adult", 30),              # duas do grupo de romance
    (["crush", "spouse"], "adult", None),
    (INTIMACY, "adult", 30),
    (["dating"], None, None),                        # sem faixa: só crush
    (["dating", "on-screen"], None, None),
    (["dating"], "child", None),                     # criança: só crush
    (["spouse", "off-screen"], "child", 9),
    (["spouse"], "teen", None),                      # adolescente: tudo menos cônjuge
    (["spouse"], "adult", 15),                       # a idade vale mais que a faixa escolhida
    (["on-screen", "off-screen"], "teen", 16),
    (["spouse"], "adult", 12),
    (["dating"], "teen", 11),
])
def test_intimidade_fora_da_regra_da_422(client, marcadas, age_group, age):
    rejected(client, with_intimacy(marcadas, age_group, age))


def test_mudar_a_faixa_sem_ajustar_a_intimidade_da_422_no_put(client):
    sheet = ok(client, with_intimacy(["on-screen", "spouse"], "adult", 30))
    data = sheet["data"]
    data["identity"]["age_group"] = "teen"
    data["identity"]["age"] = 15
    resp = client.put(f"/api/sheets/{sheet['id']}", json={"version": sheet["version"], "data": data})
    assert resp.status_code == 422
    data["consent"]["intimacy"] = ["on-screen", "crush"]
    resp = client.put(f"/api/sheets/{sheet['id']}", json={"version": sheet["version"], "data": data})
    assert resp.status_code == 200 and resp.json()["data"]["consent"]["intimacy"] == ["on-screen", "crush"]


def test_regra_de_intimidade_funcoes():
    from app.schemas.sheet import allowed_intimacy, effective_age_group, sanitize_intimacy

    assert effective_age_group(None, None) is None
    assert effective_age_group("adult", None) == "adult"
    assert effective_age_group(None, 12) == "child"
    assert effective_age_group(None, 13) == "teen"
    assert effective_age_group(None, 17) == "teen"
    assert effective_age_group(None, 18) == "adult"
    assert effective_age_group("adult", 14) == "teen"
    assert effective_age_group("child", 40) == "child"
    assert allowed_intimacy(None, None) == ("on-screen", "off-screen", "crush")
    assert allowed_intimacy("teen", None) == ("on-screen", "off-screen", "crush", "dating")
    assert sanitize_intimacy(["crush", "dating", "on-screen", "off-screen"], "adult", None) == ["crush", "on-screen"]
    assert sanitize_intimacy(["dating", "on-screen"], "teen", None) == ["dating", "on-screen"]
    assert sanitize_intimacy(["spouse", "off-screen"], "teen", None) == ["off-screen"]
    assert sanitize_intimacy(["spouse", "dating"], "child", None) == []
    assert sanitize_intimacy(["dating", "crush"], None, None) == ["crush"]


def test_ficha_gravada_antes_da_regra_e_ajustada_na_leitura(client, tmp_path):
    """Ficha da v1.1 com duas opções do mesmo grupo continua abrindo (e a lista também)."""
    sheet = ok(client, with_intimacy(["crush"], "teen", 14))
    data = sheet["data"]
    data["consent"]["intimacy"] = ["crush", "dating", "spouse", "on-screen", "off-screen"]
    store_raw(tmp_path, sheet["id"], data)
    got = client.get(f"/api/sheets/{sheet['id']}")
    assert got.status_code == 200, got.text
    assert got.json()["data"]["consent"]["intimacy"] == ["crush", "on-screen"]
    assert client.get("/api/sheets").status_code == 200


@pytest.mark.parametrize("marcadas", [["beijo"], ["crush", "crush"], ["Crush"], "crush", [1]])
def test_opcoes_de_intimidade_invalidas_dao_422(client, marcadas):
    rejected(client, with_intimacy(marcadas, "adult", 30))


def test_ficha_antiga_sem_o_campo_de_intimidade_continua_valida(client):
    # Fichas gravadas ou exportadas antes da v1.1 não têm `consent.intimacy`.
    data = blank_data()
    del data["consent"]["intimacy"]
    assert ok(client, data)["data"]["consent"]["intimacy"] == []


# --- tokens, dado, bônus, idade ------------------------------------------

@pytest.mark.parametrize("tokens", [[True] * 4, [False] * 6, [], [True]])
def test_tokens_com_tamanho_errado_da_422(client, tokens):
    rejected(client, set_path(blank_data(), "tokens", tokens))


def test_tokens_ida_e_volta(client):
    tokens = [True, False, True, True, False]
    assert ok(client, set_path(blank_data(), "tokens", tokens))["data"]["tokens"] == tokens


def test_ficha_em_branco_comeca_com_tres_tokens_acesos():
    assert blank_data()["tokens"] == [True, True, True, False, False]


def test_ficha_criada_sem_data_comeca_com_tres_tokens(client):
    criada = client.post("/api/sheets", json={})
    assert criada.status_code == 201
    assert criada.json()["data"]["tokens"] == [True, True, True, False, False]


def test_tokens_apagados_continuam_apagados_ao_salvar(client):
    # A regra dos 3 tokens vale só para a ficha nova: quem apagou todos continua com todos apagados.
    apagados = [False] * 5
    assert ok(client, set_path(blank_data(), "tokens", apagados))["data"]["tokens"] == apagados


@pytest.mark.parametrize("die", ["d4", "d6", "d8", "d10", "d12", "d20", None])
def test_dados_validos(client, die):
    data = set_path(blank_data(), "attributes.brains.die", die)
    assert ok(client, data)["data"]["attributes"]["brains"]["die"] == die


@pytest.mark.parametrize("die", ["d2", "d100", "D6", "6", "", 6])
def test_dado_invalido_da_422(client, die):
    rejected(client, set_path(blank_data(), "attributes.grit.die", die))


@pytest.mark.parametrize("attr", ["brains", "brawn", "fight", "flight", "charm", "grit"])
@pytest.mark.parametrize("bonus,valid", [(-5, True), (0, True), (5, True), (-6, False), (6, False)])
def test_bonus_de_atributo(client, attr, bonus, valid):
    data = set_path(blank_data(), f"attributes.{attr}.bonus", bonus)
    if valid:
        assert ok(client, data)["data"]["attributes"][attr]["bonus"] == bonus
    else:
        rejected(client, data)


@pytest.mark.parametrize("age,valid", [(0, True), (13, True), (120, True), (None, True), (-1, False), (121, False)])
def test_idade(client, age, valid):
    data = set_path(blank_data(), "identity.age", age)
    if valid:
        assert ok(client, data)["data"]["identity"]["age"] == age
    else:
        rejected(client, data)


@pytest.mark.parametrize("group", ["child", "teen", "adult", None])
def test_faixa_de_idade_valida(client, group):
    data = set_path(blank_data(), "identity.age_group", group)
    assert ok(client, data)["data"]["identity"]["age_group"] == group


@pytest.mark.parametrize("group", ["kid", "Child", "", "senior"])
def test_faixa_de_idade_invalida_da_422(client, group):
    rejected(client, set_path(blank_data(), "identity.age_group", group))


def test_schema_version_so_aceita_1(client):
    rejected(client, set_path(blank_data(), "schema_version", 2))


# --- campos extras -------------------------------------------------------

EXTRA_PATHS = [
    "", "identity", "attributes", "attributes.brains", "bike", "details", "consent",
]


@pytest.mark.parametrize("path", EXTRA_PATHS)
def test_campo_extra_em_objeto_da_422(client, path):
    data = blank_data()
    node = data
    for part in filter(None, path.split(".")):
        node = node[part]
    node["campo_inventado"] = 1
    rejected(client, data)


@pytest.mark.parametrize("path", list(ITEMS))
def test_campo_extra_em_item_de_lista_da_422(client, path):
    item = ITEMS[path]()
    item["campo_inventado"] = 1
    rejected(client, with_list(path, [item]))


# --- dados repetidos são aceitos ----------------------------------------

def test_dados_repetidos_sao_aceitos_e_voltam_iguais(client):
    data = blank_data()
    set_path(data, "attributes.brains.die", "d20")
    set_path(data, "attributes.brawn.die", "d20")
    set_path(data, "attributes.fight.die", "d4")
    set_path(data, "attributes.flight.die", "d4")
    sheet = ok(client, data)
    assert sheet["data"] == data
    again = client.put(f"/api/sheets/{sheet['id']}", json={"version": 1, "data": data})
    assert again.status_code == 200 and again.json()["data"] == data
    assert client.get(f"/api/sheets/{sheet['id']}").json()["data"] == data


# --- caderno (Tiptap) ----------------------------------------------------

DOC = {
    "type": "doc",
    "content": [
        {"type": "heading", "attrs": {"level": 1}, "content": [{"type": "text", "text": "Diário"}]},
        {
            "type": "paragraph",
            "content": [
                {"type": "text", "text": "Hoje vi uma luz estranha 🚲", "marks": [{"type": "bold"}]},
            ],
        },
    ],
}


def page(content=None, pid="p1", title=""):
    return {"id": pid, "title": title, "content": content}


def with_pages(pages: list) -> dict:
    return set_path(blank_data(), "notebook", {"pages": pages})


def test_caderno_sem_paginas_por_padrao(client):
    assert ok(client, None)["data"]["notebook"] == {"pages": []}


def test_paginas_validas_voltam_identicas(client):
    pages = [page(copy.deepcopy(DOC), "p1", "Sessão 1"), page(None, "p2"), page({"type": "doc"}, "p3", "Mapa")]
    sheet = ok(client, with_pages(pages))
    assert sheet["data"]["notebook"] == {"pages": pages}
    assert client.get(f"/api/sheets/{sheet['id']}").json()["data"]["notebook"] == {"pages": pages}


def test_caderno_antigo_vira_a_primeira_pagina(client):
    """Até a v1.1 o caderno era um documento só; fichas e arquivos exportados antigos continuam valendo."""
    sheet = ok(client, set_path(blank_data(), "notebook", copy.deepcopy(DOC)))
    assert sheet["data"]["notebook"] == {"pages": [{"id": "page-1", "title": "", "content": DOC}]}
    assert ok(client, set_path(blank_data(), "notebook", None))["data"]["notebook"] == {"pages": []}


@pytest.mark.parametrize("content", [
    {}, {"content": []}, {"type": "paragraph"}, {"type": "Doc"}, {"type": None},
])
def test_pagina_sem_type_doc_da_422(client, content):
    rejected(client, with_pages([page(content)]))


@pytest.mark.parametrize("notebook", [
    {}, {"content": []}, {"type": "paragraph"}, [], "texto", {"pages": None}, {"pages": [], "extra": 1},
])
def test_caderno_com_forma_errada_da_422(client, notebook):
    if notebook == {}:
        # objeto vazio é um caderno sem páginas (o padrão)
        assert ok(client, set_path(blank_data(), "notebook", notebook))["data"]["notebook"] == {"pages": []}
        return
    rejected(client, set_path(blank_data(), "notebook", notebook))


def test_pagina_com_campo_extra_titulo_longo_ou_id_repetido_da_422(client):
    rejected(client, with_pages([{**page(), "cor": "azul"}]))
    rejected(client, with_pages([page(title="t" * 61)]))
    rejected(client, with_pages([page(pid="p1"), page(pid="p1")]))
    rejected(client, with_pages([{"title": "", "content": None}]))
    assert ok(client, with_pages([page(title="t" * 60)]))


def test_limite_de_12_paginas(client):
    assert ok(client, with_pages([page(pid=f"p{i}") for i in range(12)]))
    client.delete(f"/api/sheets/{client.get('/api/sheets').json()[0]['id']}")
    rejected(client, with_pages([page(pid=f"p{i}") for i in range(13)]))


def test_caderno_gravado_com_mais_de_12_paginas_junta_o_resto_na_ultima(client, tmp_path):
    """Ficha da v1.2 (limite 30): nada se perde, o que sobra entra no fim da página 12."""
    import json

    def doc(text):
        return {"type": "doc", "content": [{"type": "paragraph", "content": [{"type": "text", "text": text}]}]}

    sheet = ok(client, None)
    data = sheet["data"]
    data["notebook"] = {"pages": [page(doc(f"texto {i}"), f"p{i}", f"Título {i}") for i in range(15)]}
    data["notebook"]["pages"][13]["content"] = None
    store_raw(tmp_path, sheet["id"], data)
    got = client.get(f"/api/sheets/{sheet['id']}")
    assert got.status_code == 200, got.text
    pages = got.json()["data"]["notebook"]["pages"]
    assert [p["id"] for p in pages] == [f"p{i}" for i in range(12)]
    assert pages[10]["content"] == doc("texto 10")
    last = json.dumps(pages[11]["content"], ensure_ascii=False)
    assert pages[11]["title"] == "Título 11"
    for expected in ("texto 11", "Título 12", "texto 12", "Título 13", "Título 14", "texto 14"):
        assert expected in last
    assert "texto 13" not in last
    assert last.index("texto 11") < last.index("Título 12") < last.index("texto 12") < last.index("texto 14")
    saved = client.put(f"/api/sheets/{sheet['id']}", json={"version": got.json()["version"], "data": got.json()["data"]})
    assert saved.status_code == 200, saved.text


def test_coracoes_da_relacao(client):
    def with_hearts(value):
        rel = {"id": "r1", "target_sheet_id": None, "name": "Ana", "description": ""}
        if value is not ...:
            rel["hearts"] = value
        return set_path(blank_data(), "relationships", [rel])

    for value in (-1, 6, "muito", None, 2.5):
        rejected(client, with_hearts(value))
    assert ok(client, with_hearts(...))["data"]["relationships"][0]["hearts"] == 0
    for value in (0, 3, 5):
        assert ok(client, with_hearts(value))["data"]["relationships"][0]["hearts"] == value


def test_pergunta_de_relacionamento(client):
    def with_rel(**fields):
        rel = {"id": "r1", "target_sheet_id": None, "name": "Ana", "description": "", **fields}
        return set_path(blank_data(), "relationships", [rel])

    for kind in ("amigo", "", "Positive", 1):
        rejected(client, with_rel(kind=kind))
    rel = ok(client, with_rel())["data"]["relationships"][0]
    assert (rel["kind"], rel["question"], rel["answer"]) == (None, "", "")
    for kind in ("positive", "negative", "unknown", None):
        rel = ok(client, with_rel(kind=kind, question="Por quê?", answer="Porque sim."))["data"]["relationships"][0]
        assert (rel["kind"], rel["question"], rel["answer"]) == (kind, "Por quê?", "Porque sim.")


def test_icone_da_relacao(client):
    """Contrato v1.4: o medidor da relação é de corações ou de caveiras; a contagem continua em `hearts`."""
    def with_rel(**fields):
        rel = {"id": "r1", "target_sheet_id": None, "name": "Ana", "description": "", **fields}
        return set_path(blank_data(), "relationships", [rel])

    for icon in ("star", "", "Skull", None, 1):
        rejected(client, with_rel(icon=icon))
    assert ok(client, with_rel())["data"]["relationships"][0]["icon"] == "heart"
    for icon in ("heart", "skull"):
        rel = ok(client, with_rel(icon=icon, hearts=4))["data"]["relationships"][0]
        assert (rel["icon"], rel["hearts"]) == (icon, 4)


def test_faixa_do_bonus_aplicado(client):
    rejected(client, set_path(blank_data(), "identity.age_bonus_group", "idoso"))
    assert ok(client, None)["data"]["identity"]["age_bonus_group"] is None
    for value in ("child", "teen", "adult", None):
        data = set_path(blank_data(), "identity.age_bonus_group", value)
        assert ok(client, data)["data"]["identity"]["age_bonus_group"] == value


def test_pagina_acima_de_200000_bytes_da_422(client):
    grande = {"type": "doc", "content": [{"type": "text", "text": "a" * 250_000}]}
    rejected(client, with_pages([page(grande)]))


def test_pagina_grande_porem_abaixo_do_limite_passa(client):
    medio = {"type": "doc", "content": [{"type": "text", "text": "a" * 150_000}]}
    assert ok(client, with_pages([page(medio)]))["data"]["notebook"]["pages"][0]["content"] == medio


def test_limite_da_pagina_conta_bytes_utf8_e_nao_caracteres(client):
    # 120 000 caracteres de 3 bytes (360 000 bytes) ficam acima do limite mesmo sendo < 200 000 caracteres.
    texto = "€" * 120_000
    rejected(client, with_pages([page({"type": "doc", "content": [{"type": "text", "text": texto}]})]))


def test_bicicleta_campos_novos_voltam_iguais(client):
    data = blank_data()
    data["bike"].update(color="Rosa neon", color_effect="Veloz: +1 em Fuga", upgrade="Caixote de leite",
                        upgrade_effect="Leva um item grande", description="Herdada da irmã, adesivos no quadro.")
    assert ok(client, data)["data"]["bike"] == data["bike"]


def test_ficha_antiga_sem_os_campos_novos_da_bicicleta_continua_valida(client):
    data = blank_data()
    for campo in ("color_effect", "upgrade_effect", "description"):
        del data["bike"][campo]
    bike = ok(client, data)["data"]["bike"]
    assert (bike["color_effect"], bike["upgrade_effect"], bike["description"]) == ("", "", "")



# --- o servidor não mexe no conteúdo -------------------------------------

def test_texto_com_acentos_emoji_e_espacos_volta_byte_a_byte(client):
    nome = "  Zé da Conceição 🚲👾  "
    medo = "\tfantasmas\n\nescuridão  "
    data = blank_data()
    set_path(data, "identity.name", nome)
    set_path(data, "details.fears", medo)
    set_path(data, "strengths", [{"id": "s1", "name": " Ágil  ", "description": "çãõ 😀 ", "age_group": None}])
    sheet = ok(client, data)
    assert sheet["name"] == nome
    lida = client.get(f"/api/sheets/{sheet['id']}").json()
    assert lida["data"]["identity"]["name"].encode("utf-8") == nome.encode("utf-8")
    assert lida["data"]["details"]["fears"].encode("utf-8") == medo.encode("utf-8")
    assert lida["data"] == data
    # E pelo PUT.
    put = client.put(f"/api/sheets/{sheet['id']}", json={"version": 1, "data": data})
    assert put.json()["data"] == data
    assert put.json()["name"] == nome


def test_ordem_das_listas_e_preservada(client):
    itens = [ITEMS["backpack"](i) for i in (5, 2, 9, 1)]
    sheet = ok(client, with_list("backpack", itens))
    assert [i["id"] for i in sheet["data"]["backpack"]] == ["b5", "b2", "b9", "b1"]


# --- ferimentos (v1.5) ---------------------------------------------------

def injury(i=0, **over) -> dict:
    return {"id": f"f{i}", "name": "Tornozelo torcido", "stat": "flight", "penalty": 1, **over}


def test_ficha_em_branco_nao_tem_ferimentos():
    assert blank_data()["injuries"] == []


def test_ficha_gravada_antes_da_v15_le_sem_ferimentos():
    from app.schemas.sheet import SheetData

    antiga = blank_data()
    del antiga["injuries"]
    assert SheetData.model_validate(antiga).injuries == []


def test_ferimentos_ida_e_volta(client):
    itens = [injury(0, penalty=2), injury(1, name="Susto", stat=None)]
    assert ok(client, with_list("injuries", itens))["data"]["injuries"] == itens


def test_ferimento_sem_penalidade_informada_usa_um(client):
    salvo = ok(client, with_list("injuries", [{"id": "f0", "name": "Corte", "stat": "brawn"}]))
    assert salvo["data"]["injuries"] == [{"id": "f0", "name": "Corte", "stat": "brawn", "penalty": 1}]


@pytest.mark.parametrize("campo, valor", [
    ("stat", "luck"), ("penalty", 0), ("penalty", 6), ("penalty", -1), ("name", "x" * 61), ("id", ""),
])
def test_ferimento_invalido_da_422(client, campo, valor):
    rejected(client, with_list("injuries", [injury(0, **{campo: valor})]))


def test_ferimento_com_campo_desconhecido_da_422(client):
    rejected(client, with_list("injuries", [injury(0, severity="grave")]))


def test_doze_ferimentos_cabem(client):
    assert len(ok(client, with_list("injuries", [injury(i) for i in range(12)]))["data"]["injuries"]) == 12


def test_treze_ferimentos_da_422(client):
    rejected(client, with_list("injuries", [injury(i) for i in range(13)]))


def test_ferimento_nao_mexe_nos_atributos(client):
    """A penalidade é derivada na tela; o bônus gravado continua o que o jogador pôs."""
    data = set_path(with_list("injuries", [injury(0, stat="brawn", penalty=3)]), "attributes.brawn.bonus", 1)
    assert ok(client, data)["data"]["attributes"]["brawn"]["bonus"] == 1
