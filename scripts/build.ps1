# Gera o build do frontend (frontend\dist).
$ErrorActionPreference = 'Stop'
$frontend = Join-Path (Split-Path -Parent $PSScriptRoot) 'frontend'

if (-not (Test-Path -LiteralPath (Join-Path $frontend 'package.json'))) {
    Write-Error 'frontend\package.json não existe ainda.'
    exit 2
}

Push-Location $frontend
try {
    & npm.cmd run build
    $codigo = $LASTEXITCODE
} finally {
    Pop-Location
}
exit $codigo
