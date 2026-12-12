$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$marker = Join-Path $root '.state\processes.json'
if (-not (Test-Path $marker)) { return }
$rows = Get-Content -LiteralPath $marker -Raw | ConvertFrom-Json
foreach ($row in @($rows)) {
    $process = Get-Process -Id $row.Id -ErrorAction SilentlyContinue
    if ($process -and $process.ProcessName -eq $row.Name -and
        $process.StartTime.ToUniversalTime().Ticks.ToString() -eq $row.Started) {
        Stop-Process -InputObject $process
        $process.WaitForExit(5000) | Out-Null
    }
}
Remove-Item -LiteralPath $marker
