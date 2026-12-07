$ErrorActionPreference = 'Stop'
$sourceRoot = Split-Path -Parent $PSScriptRoot
$buildRoot = Join-Path ([System.IO.Path]::GetTempPath()) 'FoleyLocalStudio-20261204'
New-Item -ItemType Directory -Path $buildRoot -Force | Out-Null
foreach ($name in @('package.json', 'src', 'scripts', 'test', 'README.md', 'THIRD-PARTY-NOTICES.txt')) {
    Copy-Item -LiteralPath (Join-Path $sourceRoot $name) -Destination $buildRoot -Recurse -Force
}
$nodeCommand = (Get-Command node -ErrorAction Stop).Source
Push-Location -LiteralPath $buildRoot
try {
    & $nodeCommand scripts/setup.cjs
    if ($LASTEXITCODE -ne 0) { throw 'Setup failed.' }
    & $nodeCommand --test 'test/*.test.cjs'
    if ($LASTEXITCODE -ne 0) { throw 'Tests failed.' }
    & $nodeCommand scripts/smoke.cjs
    if ($LASTEXITCODE -ne 0) { throw 'Media verification failed.' }
    & $nodeCommand scripts/api-smoke.cjs
    if ($LASTEXITCODE -ne 0) { throw 'API integration verification failed.' }
    & $nodeCommand scripts/package.cjs
    if ($LASTEXITCODE -ne 0) { throw 'Packaging failed.' }
    $packageVersion = (Get-Content -LiteralPath (Join-Path $buildRoot 'package.json') -Raw | ConvertFrom-Json).version
    Write-Output "Portable build: $buildRoot\dist\Foley-Local-Studio-$packageVersion-win-x64"
} finally { Pop-Location }
