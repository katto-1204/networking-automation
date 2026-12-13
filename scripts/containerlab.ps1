param([switch]$Install)
$ErrorActionPreference = 'Stop'
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    if ($Install) {
        wsl.exe -d Ubuntu -u root -- bash containerlab/install.sh
        if ($LASTEXITCODE) {throw 'Installation failed'}
    }
    wsl.exe -d Ubuntu -u root -- bash containerlab/deploy.sh
    if ($LASTEXITCODE) {throw 'Containerlab deployment failed'}
    & .\.venv\Scripts\python.exe -c 'import socket; [socket.create_connection(("127.0.0.1",p),3).close() for p in (2221,2222,2223)]'
    if ($LASTEXITCODE) {throw 'Check WSL localhost forwarding'}
    Set-Content .state/containerlab.active "linux"
    Write-Output 'Linux profile activated. Restart the project services to use it.'
} finally { Pop-Location }
