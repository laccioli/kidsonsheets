"""Carrega os presets de `app/data/presets/*.json` e confere as regras de consistência."""

import json
from pathlib import Path
from typing import Any

from app.schemas.presets import Presets
from app.schemas.sheet import (
    INTIMACY_BY_AGE_GROUP,
    INTIMACY_GROUPS,
    INTIMACY_WITHOUT_AGE_GROUP,
    age_group_from_age,
)

PRESETS_DIR = Path(__file__).resolve().parents[1] / "data" / "presets"

ATTRIBUTE_IDS = ["brains", "brawn", "fight", "flight", "charm", "grit"]
DICE = {"d4", "d6", "d8", "d10", "d12", "d20"}
ITEM_NAMES = [
    "Walkie-talkie",
    "Lanterna",
    "Barra de chocolate",
    "Chiclete",
    "Bola esportiva",
    "Cigarros",
    "Isqueiro",
    "Relógio",
]
# Cada arquivo vira uma chave do objeto final; `meta.json` traz review_status e dice.
LIST_FILES = [
    "attributes",
    "age_groups",
    "strengths",
    "archetypes",
    "items",
    "intimacy_options",
    "bike_colors",
    "bike_upgrades",
    "questions",
    "relationship_questions",
]
INTIMACY_IDS = ["on-screen", "off-screen", "crush", "dating", "spouse"]


def _read_json(path: Path) -> Any:
    with path.open(encoding="utf-8") as fh:
        return json.load(fh)


def consistency_errors(presets: Presets) -> list[str]:
    """Regras da seção 6 do contrato; lista vazia quando está tudo certo."""
    errors: list[str] = []
    for name in (
        "attributes",
        "age_groups",
        "strengths",
        "archetypes",
        "items",
        "bike_colors",
        "bike_upgrades",
        "questions",
        "relationship_questions",
    ):
        ids = [entry.id for entry in getattr(presets, name)]
        if len(ids) != len(set(ids)):
            errors.append(f"{name}: id repetido")
    if [a.id for a in presets.attributes] != ATTRIBUTE_IDS:
        errors.append("attributes: precisa ter os seis atributos na ordem da seção 4")
    if sorted(g.id for g in presets.age_groups) != ["adult", "child", "teen"]:
        errors.append("age_groups: precisa ter child, teen e adult")
    strength_ids = {s.id for s in presets.strengths}
    color_ids = {c.id for c in presets.bike_colors}
    upgrade_ids = {u.id for u in presets.bike_upgrades}
    for group in presets.age_groups:
        if group.strength_id is not None and group.strength_id not in strength_ids:
            errors.append(f"age_groups.{group.id}: força {group.strength_id!r} não existe")
        if group.min_age > group.max_age:
            errors.append(f"age_groups.{group.id}: min_age maior que max_age")
    for arch in presets.archetypes:
        if set(arch.dice) != set(ATTRIBUTE_IDS):
            errors.append(f"archetypes.{arch.id}: dice precisa ter os seis atributos")
        values = list(arch.dice.values())
        if sorted(values) != sorted(DICE) or len(values) != 6:
            errors.append(f"archetypes.{arch.id}: cada dado precisa aparecer exatamente uma vez")
        for sid in arch.strength_ids:
            if sid not in strength_ids:
                errors.append(f"archetypes.{arch.id}: força {sid!r} não existe")
        covered: list[str] = []
        for bike in arch.bikes:
            if bike.color_id not in color_ids:
                errors.append(f"archetypes.{arch.id}: cor {bike.color_id!r} não existe")
            if bike.upgrade_id not in upgrade_ids:
                errors.append(f"archetypes.{arch.id}: melhoria {bike.upgrade_id!r} não existe")
            covered.extend(bike.age_groups)
        if sorted(covered) != sorted(arch.age_groups):
            errors.append(f"archetypes.{arch.id}: as bikes sugeridas não cobrem as idades do tropo uma vez cada")
    archetype_ids = {a.id for a in presets.archetypes}
    for question in presets.questions:
        if question.archetype_id is not None and question.archetype_id not in archetype_ids:
            errors.append(f"questions.{question.id}: tropo {question.archetype_id!r} não existe")
    for kind in ("positive", "negative", "unknown"):
        numbers = [q.number for q in presets.relationship_questions if q.kind == kind]
        if numbers != list(range(1, 21)):
            errors.append(f"relationship_questions: {kind} precisa ter as 20 perguntas, de 1 a 20, em ordem")
    if any(q.draft for q in presets.relationship_questions) != ("relationship_questions" in presets.draft_sections):
        errors.append("relationship_questions: pergunta em rascunho pede a seção em draft_sections (e vice-versa)")
    known_sections = set(LIST_FILES)
    for section in presets.draft_sections:
        if section not in known_sections:
            errors.append(f"draft_sections: {section!r} não é uma lista de presets")
    if (presets.review_status == "reviewed") != (not presets.draft_sections):
        errors.append("review_status e draft_sections não combinam")
    if [i.name for i in presets.items] != ITEM_NAMES:
        errors.append("items: precisa ter os oito itens na ordem do contrato")
    if [o.id for o in presets.intimacy_options] != INTIMACY_IDS:
        errors.append("intimacy_options: precisa ter as cinco opções na ordem do contrato")
    # As faixas dos presets precisam bater com a regra de intimidade do servidor.
    for group in presets.age_groups:
        if {age_group_from_age(group.min_age), age_group_from_age(group.max_age)} != {group.id}:
            errors.append(f"age_groups.{group.id}: idades fora da faixa usada na regra de intimidade")
    return errors


def load_presets(directory: Path = PRESETS_DIR) -> dict[str, Any]:
    """Lê, valida e devolve o objeto pronto para a resposta (feito uma vez na subida)."""
    raw: dict[str, Any] = dict(_read_json(directory / "meta.json"))
    # A regra vem do código (uma fonte só); o front lê daqui.
    raw["intimacy_rules"] = {
        "groups": [list(group) for group in INTIMACY_GROUPS],
        "allowed_by_age_group": {k: list(v) for k, v in INTIMACY_BY_AGE_GROUP.items()},
        "without_age_group": list(INTIMACY_WITHOUT_AGE_GROUP),
    }
    for name in LIST_FILES:
        raw[name] = _read_json(directory / f"{name}.json")
    presets = Presets.model_validate(raw)
    errors = consistency_errors(presets)
    if errors:
        raise ValueError("Presets inconsistentes: " + "; ".join(errors))
    return presets.model_dump(mode="json")
