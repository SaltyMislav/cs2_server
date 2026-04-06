# =============================================================================
# Deploy Configs - Copy repo configs to CS2 server paths
# =============================================================================
# Usage: .\deploy_config.ps1 [-ServerDir "C:\cs2-server"]
# =============================================================================

param(
    [string]$ServerDir = $(if ($env:CS2_SERVER_DIR) { $env:CS2_SERVER_DIR } else { "$env:USERPROFILE\cs2-server" })
)

$ErrorActionPreference = "Stop"

$RepoDir = Split-Path -Parent $PSScriptRoot
$CsgoDir = Join-Path $ServerDir "game\csgo"

function Write-Info { param($Message) Write-Host "[INFO] $Message" -ForegroundColor Green }
function Write-Warn { param($Message) Write-Host "[WARN] $Message" -ForegroundColor Yellow }
function Write-Err  { param($Message) Write-Host "[ERROR] $Message" -ForegroundColor Red; exit 1 }

# Verify server directory
if (-not (Test-Path $CsgoDir)) {
    Write-Err "CS2 server not found at $ServerDir (no game\csgo directory)"
}

# Backup existing configs
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$backupDir = Join-Path $CsgoDir "cfg\backup_$timestamp"
$existingCfgs = Get-ChildItem -Path "$CsgoDir\cfg\*.cfg" -ErrorAction SilentlyContinue
if ($existingCfgs) {
    Write-Info "Backing up existing configs to $backupDir..."
    New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
    Copy-Item -Path "$CsgoDir\cfg\*.cfg" -Destination $backupDir -ErrorAction SilentlyContinue
}

# Deploy .cfg files
Write-Info "Deploying .cfg files to $CsgoDir\cfg\..."
Copy-Item -Path "$RepoDir\cfg\*.cfg" -Destination "$CsgoDir\cfg\" -Force

# Deploy get5 match configs
Write-Info "Deploying get5 match configs..."
New-Item -ItemType Directory -Force -Path "$CsgoDir\cfg\get5" | Out-Null
Copy-Item -Path "$RepoDir\get5\*.json" -Destination "$CsgoDir\cfg\get5\" -Force

# Deploy get5 plugin config
Write-Info "Deploying get5 plugin config..."
New-Item -ItemType Directory -Force -Path "$CsgoDir\addons\sourcemod\get5" | Out-Null
Copy-Item -Path "$RepoDir\addons\sourcemod\get5\get5.cfg" -Destination "$CsgoDir\addons\sourcemod\get5\" -Force

# Deploy SourceMod configs
$adminsFile = "$CsgoDir\addons\sourcemod\configs\admins_simple.ini"
if ((-not (Test-Path $adminsFile)) -or (Select-String -Path $adminsFile -Pattern "CHANGE ME" -Quiet)) {
    Write-Info "Deploying SourceMod configs..."
    New-Item -ItemType Directory -Force -Path "$CsgoDir\addons\sourcemod\configs" | Out-Null
    Copy-Item -Path "$RepoDir\addons\sourcemod\configs\*" -Destination "$CsgoDir\addons\sourcemod\configs\" -Force
} else {
    Write-Warn "Skipping admins_simple.ini (already customized)."
}

# Deploy Metamod config
if (Test-Path "$CsgoDir\addons\metamod") {
    Write-Info "Deploying Metamod config..."
    Copy-Item -Path "$RepoDir\addons\metamod\metaplugins.ini" -Destination "$CsgoDir\addons\metamod\" -Force
}

# Create directories
New-Item -ItemType Directory -Force -Path "$CsgoDir\demos\server1" | Out-Null
New-Item -ItemType Directory -Force -Path "$CsgoDir\demos\server2" | Out-Null
New-Item -ItemType Directory -Force -Path "$CsgoDir\logs\server1" | Out-Null
New-Item -ItemType Directory -Force -Path "$CsgoDir\logs\server2" | Out-Null
New-Item -ItemType Directory -Force -Path "$CsgoDir\addons\sourcemod\get5\backup" | Out-Null

Write-Host ""
Write-Info "Config deployment complete!"
Write-Host "  Server: $ServerDir"
if ($backupDir) { Write-Host "  Backup: $backupDir" }
Write-Host ""
