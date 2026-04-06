# =============================================================================
# Update CS2 Server
# =============================================================================
# Updates the CS2 dedicated server and re-deploys configs.
# =============================================================================

param(
    [string]$SteamCmdDir = "$env:USERPROFILE\steamcmd",
    [string]$ServerDir = $(if ($env:CS2_SERVER_DIR) { $env:CS2_SERVER_DIR } else { "$env:USERPROFILE\cs2-server" })
)

$ErrorActionPreference = "Stop"

function Write-Info { param($Message) Write-Host "[INFO] $Message" -ForegroundColor Green }
function Write-Err  { param($Message) Write-Host "[ERROR] $Message" -ForegroundColor Red; exit 1 }

if (-not (Test-Path "$SteamCmdDir\steamcmd.exe")) {
    Write-Err "SteamCMD not found. Run scripts\install.ps1 first."
}

# Update CS2
Write-Info "Updating CS2 Dedicated Server..."
& "$SteamCmdDir\steamcmd.exe" `
    +force_install_dir "$ServerDir" `
    +login anonymous `
    +app_update 730 validate `
    +quit

Write-Info "CS2 server updated."

# Re-deploy configs
Write-Info "Re-deploying tournament configs..."
& "$PSScriptRoot\deploy_config.ps1" -ServerDir $ServerDir

Write-Host ""
Write-Info "Update complete! Restart your server(s) to apply changes."
Write-Host ""
Write-Host "  To update plugins (Metamod/SourceMod/get5), edit version"
Write-Host "  numbers in scripts\install.ps1 and re-run it."
Write-Host ""
