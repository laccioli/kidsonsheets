# Prepara o ambiente: cria o .venv do backend, instala as dependências e o npm do frontend.
$ErrorActionPreference = 'Stop'
$raiz     = Split-Path -Parent $PSScriptRoot
$backend  = Join-Path $raiz 'backend'
$frontend = Join-Path $raiz 'frontend'
$python   = Join-Path $backend '.venv\Scripts\python.exe'

# 1) Cria o .venv se faltar.
if (-not (Test-Path -LiteralPath $python)) {
    Write-Host 'Criando backend\.venv ...'
    & py -3 -m venv (Join-Path $backend '.venv')
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao criar o .venv (o launcher "py" está instalado?).' }
}

# 2) Instala as dependências de desenvolvimento (inclui as de produção).
Write-Host 'Instalando requirements-dev.txt ...'
& $python -m pip install -r (Join-Path $backend 'requirements-dev.txt')
if ($LASTEXITCODE -ne 0) { throw 'Falha no pip install.' }

# 3) Frontend: só se já existir package.json.
if (Test-Path -LiteralPath (Join-Path $frontend 'package.json')) {
    Write-Host 'Rodando npm install em frontend ...'
    Push-Location $frontend
    try {
        & npm.cmd install
        if ($LASTEXITCODE -ne 0) { throw 'Falha no npm install.' }
    } finally {
        Pop-Location
    }
} else {
    Write-Host 'frontend\package.json não existe; npm install ignorado.'
}

Write-Host 'Ambiente pronto.'
