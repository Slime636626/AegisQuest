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
  [string]$EnrollmentToken = ""
)

$ErrorActionPreference = "Stop"
$ServiceName = "AegisQuestGuardService"
$ServiceAccount = "LocalSystem"
$BinaryPath = Join-Path $InstallDir "AegisQuest.Windows.Service.exe"
$DataDir = Join-Path $env:ProgramData "AegisQuest"

Write-Host "[AegisQuest] Installing $ServiceName under $ServiceAccount..."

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

# 4. Harden service DACL (deny stop/pause/delete to non-admin child accounts)
$sddl = "D:(A;;CCLCSWRPWPDTLOCRRC;;;SY)(A;;CCDCLCSWRPWPDTLOCRSDRCWDWO;;;BA)(A;;CCLCSWLOCRRC;;;AU)(A;;CCLCSWRPWPDTLOCRRC;;;PU)"
sc.exe sdset $ServiceName $sddl | Out-Null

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

# 6. Write enrollment token pairing file (if provided)
if (-not [string]::IsNullOrWhiteSpace($EnrollmentToken)) {
  $enrollment = @{
    serverUrl       = $ServerUrl
    enrollmentToken = $EnrollmentToken
    deviceName      = $env:COMPUTERNAME
    enrolledAtUtc   = (Get-Date).ToUniversalTime().ToString("o")
  } | ConvertTo-Json -Depth 4
  $enrollmentPath = Join-Path $DataDir "enrollment.json"
  Set-Content -Path $enrollmentPath -Value $enrollment -Encoding UTF8
  Write-Host "[AegisQuest] Saved enrollment pairing config to $enrollmentPath"
}

# 7. Start service
Start-Service -Name $ServiceName
Write-Host "[AegisQuest] $ServiceName installed, DACL hardened, DoH disabled, and started."
