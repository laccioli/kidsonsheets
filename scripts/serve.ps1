# Build do frontend + uvicorn sem --reload, servindo o front pelo próprio backend.
# Uso: .\scripts\serve.ps1 [-Port 8000]
param(
    [int]$Port = 8000
)
$ErrorActionPreference = 'Stop'
$raiz    = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $raiz 'backend'
$python  = Join-Path $backend '.venv\Scripts\python.exe'

if (-not (Test-Path -LiteralPath $python)) { throw 'backend\.venv não encontrado. Rode .\scripts\setup.ps1.' }

# 1) Build do frontend.
& (Join-Path $PSScriptRoot 'build.ps1')
if ($LASTEXITCODE -ne 0) { throw "Build do frontend falhou (código $LASTEXITCODE)." }

# 2) Servidor (bloqueia este terminal; Ctrl+C encerra).
Write-Host "Servindo em http://127.0.0.1:$Port"
Push-Location $backend
try {
    & $python -m uvicorn app.main:app --port $Port
} finally {
    Pop-Location
}
