"""Presets."""
import re

import pytest

from helpers import register

KEBAB = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
ATTR_IDS = ["brains", "brawn", "fight", "flight", "charm", "grit"]
DICE = ["d20", "d12", "d10", "d8", "d6", "d4"]
ITEM_NAMES = [
    "Walkie-talkie", "Lanterna", "Barra de chocolate", "Chiclete", "Bola esportiva", "Cigarros",
    "Isqueiro", "Relógio",
]


@pytest.fixture
def presets(client):
    resp = client.get("/api/presets")
    assert resp.status_code == 200
    return resp.json()


def test_publico_sem_sessao(anon):
    """Sem sessão: 200, o mesmo corpo de quem está logado e cache público."""
    resp = anon.get("/api/presets")
    assert resp.status_code == 200
    assert resp.headers["cache-control"] == "public, max-age=3600"
    assert "set-cookie" not in resp.headers
    assert register(anon, "alice").status_code == 201
    logged = anon.get("/api/presets")
    assert logged.status_code == 200
    assert logged.json() == resp.json()


def test_chaves_do_objeto(presets):
    assert {"review_status", "dice", "attributes", "age_groups", "strengths", "archetypes", "items"} <= set(presets)
    assert presets["review_status"] == "draft"
    assert presets["dice"] == DICE


def test_mesma_resposta_em_chamadas_seguidas(client, presets):
    assert client.get("/api/presets").json() == presets


@pytest.mark.parametrize("lista", ["attributes", "age_groups", "strengths", "archetypes", "items"])
def test_ids_em_kebab_case_e_unicos(presets, lista):
    ids = [e["id"] for e in presets[lista]]
    assert ids, f"{lista} vazia"
    for i in ids:
        assert KEBAB.match(i), f"{lista}: id fora do kebab-case: {i!r}"
    assert len(ids) == len(set(ids)), f"{lista}: ids repetidos"


def test_atributos_sao_os_seis_na_ordem(presets):
    assert [a["id"] for a in presets["attributes"]] == ATTR_IDS
    for attr in presets["attributes"]:
        for campo in ("label", "label_en", "hint"):
            assert isinstance(attr[campo], str) and attr[campo].strip()
    rotulos = {a["id"]: a["label"] for a in presets["attributes"]}
    assert rotulos == {
        "brains": "Cérebro", "brawn": "Músculo", "fight": "Lutar",
        "flight": "Fugir", "charm": "Charme", "grit": "Coragem",
    }


def test_faixas_de_idade(presets):
    grupos = {g["id"]: g for g in presets["age_groups"]}
    assert {"child", "teen", "adult"} <= set(grupos)
    forca_ids = {s["id"] for s in presets["strengths"]}
    for g in presets["age_groups"]:
        assert set(g["bonuses"]) <= set(ATTR_IDS), g["id"]
        assert all(isinstance(v, int) for v in g["bonuses"].values())
        assert g["strength_id"] is None or g["strength_id"] in forca_ids, g["id"]
        assert isinstance(g["label"], str) and g["label"].strip()
        assert isinstance(g["min_age"], int) and isinstance(g["max_age"], int)
        assert 0 <= g["min_age"] <= g["max_age"]


def test_forcas_tem_textos(presets):
    for s in presets["strengths"]:
        for campo in ("name", "name_en", "description"):
            assert isinstance(s[campo], str) and s[campo].strip(), (s["id"], campo)


def test_arquetipos_usam_cada_dado_uma_vez(presets):
    forca_ids = {s["id"] for s in presets["strengths"]}
    assert presets["archetypes"]
    for a in presets["archetypes"]:
        assert set(a["dice"]) == set(ATTR_IDS), a["id"]
        assert sorted(a["dice"].values()) == sorted(DICE), f"{a['id']}: dados repetidos ou faltando"
        assert a["strength_ids"], a["id"]
        assert set(a["strength_ids"]) <= forca_ids, a["id"]
        assert len(a["strength_ids"]) == len(set(a["strength_ids"])), a["id"]
        assert isinstance(a["name"], str) and a["name"].strip(), a["id"]
        assert len(a["flaws"]) == 7 and all(isinstance(f, str) and f.strip() for f in a["flaws"]), a["id"]
        assert len(a["questions"]) == 2 and all(q.strip().endswith("?") for q in a["questions"]), a["id"]


def test_tropos_do_livro(presets):
    """Os 24 tropos das páginas 156 a 164, com idades e bikes sugeridas."""
    tropos = {a["id"]: a for a in presets["archetypes"]}
    assert len(tropos) == 24
    cores = {c["id"] for c in presets["bike_colors"]}
    melhorias = {u["id"] for u in presets["bike_upgrades"]}
    for a in tropos.values():
        assert set(a) == {"id", "name", "dice", "age_groups", "bikes", "strength_ids", "flaws", "questions"}
        assert a["age_groups"] and set(a["age_groups"]) <= {"child", "teen", "adult"}, a["id"]
        assert sorted(g for b in a["bikes"] for g in b["age_groups"]) == sorted(a["age_groups"]), a["id"]
        assert all(b["color_id"] in cores and b["upgrade_id"] in melhorias for b in a["bikes"]), a["id"]
        assert len(a["strength_ids"]) in (5, 6), a["id"]
    detetive = tropos["shrewd-detective"]
    assert detetive["name"] == "Detetive Astuto"
    assert detetive["dice"] == {"brains": "d20", "charm": "d12", "grit": "d10", "fight": "d8", "brawn": "d6", "flight": "d4"}
    assert detetive["age_groups"] == ["child", "teen", "adult"]
    assert detetive["bikes"] == [{"age_groups": ["child", "teen", "adult"], "color_id": "blue", "upgrade_id": "dynamo-lights"}]
    fazendeiro = tropos["dedicated-farmer"]
    assert [b["color_id"] for b in fazendeiro["bikes"]] == ["white", "gray", "rusty"]


def test_pontos_fortes_do_livro(presets):
    nomes = [s["name"] for s in presets["strengths"]]
    assert len(nomes) == 16 and nomes[0] == "Caçador de Tesouros" and nomes[-1] == "Tranquilo"
    assert all(len(s["description"]) <= 500 for s in presets["strengths"])
    por_faixa = {g["id"]: g["strength_id"] for g in presets["age_groups"]}
    assert por_faixa == {"child": "quick-healing", "teen": "rebellious", "adult": "skilled-at"}


def test_atributos_com_os_nomes_do_livro(presets):
    assert [a["label"] for a in presets["attributes"]] == ["Cérebro", "Músculo", "Lutar", "Fugir", "Charme", "Coragem"]


def test_perguntas_de_relacionamento(presets):
    perguntas = presets["relationship_questions"]
    assert len(perguntas) == 60
    for kind in ("positive", "negative"):
        do_tipo = [q for q in perguntas if q["kind"] == kind]
        assert [q["number"] for q in do_tipo] == list(range(1, 21))
        assert all(q["text"].strip().endswith("?") and len(q["text"]) <= 300 for q in do_tipo)
    assert perguntas[0]["text"] == "Por que você se sente eternamente em dívida com esse personagem?"
    assert perguntas[39]["text"] == "O que você deve a esse personagem? Por que você se recusa a pagá-lo?"


def test_secoes_em_rascunho(presets):
    assert presets["draft_sections"] == ["age_groups"]


def test_itens_prontos_na_ordem(presets):
    assert [i["name"] for i in presets["items"]] == ITEM_NAMES
    assert all(isinstance(i["id"], str) for i in presets["items"])


def test_opcoes_de_intimidade(presets):
    """Cinco opções, nesta ordem, e o texto de quando nada está marcado."""
    assert [o["id"] for o in presets["intimacy_options"]] == ["on-screen", "off-screen", "crush", "dating", "spouse"]
    assert [o["label"] for o in presets["intimacy_options"]] == [
        "Intimidade em cena", "Intimidade fora de cena", "Crush", "Namorico", "Cônjuge",
    ]
    assert presets["intimacy_empty_label"] == "Sem interações românticas"


def test_preset_cabe_numa_ficha(client, presets):
    """O que o front copia (dados, forças, perguntas) precisa ser aceito pelo servidor."""
    from helpers import blank_data

    arq = presets["archetypes"][0]
    fortes = {s["id"]: s for s in presets["strengths"]}
    data = blank_data()
    data["identity"]["archetype"] = arq["name"][:60]
    for attr, die in arq["dice"].items():
        data["attributes"][attr]["die"] = die
    data["strengths"] = [
        {"id": sid, "name": fortes[sid]["name"][:60], "description": fortes[sid]["description"][:500]}
        for sid in arq["strength_ids"]
    ]
    data["details"]["flaws"] = ", ".join(arq["flaws"])[:1000]
    cores = {c["id"]: c for c in presets["bike_colors"]}
    melhorias = {u["id"]: u for u in presets["bike_upgrades"]}
    for cor in cores.values():
        for melhoria in melhorias.values():
            assert len(f"{cor['trait']}: {cor['effect']}") <= 300 and len(f"{melhoria['trait']}: {melhoria['effect']}") <= 300
    bike = arq["bikes"][0]
    cor, melhoria = cores[bike["color_id"]], melhorias[bike["upgrade_id"]]
    data["bike"].update(color=cor["name"], color_effect=f"{cor['trait']}: {cor['effect']}",
                        upgrade=melhoria["name"], upgrade_effect=f"{melhoria['trait']}: {melhoria['effect']}")
    pergunta = presets["relationship_questions"][0]
    data["relationships"] = [{"id": "r1", "target_sheet_id": None, "name": "Ana", "description": "", "hearts": 2,
                              "kind": pergunta["kind"], "question": pergunta["text"], "answer": ""}]
    data["details"]["questions"] = [
        {"id": f"q{i}", "question": q[:200], "answer": ""} for i, q in enumerate(arq["questions"][:12])
    ]
    assert client.post("/api/sheets", json={"data": data}).status_code == 201


def test_regra_de_intimidade_nos_presets(presets):
    """O front lê a regra daqui."""
    rules = presets["intimacy_rules"]
    assert rules["groups"] == [["on-screen", "off-screen"], ["crush", "dating", "spouse"]]
    assert rules["allowed_by_age_group"] == {
        "child": ["on-screen", "off-screen", "crush"],
        "teen": ["on-screen", "off-screen", "crush", "dating"],
        "adult": ["on-screen", "off-screen", "crush", "dating", "spouse"],
    }
    assert rules["without_age_group"] == ["on-screen", "off-screen", "crush"]


def test_faixas_de_idade_batem_com_a_regra_de_intimidade(presets):
    faixas = {g["id"]: (g["min_age"], g["max_age"]) for g in presets["age_groups"]}
    assert faixas == {"child": (0, 12), "teen": (13, 17), "adult": (18, 120)}


@pytest.mark.parametrize("lista", ["bike_colors", "bike_upgrades"])
def test_opcoes_de_bicicleta(presets, lista):
    assert presets[lista], lista
    ids = [o["id"] for o in presets[lista]]
    assert len(ids) == len(set(ids))
    for o in presets[lista]:
        assert set(o) == {"id", "name", "trait", "effect"}
        assert o["name"].strip() and len(o["name"]) <= 40, o["id"]
        assert o["trait"].strip() and o["effect"].strip(), o["id"]
    assert len(presets["bike_colors"]) == 12 and len(presets["bike_upgrades"]) == 10


def test_perguntas_prontas(presets):
    perguntas = presets["questions"]
    assert len(perguntas) == 48
    tropos = {a["id"] for a in presets["archetypes"]}
    ids = [q["id"] for q in perguntas]
    assert len(ids) == len(set(ids))
    for q in perguntas:
        assert set(q) == {"id", "text", "archetype_id"} and q["archetype_id"] in tropos
        assert q["text"].strip().endswith("?") and len(q["text"]) <= 200, q["id"]



def test_perguntas_de_desconhecido(client):
    """Terceiro tipo de relacionamento, com as 20 perguntas da página H do livro (nada em rascunho)."""
    presets = client.get("/api/presets").json()
    desconhecido = [q for q in presets["relationship_questions"] if q["kind"] == "unknown"]
    assert [q["number"] for q in desconhecido] == list(range(1, 21))
    assert all(q["id"] == f"unknown-{q['number']:02d}" for q in desconhecido)
    assert desconhecido[0]["text"] == "Que coisa boa você ouviu sobre esse personagem mas não consegue acreditar?"
    assert desconhecido[19]["text"].startswith("Você sabe que esse personagem está interessado em conhecê-lo.")
    assert all(q["draft"] is False for q in presets["relationship_questions"])
    assert "relationship_questions" not in presets["draft_sections"]
