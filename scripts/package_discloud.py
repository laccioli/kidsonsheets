r"""Gera _deploy/kidsonsheets.zip para a Discloud e confere o conteúdo.

Uso: backend\.venv\Scripts\python.exe scripts\package_discloud.py [--no-build]
"""

import argparse
import re
import subprocess
import sys
import zipfile
from importlib.metadata import version
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
FRONTEND = ROOT / "frontend"
DEPLOY_SRC = ROOT / "deploy" / "discloud"
OUT_DIR = ROOT / "_deploy"
ZIP_PATH = OUT_DIR / "kidsonsheets.zip"

FORBIDDEN_PARTS = {"data", ".env", ".venv", "node_modules", "tests", "__pycache__", ".git", "temp", "dist"}
REQUIRED = ["discloud.config", "main.py", "requirements.txt", "app/main.py", "alembic.ini", "web/index.html"]
SKIP_DIRS = {"__pycache__"}
SKIP_SUFFIXES = (".pyc",)


def fail(msg: str) -> None:
    print(f"ERRO: {msg}", file=sys.stderr)
    sys.exit(1)


def build_frontend() -> None:
    print("Compilando o frontend (npm run build)...")
    result = subprocess.run(["npm.cmd", "run", "build"], cwd=FRONTEND)
    if result.returncode != 0:
        fail("o build do frontend falhou.")


def pinned_requirements() -> str:
    lines = []
    for raw in (BACKEND / "requirements.txt").read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        match = re.match(r"^([A-Za-z0-9_.\-]+)(\[[^\]]+\])?", line)
        if not match:
            fail(f"linha de requirements não reconhecida: {line}")
        name, extras = match.group(1), match.group(2) or ""
        lines.append(f"{name}{extras}=={version(name)}")
    return "\n".join(lines) + "\n"


def iter_files(base: Path):
    for path in sorted(base.rglob("*")):
        if not path.is_file():
            continue
        rel = path.relative_to(base)
        if any(part in SKIP_DIRS for part in rel.parts) or path.suffix in SKIP_SUFFIXES:
            continue
        yield path, rel.as_posix()


def build_zip() -> None:
    OUT_DIR.mkdir(exist_ok=True)
    if ZIP_PATH.exists():
        ZIP_PATH.unlink()
    with zipfile.ZipFile(ZIP_PATH, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.write(DEPLOY_SRC / "discloud.config", "discloud.config")
        zf.write(DEPLOY_SRC / "main.py", "main.py")
        zf.writestr("requirements.txt", pinned_requirements())
        zf.write(BACKEND / "alembic.ini", "alembic.ini")
        for path, rel in iter_files(BACKEND / "alembic"):
            zf.write(path, f"alembic/{rel}")
        for path, rel in iter_files(BACKEND / "app"):
            zf.write(path, f"app/{rel}")
        for path, rel in iter_files(FRONTEND / "dist"):
            zf.write(path, f"web/{rel}")


def verify_zip() -> int:
    with zipfile.ZipFile(ZIP_PATH) as zf:
        names = [n for n in zf.namelist() if not n.endswith("/")]
    problems = []
    for name in names:
        parts = name.split("/")
        low = name.lower()
        # "data" só é proibido como pasta de dados na raiz ou fora de app/data (presets do código).
        bad = [p for p in parts[:-1] if p in FORBIDDEN_PARTS and not (p == "data" and parts[0] == "app")]
        if parts[0] == "data":
            bad.append("data")
        if parts[-1] == ".env" or parts[-1].startswith(".env."):
            bad.append(".env")
        if ".sqlite3" in low or low.endswith(".pyc"):
            bad.append("sqlite/pyc")
        if bad:
            problems.append(f"{name} ({', '.join(bad)})")
    if problems:
        fail("itens proibidos no zip:\n  " + "\n  ".join(problems))
    for req in REQUIRED:
        if req not in names:
            fail(f"falta no zip: {req}")
    if not any(n.startswith("alembic/versions/") and n.endswith(".py") for n in names):
        fail("nenhuma migração em alembic/versions/.")
    return len(names)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--no-build", action="store_true", help="não compila o frontend")
    args = parser.parse_args()
    if not args.no_build:
        build_frontend()
    if not (FRONTEND / "dist" / "index.html").is_file():
        fail("frontend/dist/index.html não existe (rode sem --no-build).")
    build_zip()
    count = verify_zip()
    size = ZIP_PATH.stat().st_size
    print(f"Pacote: {ZIP_PATH}")
    print(f"Tamanho: {size / 1024:.1f} KB ({size} bytes)")
    print(f"Arquivos: {count}")


if __name__ == "__main__":
    main()
