param([int] $FrontendPort = 5173, [int] $BackendPort = 8000)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$state = Join-Path $root '.state'
$marker = Join-Path $state 'processes.json'
$python = Join-Path $root '.venv\Scripts\python.exe'
$front = Join-Path $root 'frontend'
if (-not (Test-Path $python) -or -not (Test-Path (Join-Path $front 'node_modules\vite\bin\vite.js'))) {
    throw 'Run scripts\setup.ps1 first.'
}
if (Test-Path $marker) {
    foreach ($entry in @(Get-Content -Raw -LiteralPath $marker | ConvertFrom-Json)) {
        $p = Get-Process -Id $entry.Id -ErrorAction SilentlyContinue
        if ($p -and $p.ProcessName -eq $entry.Name -and $p.StartTime.ToUniversalTime().Ticks.ToString() -eq $entry.Started) {
            throw 'Use scripts\stop.ps1 before starting again.'
        }
    }
}
function Find-LocalPort([int] $Port, [int] $Excluded = 0) {
    for ($limit = 0; $limit -lt 30; $limit++) {
        $chosen = $Port + $limit
        if ($chosen -eq $Excluded) { continue }
        $listener = New-Object Net.Sockets.TcpListener([Net.IPAddress]::Loopback, $chosen)
        try { $listener.Start(); return $chosen } catch [Net.Sockets.SocketException] {} finally { $listener.Stop() }
    }
    throw 'No free local port in the requested range.'
}
$BackendPort = Find-LocalPort $BackendPort
$FrontendPort = Find-LocalPort $FrontendPort $BackendPort
function Wait-Url([string] $Url, [Diagnostics.Process] $Process) {
    for ($attempt = 0; $attempt -lt 40; $attempt++) {
        if ($Process.HasExited) { throw "Service exited while waiting for $Url. Check .state logs." }
        try { $null = Invoke-WebRequest -UseBasicParsing -Uri $Url -TimeoutSec 2; return } catch { Start-Sleep -Milliseconds 250 }
    }
    throw "Service did not answer at $Url. Check .state logs."
}
New-Item -ItemType Directory -Path $state -Force | Out-Null
$started = @()
$previous = $env:NETOPS_BACKEND
try {
    if (Test-Path (Join-Path $state 'containerlab.active')) {
        $keeper = Start-Process -FilePath wsl.exe -ArgumentList @('-d','Ubuntu','--','sleep','infinity') -WindowStyle Hidden -PassThru
        $started += $keeper
        Push-Location $root
        try {
            wsl.exe -d Ubuntu -u root -- bash containerlab/resume.sh
            if ($LASTEXITCODE) { throw 'Lab startup failed. Check the project containers in Ubuntu.' }
        } finally { Pop-Location }
    }
    $apiArguments = @{
        FilePath = $python; WorkingDirectory = $root; WindowStyle = 'Hidden'; PassThru = $true
        ArgumentList = @('-m','uvicorn','api:app','--host','127.0.0.1','--port',$BackendPort)
        RedirectStandardOutput = (Join-Path $state 'api.log'); RedirectStandardError = (Join-Path $state 'api.error.log')
    }
    $api = Start-Process @apiArguments
    $started += $api
    Wait-Url "http://127.0.0.1:$BackendPort/api/health" $api
    $env:NETOPS_BACKEND = "http://127.0.0.1:$BackendPort"
    $webArguments = @{
        FilePath = (Get-Command node.exe).Source; WorkingDirectory = $front; WindowStyle = 'Hidden'; PassThru = $true
        ArgumentList = @('node_modules/vite/bin/vite.js','--host','127.0.0.1','--strictPort','--port',$FrontendPort)
        RedirectStandardOutput = (Join-Path $state 'web.log'); RedirectStandardError = (Join-Path $state 'web.error.log')
    }
    $web = Start-Process @webArguments
    $started += $web
    Wait-Url "http://127.0.0.1:$FrontendPort/" $web
    Wait-Url "http://127.0.0.1:$FrontendPort/api/health" $web
    $started | ForEach-Object {
        [pscustomobject]@{ Id = $_.Id; Started = $_.StartTime.ToUniversalTime().Ticks.ToString(); Name = $_.ProcessName }
    } | ConvertTo-Json | Set-Content -LiteralPath $marker -Encoding UTF8
    Write-Output "Frontend: http://127.0.0.1:$FrontendPort"
    Write-Output "Backend: http://127.0.0.1:$BackendPort"
    Write-Output "API Docs: http://127.0.0.1:$BackendPort/docs"
    & $python (Join-Path $PSScriptRoot 'probe.py')
} catch {
    foreach ($process in $started) { if (-not $process.HasExited) { Stop-Process -InputObject $process } }
    throw
} finally { $env:NETOPS_BACKEND = $previous }
