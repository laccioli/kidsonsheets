"""Superfície pública da API: tudo em /api exige sessão, salvo uma lista fixa e curta.

Quem testa a ficha sem conta não existe para o servidor: só lê os presets. Estes testes impedem que
uma rota (sobretudo de gravação) fique aberta por descuido.
"""
import sqlite3
import typing

from fastapi.routing import APIRoute

from helpers import PNG, blank_data

# Únicas rotas que respondem sem sessão. Acrescentar aqui só com motivo.
PUBLIC_ROUTES = {
    ("GET", "/api/health"),
    ("GET", "/api/presets"),
    ("GET", "/api/auth/registration"),
    ("POST", "/api/auth/login"),
    ("POST", "/api/auth/register"),
    # Sair sem sessão só apaga o cookie (204); não grava nada.
    ("POST", "/api/auth/logout"),
}

# "Pega-tudo" que devolve 404/405 em JSON para caminho desconhecido em /api.
CATCH_ALL = "/api/{rest:path}"


def _sample_value(param) -> str:
    """Valor qualquer do tipo certo para um parâmetro de caminho."""
    annotation = getattr(param.field_info, "annotation", None)
    if typing.get_origin(annotation) is typing.Annotated:
        annotation = typing.get_args(annotation)[0]
    return "1" if annotation is int else "x"


def _route_entries(app):
    """(caminho completo, métodos, APIRoute original) de cada rota, já com os prefixos dos routers incluídos."""
    try:
        from fastapi.routing import iter_route_contexts
    except ImportError:  # versões antigas: as rotas incluídas já ficam achatadas em app.routes
        for route in app.routes:
            if isinstance(route, APIRoute):
                yield route.path, route.methods, route
        return
    for ctx in iter_route_contexts(app.routes):
        if isinstance(ctx.original_route, APIRoute):
            yield ctx.path, ctx.methods, ctx.original_route


def _api_routes(app) -> list[tuple[str, str, str]]:
    """(método, caminho declarado, caminho concreto) de cada APIRoute em /api."""
    found = []
    for path, methods, route in _route_entries(app):
        if not path.startswith("/api/") or path == CATCH_ALL:
            continue
        concrete = path
        for param in route.dependant.path_params:
            concrete = concrete.replace("{" + param.name + "}", _sample_value(param))
        assert "{" not in concrete, f"parâmetro sem valor em {path}"
        for method in sorted(methods):
            found.append((method, path, concrete))
    return found


def test_toda_rota_de_api_exige_sessao_salvo_a_lista(anon):
    routes = _api_routes(anon.app)
    # Sanidade: o percurso achou as rotas de verdade (fichas, mesas, relatos, administração).
    declared = {(m, p) for m, p, _ in routes}
    assert ("PUT", "/api/sheets/{sheet_id}") in declared
    assert ("POST", "/api/sheets/{sheet_id}/portrait") in declared
    assert ("POST", "/api/campaigns") in declared
    assert ("POST", "/api/bug-reports") in declared
    assert ("DELETE", "/api/admin/users/{user_id}") in declared
    assert len(routes) >= 30
    # Tudo o que a documentação da API publica também foi percorrido.
    schema = anon.app.openapi()
    documented = {
        (method.upper(), path) for path, ops in schema["paths"].items() for method in ops if path.startswith("/api/")
    }
    assert documented <= declared, documented - declared

    anon.cookies.clear()
    open_routes = set()
    for method, path, concrete in routes:
        resp = anon.request(method, concrete)
        if (method, path) in PUBLIC_ROUTES:
            open_routes.add((method, path))
            continue
        assert resp.status_code == 401, f"{method} {path} respondeu {resp.status_code} sem sessão"
        assert "set-cookie" not in resp.headers, f"{method} {path} criou cookie sem sessão"

    # A lista não pode ter rota que deixou de existir (ela é a fotografia exata do que é público).
    assert open_routes == PUBLIC_ROUTES


def test_rotas_publicas_respondem_sem_sessao(anon):
    """As rotas da lista são de fato públicas (nenhuma devolve 401 sem sessão)."""
    anon.cookies.clear()
    for method, path in sorted(PUBLIC_ROUTES):
        resp = anon.request(method, path)
        assert resp.status_code != 401, f"{method} {path}"


def _count(db_path, table: str) -> int:
    con = sqlite3.connect(db_path)
    try:
        return con.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
    finally:
        con.close()


def test_visitante_sem_sessao_nao_cria_nada(anon, tmp_path):
    # Mesmo arquivo que a fixture `make_client` usa (nunca o banco de configuração).
    db_path = tmp_path / "t.sqlite3"
    assert db_path.is_file()
    users_before = _count(db_path, "users")
    for table in ("sheets", "campaigns", "bug_reports", "sessions"):
        assert _count(db_path, table) == 0, table

    anon.cookies.clear()
    assert anon.get("/api/presets").status_code == 200
    attempts = [
        anon.post("/api/sheets", json={"data": blank_data()}),
        anon.put("/api/sheets/x", json={"version": 1, "data": blank_data()}),
        anon.post("/api/sheets/x/portrait", files={"file": ("p.png", PNG, "image/png")}),
        anon.post("/api/bug-reports", json={"message": "Teste de relato sem sessão", "page": "/convidado"}),
        anon.post("/api/campaigns", json={"name": "Mesa", "description": ""}),
    ]
    assert [r.status_code for r in attempts] == [401] * len(attempts)

    for table in ("sheets", "campaigns", "campaign_members", "bug_reports", "sessions"):
        assert _count(db_path, table) == 0, table
    assert _count(db_path, "users") == users_before
    assert not any(anon.cookies)
