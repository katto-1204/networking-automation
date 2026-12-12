param([switch] $Live, [switch] $Browser)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$previousTemp = $env:PYTEST_DEBUG_TEMPROOT
$testTemp = Join-Path $root '.state\test-temp'
New-Item -ItemType Directory -Path $testTemp -Force | Out-Null
$env:PYTEST_DEBUG_TEMPROOT = $testTemp
Push-Location $root
try {
    $pytestArgs = @('-m', 'pytest', '-q', '--tb=short')
    if ($Live) { $pytestArgs += '--live' }
    & .\.venv\Scripts\python.exe @pytestArgs
    if ($LASTEXITCODE) { throw 'Backend tests failed.' }
    & npm.cmd --prefix frontend run lint
    if ($LASTEXITCODE) { throw 'Frontend lint failed.' }
    & npm.cmd --prefix frontend run build
    if ($LASTEXITCODE) { throw 'Frontend build failed.' }
    if ($Browser) {
        & npm.cmd --prefix frontend test
        if ($LASTEXITCODE) { throw 'Browser tests failed.' }
    }
} finally {
    Pop-Location
    $env:PYTEST_DEBUG_TEMPROOT = $previousTemp
}
