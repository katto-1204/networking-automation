$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
$vm = Join-Path $env:ProgramFiles 'Oracle\VirtualBox\VBoxManage.exe'
Get-CimInstance Win32_OperatingSystem | Select-Object Caption, Version, BuildNumber, FreePhysicalMemory
Get-CimInstance Win32_ComputerSystem | Select-Object HypervisorPresent
Get-CimInstance Win32_Processor | Select-Object Name, VirtualizationFirmwareEnabled
Get-CimInstance -Namespace root/Microsoft/Windows/DeviceGuard Win32_DeviceGuard |
    Select-Object VirtualizationBasedSecurityStatus, SecurityServicesConfigured, SecurityServicesRunning
Get-CimInstance Win32_OptionalFeature | Where-Object Name -match 'Hyper-V-All|VirtualMachinePlatform|HypervisorPlatform|Subsystem-Linux' |
    Select-Object Name, InstallState
$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
Write-Output ('Administrator: ' + $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator))
Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 5 Name, Id, WorkingSet64
Get-Disk | Select-Object Number, FriendlyName, PartitionStyle, OperationalStatus, Size
Get-Partition | Select-Object DiskNumber, PartitionNumber, DriveLetter, Type, Size
Get-Volume | Select-Object DriveLetter, FileSystem, HealthStatus, SizeRemaining
Get-BitLockerVolume | Select-Object MountPoint, VolumeStatus, ProtectionStatus
Get-NetIPAddress -AddressFamily IPv4 | Select-Object InterfaceAlias, IPAddress, PrefixLength
Get-NetTCPConnection -State Listen | Where-Object LocalPort -in 5173,8000 | Select-Object LocalAddress, LocalPort
if (Test-Path $vm) {
    & $vm --version
    foreach ($query in 'vms', 'runningvms', 'hostinfo', 'hostonlyifs', 'dhcpservers') { & $vm list $query }
}
foreach ($software in 'py.exe','uv.exe','node.exe','npm.cmd','git.exe','ssh.exe','wsl.exe','WinSCP.exe') {
    Get-Command $software -ErrorAction SilentlyContinue | Select-Object Name, Source
}
if (Get-Command py -ErrorAction SilentlyContinue) { py -0p }
if (Get-Command node -ErrorAction SilentlyContinue) { node --version }
if (Get-Command npm.cmd -ErrorAction SilentlyContinue) { npm.cmd --version }
if (Get-Command git -ErrorAction SilentlyContinue) { git --version }
if (Get-Command ssh -ErrorAction SilentlyContinue) { ssh -V }
if (Get-Command wsl -ErrorAction SilentlyContinue) { wsl -l -v }
if (Get-Command rg -ErrorAction SilentlyContinue) {
    foreach ($drive in Get-PSDrive -PSProvider FileSystem) {
        if ($drive.Root -match '^[A-Z]:\\$') {
            & rg --files --hidden --no-ignore --iglob '*eve*.iso' --iglob '*eve*.ova' --iglob '*eve*.zip' --iglob '*WinSCP*' --iglob '*.qcow2' --iglob '*refplat*.iso' --iglob '*.unl' $drive.Root 2>$null
        }
    }
}
$python = Join-Path $root '.venv\Scripts\python.exe'
if (Test-Path $python) { & $python -m pip check; & $python (Join-Path $PSScriptRoot 'probe.py') }
