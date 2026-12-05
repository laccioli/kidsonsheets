# Roda os testes do backend e repassa o código de saída do pytest.
# Argumentos extras vão direto para o pytest (ex.: .\scripts\test.ps1 -k auth).
$ErrorActionPreference = 'Stop'
$backend = Join-Path (Split-Path -Parent $PSScriptRoot) 'backend'
$python  = Join-Path $backend '.venv\Scripts\python.exe'

if (-not (Test-Path -LiteralPath $python)) {
    Write-Error 'backend\.venv não encontrado. Rode .\scripts\setup.ps1 primeiro.'
    exit 2
}

Push-Location $backend
try {
    & $python -m pytest -q @args
    $codigo = $LASTEXITCODE
} finally {
    Pop-Location
}
exit $codigo
