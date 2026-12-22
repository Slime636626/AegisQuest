#Requires -RunAsAdministrator
<#
.SYNOPSIS
  Installs and hardens AegisQuestGuardService under LocalSystem on Windows 10/11.
.DESCRIPTION
  1. Deploys AegisQuest.Windows.Service.exe into Program Files.
  2. Registers AegisQuestGuardService running under LocalSystem with auto-restart recovery.
  3. Applies self-protection DACL hardening so non-admin child SIDs cannot stop or delete the service.
  4. Sets HKLM DnsOverHttpsMode=off policies for Chrome, Edge, and Firefox.
  5. Persists enrollment token pairing metadata in ProgramData\AegisQuest\enrollment.json.
#>
param(
  [Parameter(Mandatory = $false)]
  [string]$BinarySourceDir = "$PSScriptRoot\..\artifacts\win-x64",

  [Parameter(Mandatory = $false)]
  [string]$InstallDir = "$env:ProgramFiles\AegisQuest",

  [Parameter(Mandatory = $false)]
  [string]$ServerUrl = "https://api.aegisquest.local",

  [Parameter(Mandatory = $false)]
  [string]$EnrollmentToken = "",

  [Parameter(Mandatory = $false)]
  [ValidateSet("Interactive", "Standard", "Fortress")]
  [string]$EnforcementMode = "Interactive",

  [Parameter(Mandatory = $false)]
  [int]$BridgePort = 47891
)

$ErrorActionPreference = "Stop"
$ServiceName = "AegisQuestGuardService"
$ServiceAccount = "LocalSystem"
$BinaryPath = Join-Path $InstallDir "AegisQuest.Windows.Service.exe"
$DataDir = Join-Path $env:ProgramData "AegisQuest"
$LauncherUrl = "http://127.0.0.1:$BridgePort/app/"

# Enforcement Level Wizard (when run interactively)
if ($EnforcementMode -eq "Interactive") {
  Write-Host ""
  Write-Host "=== AegisQuest All-in-One Windows Setup ===" -ForegroundColor Yellow
  Write-Host "Installs BOTH the visual AegisQuest Child Launcher and AegisQuestGuardService."
  Write-Host ""
  Write-Host "  [1] Standard Guard   - Service + Child Launcher + HKLM DoH-Off"
  Write-Host "  [2] Fortress Mode    - LocalSystem DACL + WFP/Firewall Anti-Bypass + HKLM DoH-Off + Per-SID Lock"
  Write-Host ""
  $choice = Read-Host "Select enforcement level [1/2] (default: 2)"
  if ($choice -eq "1") {
    $EnforcementMode = "Standard"
  } else {
    $EnforcementMode = "Fortress"
  }
}

Write-Host "[AegisQuest] Installing $ServiceName ($EnforcementMode Mode) under $ServiceAccount..."

# 1. Copy binaries
New-Item -Path $InstallDir -ItemType Directory -Force | Out-Null
New-Item -Path $DataDir -ItemType Directory -Force | Out-Null
Copy-Item -Path (Join-Path $BinarySourceDir "*") -Destination $InstallDir -Recurse -Force

# 2. Restrict ProgramData ACL to SYSTEM and Administrators
icacls $DataDir /inheritance:r /grant:r "SYSTEM:(OI)(CI)F" /grant:r "Administrators:(OI)(CI)F" | Out-Null

# 3. Install or update Windows Service under LocalSystem
$existing = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
if ($null -ne $existing) {
  Stop-Service -Name $ServiceName -Force -ErrorAction SilentlyContinue
  sc.exe delete $ServiceName | Out-Null
  Start-Sleep -Seconds 2
}

sc.exe create $ServiceName binPath= "`"$BinaryPath`"" start= auto obj= $ServiceAccount DisplayName= "AegisQuest Guard Service" | Out-Null
sc.exe description $ServiceName "AegisQuest parental enforcement service (LocalSystem)." | Out-Null
sc.exe failure $ServiceName reset= 86400 actions= restart/5000/restart/5000/restart/5000 | Out-Null

# 4. Harden service DACL (Fortress Mode: deny stop/pause/delete to non-admin child accounts)
if ($EnforcementMode -eq "Fortress") {
  $sddl = "D:(A;;CCLCSWRPWPDTLOCRRC;;;SY)(A;;CCDCLCSWRPWPDTLOCRSDRCWDWO;;;BA)(A;;CCLCSWLOCRRC;;;AU)(A;;CCLCSWRPWPDTLOCRRC;;;PU)"
  sc.exe sdset $ServiceName $sddl | Out-Null
}

# 5. Disable DNS-over-HTTPS in Chrome, Edge, and Firefox via HKLM policies
$browserPolicies = @(
  @{ Path = "HKLM:\SOFTWARE\Policies\Google\Chrome"; Name = "DnsOverHttpsMode"; Type = "String"; Value = "off" },
  @{ Path = "HKLM:\SOFTWARE\Policies\Microsoft\Edge"; Name = "DnsOverHttpsMode"; Type = "String"; Value = "off" },
  @{ Path = "HKLM:\SOFTWARE\Policies\Mozilla\Firefox"; Name = "DnsOverHttpsMode"; Type = "String"; Value = "off" },
  @{ Path = "HKLM:\SOFTWARE\Policies\Mozilla\Firefox\DNSOverHTTPS"; Name = "Enabled"; Type = "DWord"; Value = 0 },
  @{ Path = "HKLM:\SOFTWARE\Policies\Mozilla\Firefox\DNSOverHTTPS"; Name = "Locked"; Type = "DWord"; Value = 1 }
)

foreach ($policy in $browserPolicies) {
  New-Item -Path $policy.Path -Force | Out-Null
  New-ItemProperty -Path $policy.Path -Name $policy.Name -PropertyType $policy.Type -Value $policy.Value -Force | Out-Null
}

# 6. Apply Windows Firewall anti-bypass rules in Fortress Mode (UDP/TCP 53, 853, QUIC UDP/443, and known DoH IPs)
if ($EnforcementMode -eq "Fortress") {
  $FirewallRulePrefix = "AegisQuest-AntiBypass"
  Get-NetFirewallRule -Name "$FirewallRulePrefix-*" -ErrorAction SilentlyContinue | Remove-NetFirewallRule

  New-NetFirewallRule -Name "$FirewallRulePrefix-Allow-Service-UDP53" -DisplayName "AegisQuest Guard Service Allow Outbound DNS UDP" -Direction Outbound -Action Allow -Protocol UDP -RemotePort 53 -Program $BinaryPath -Profile Any -Enabled True | Out-Null
  New-NetFirewallRule -Name "$FirewallRulePrefix-Allow-Service-TCP53" -DisplayName "AegisQuest Guard Service Allow Outbound DNS TCP" -Direction Outbound -Action Allow -Protocol TCP -RemotePort 53 -Program $BinaryPath -Profile Any -Enabled True | Out-Null
  New-NetFirewallRule -Name "$FirewallRulePrefix-Block-UDP53" -DisplayName "AegisQuest Block Bypass Outbound DNS UDP/53" -Direction Outbound -Action Block -Protocol UDP -RemotePort 53 -Profile Any -Enabled True | Out-Null
  New-NetFirewallRule -Name "$FirewallRulePrefix-Block-TCP53" -DisplayName "AegisQuest Block Bypass Outbound DNS TCP/53" -Direction Outbound -Action Block -Protocol TCP -RemotePort 53 -Profile Any -Enabled True | Out-Null
  New-NetFirewallRule -Name "$FirewallRulePrefix-Block-DoT-TCP853" -DisplayName "AegisQuest Block Outbound DoT TCP/853" -Direction Outbound -Action Block -Protocol TCP -RemotePort 853 -Profile Any -Enabled True | Out-Null
  New-NetFirewallRule -Name "$FirewallRulePrefix-Block-DoQ-UDP853" -DisplayName "AegisQuest Block Outbound DoQ UDP/853" -Direction Outbound -Action Block -Protocol UDP -RemotePort 853 -Profile Any -Enabled True | Out-Null
  New-NetFirewallRule -Name "$FirewallRulePrefix-Block-QUIC-UDP443" -DisplayName "AegisQuest Block Outbound QUIC UDP/443" -Direction Outbound -Action Block -Protocol UDP -RemotePort 443 -Profile Any -Enabled True | Out-Null

  $KnownDohIps = @(
    "1.1.1.1", "1.0.0.1", "2606:4700:4700::1111", "2606:4700:4700::1001",
    "8.8.8.8", "8.8.4.4", "2001:4860:4860::8888", "2001:4860:4860::8844",
    "9.9.9.9", "149.112.112.112", "2620:fe::fe", "2620:fe::9",
    "94.140.14.14", "94.140.15.15", "2a10:50c0::ad1:ff", "2a10:50c0::ad2:ff",
    "208.67.222.222", "208.67.220.220", "45.90.28.0", "45.90.30.0",
    "185.228.168.168", "185.228.169.168"
  )
  New-NetFirewallRule -Name "$FirewallRulePrefix-Block-DoH-IPs-TCP443" -DisplayName "AegisQuest Block Known DoH Resolvers TCP/443" -Direction Outbound -Action Block -Protocol TCP -RemotePort 443 -RemoteAddress $KnownDohIps -Profile Any -Enabled True | Out-Null
  New-NetFirewallRule -Name "$FirewallRulePrefix-Block-DoH-IPs-UDP443" -DisplayName "AegisQuest Block Known DoH Resolvers UDP/443" -Direction Outbound -Action Block -Protocol UDP -RemotePort 443 -RemoteAddress $KnownDohIps -Profile Any -Enabled True | Out-Null
}

# 7. Create AegisQuest Child Launcher Desktop & Start-Menu shortcuts
$EdgePaths = @(
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
)
$EdgeExe = $EdgePaths | Where-Object { Test-Path $_ } | Select-Object -First 1

$ShortcutTargets = @(
  (Join-Path $env:PUBLIC "Desktop\AegisQuest Child Launcher.lnk"),
  (Join-Path $env:ProgramData "Microsoft\Windows\Start Menu\Programs\AegisQuest Child Launcher.lnk")
)

$WshShell = New-Object -ComObject WScript.Shell
foreach ($lnkPath in $ShortcutTargets) {
  $shortcut = $WshShell.CreateShortcut($lnkPath)
  if ($null -ne $EdgeExe) {
    $shortcut.TargetPath = $EdgeExe
    $shortcut.Arguments = "--app=$LauncherUrl"
  } else {
    $shortcut.TargetPath = $LauncherUrl
  }
  $shortcut.Description = "AegisQuest Child Launcher ($EnforcementMode Mode)"
  $shortcut.Save()
}
Write-Host "[AegisQuest] Created Desktop & Start-Menu shortcuts for AegisQuest Child Launcher ($LauncherUrl)"

# 8. Write enrollment token pairing file (if provided)
if (-not [string]::IsNullOrWhiteSpace($EnrollmentToken)) {
  $enrollment = @{
    serverUrl       = $ServerUrl
    enrollmentToken = $EnrollmentToken
    enforcementMode = $EnforcementMode
    deviceName      = $env:COMPUTERNAME
    enrolledAtUtc   = (Get-Date).ToUniversalTime().ToString("o")
  } | ConvertTo-Json -Depth 4
  $enrollmentPath = Join-Path $DataDir "enrollment.json"
  Set-Content -Path $enrollmentPath -Value $enrollment -Encoding UTF8
  Write-Host "[AegisQuest] Saved enrollment pairing config to $enrollmentPath"
}

# 9. Start service
Start-Service -Name $ServiceName
Write-Host "[AegisQuest] $ServiceName installed ($EnforcementMode Mode), Child Launcher shortcuts created, DoH disabled, and started."
