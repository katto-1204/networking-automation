param([string] $Python312)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Push-Location $root
try {
    if (-not $Python312) {
        $candidate = Join-Path $env:LOCALAPPDATA 'Programs\Python\Python312\python.exe'
        if (Test-Path $candidate) { $Python312 = $candidate }
        else { $Python312 = & py -3.12 -c 'import sys; print(sys.executable)' }
    }
    $venv = Join-Path $root '.venv\Scripts\python.exe'
    if (-not (Test-Path $venv)) {
        if (-not $Python312 -or -not (Test-Path $Python312)) { throw 'Python 3.12 could not be found.' }
        & $Python312 -m venv .venv
        if ($LASTEXITCODE) { throw 'Virtual environment creation failed.' }
    }
    $version = & $venv -c 'import platform; print(platform.python_version())'
    if ($version -notmatch '^3\.12\.') { throw "Expected Python 3.12, found $version" }
    & $venv -c 'from importlib.util import find_spec; raise SystemExit(find_spec(''pip'') is None)'
    if ($LASTEXITCODE) { & $venv -m ensurepip; if ($LASTEXITCODE) { throw 'pip setup failed.' } }
    & $venv -m pip install -r requirements.txt
    if ($LASTEXITCODE) { throw 'Backend dependency installation failed.' }
    & $venv -m pip check
    if ($LASTEXITCODE) { throw 'Backend dependency check failed.' }
    if (-not (Test-Path devices.yaml)) { Copy-Item devices.example.yaml devices.yaml }
    if (-not (Test-Path .api-token)) {
        & $venv -c 'import secrets; from pathlib import Path; Path(''.api-token'').write_text(secrets.token_urlsafe(36), encoding=''ascii'')'
        if ($LASTEXITCODE) { throw 'Operator key generation failed.' }
    }
    & $venv -c 'import storage'
    if ($LASTEXITCODE) { throw 'Database initialization failed.' }
    & npm.cmd --prefix frontend ci --no-audit --no-fund
    if ($LASTEXITCODE) { throw 'Frontend dependency installation failed.' }
    Write-Output 'Setup complete. Edit devices.yaml locally before connecting. Use the .api-token file to unlock the console.'
} finally { Pop-Location }
