"""Rodada D2: etiqueta de parentesco (`Relationship.tag`)."""
import json

import pytest
import sqlalchemy as sa

from helpers import data_with, deep, new_sheet, put_sheet


def rel(**extra):
    return {"id": "r1", "name": "Ana", **extra}


def test_grava_e_le_tag(client):
    sheet = new_sheet(client, data_with(relationships=[rel(tag="Mãe")]))
    assert sheet["data"]["relationships"][0]["tag"] == "Mãe"
    again = client.get(f"/api/sheets/{sheet['id']}").json()
    assert again["data"]["relationships"][0]["tag"] == "Mãe"


def test_relacao_sem_o_campo_le_vazio(client):
    sheet = new_sheet(client, data_with(relationships=[rel()]))
    assert sheet["data"]["relationships"][0]["tag"] == ""


def test_ficha_antiga_gravada_sem_tag_continua_lendo_e_gravando(client, tmp_path):
    sheet = new_sheet(client, data_with(relationships=[rel(tag="X")]))
    db = tmp_path / "t.sqlite3"
    engine = sa.create_engine("sqlite:///" + db.as_posix())
    with engine.begin() as conn:
        raw = json.loads(conn.execute(sa.text("SELECT data FROM sheets")).scalar_one())
        del raw["relationships"][0]["tag"]
        conn.execute(sa.text("UPDATE sheets SET data = :d"), {"d": json.dumps(raw)})
    engine.dispose()
    got = client.get(f"/api/sheets/{sheet['id']}").json()
    assert got["data"]["relationships"][0]["tag"] == ""
    got["data"]["relationships"][0]["tag"] = "Tio"
    assert put_sheet(client, got, got["data"]).status_code == 200


def test_tag_acima_de_30_da_422_e_30_passa(client):
    assert new_sheet(client, data_with(relationships=[rel(tag="a" * 30)]))
    resp = client.post("/api/sheets", json={"data": data_with(relationships=[rel(tag="a" * 31)])})
    assert resp.status_code == 422


def test_espacos_aparados(client):
    sheet = new_sheet(client, data_with(relationships=[rel(tag="   Amigo  ")]))
    assert sheet["data"]["relationships"][0]["tag"] == "Amigo"
    data = deep(sheet["data"])
    data["relationships"][0]["tag"] = "  " + "b" * 30 + "  "  # cabe depois de aparar
    assert put_sheet(client, sheet, data).status_code == 200


def test_cartao_publico_nao_ganha_tag():
    from app.schemas.campaign import PublicSheetCard, QuickSheetCard

    assert "tag" not in PublicSheetCard.model_fields and "relationships" not in PublicSheetCard.model_fields
    assert "relationships" not in QuickSheetCard.model_fields
