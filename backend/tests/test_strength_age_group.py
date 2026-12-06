"""Rodada D7: ponto forte que veio da faixa de idade (`Strength.age_group`, API 1.14)."""
import json

import pytest
import sqlalchemy as sa

from helpers import data_with, new_sheet


def strength(**extra):
    return {"id": "s1", "name": "Cura Rápida", "description": "", **extra}


@pytest.mark.parametrize("group", ["child", "teen", "adult", None])
def test_grava_e_le_age_group(client, group):
    sheet = new_sheet(client, data_with(strengths=[strength(age_group=group)]))
    got = client.get(f"/api/sheets/{sheet['id']}").json()["data"]
    assert got["strengths"][0]["age_group"] == group


def test_ficha_sem_o_campo_le_none(client, tmp_path):
    sheet = new_sheet(client, data_with(strengths=[strength(age_group="teen")]))
    engine = sa.create_engine("sqlite:///" + (tmp_path / "t.sqlite3").as_posix())
    with engine.begin() as conn:
        raw = json.loads(conn.execute(sa.text("SELECT data FROM sheets")).scalar_one())
        del raw["strengths"][0]["age_group"]
        conn.execute(sa.text("UPDATE sheets SET data = :d"), {"d": json.dumps(raw)})
    engine.dispose()
    got = client.get(f"/api/sheets/{sheet['id']}").json()["data"]
    assert got["strengths"][0]["age_group"] is None


@pytest.mark.parametrize("value", ["velho", "", 3, True])
def test_age_group_invalido_da_422(client, value):
    resp = client.post("/api/sheets", json={"data": data_with(strengths=[strength(age_group=value)])})
    assert resp.status_code == 422
