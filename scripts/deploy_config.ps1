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

# Backup existing configs ($backupDir stays null when there was nothing to
# back up, so the summary line at the bottom is truthful)
$backupDir = $null
$existingCfgs = Get-ChildItem -Path "$CsgoDir\cfg\*.cfg" -ErrorAction SilentlyContinue
if ($existingCfgs) {
    $timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
    $backupDir = Join-Path $CsgoDir "cfg\backup_$timestamp"
    Write-Info "Backing up existing configs to $backupDir..."
    New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
    Copy-Item -Path "$CsgoDir\cfg\*.cfg" -Destination $backupDir -ErrorAction SilentlyContinue
}

# Deploy .cfg files
Write-Info "Deploying .cfg files to $CsgoDir\cfg\..."
Copy-Item -Path "$RepoDir\cfg\*.cfg" -Destination "$CsgoDir\cfg\" -Force

# Deploy get5 match configs
# MatchZy reads from <csgo>/get5/ (not <csgo>/cfg/get5/), matching the path
# passed to `matchzy_loadmatch get5/<file>.json`.
Write-Info "Deploying get5 match configs..."
New-Item -ItemType Directory -Force -Path "$CsgoDir\get5" | Out-Null
# get5\*.json is user data (gitignored) — a fresh clone has none to copy.
if (Test-Path "$RepoDir\get5\*.json") {
    Copy-Item -Path "$RepoDir\get5\*.json" -Destination "$CsgoDir\get5\" -Force
} else {
    Write-Info "No match configs in $RepoDir\get5\ yet - skipping."
}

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

# Create directories — one demos/ and logs/ folder per configured instance
$instanceIds = @("1", "2")
$instConfigPath = Join-Path $RepoDir "config.json"
if (Test-Path $instConfigPath) {
    try {
        $instCfg = Get-Content $instConfigPath -Raw | ConvertFrom-Json
        $ids = @($instCfg.instances.PSObject.Properties.Name)
        if ($ids.Count -gt 0) { $instanceIds = $ids }
    } catch { }
}
foreach ($id in $instanceIds) {
    New-Item -ItemType Directory -Force -Path "$CsgoDir\demos\server$id" | Out-Null
    New-Item -ItemType Directory -Force -Path "$CsgoDir\logs\server$id" | Out-Null
}
New-Item -ItemType Directory -Force -Path "$CsgoDir\addons\sourcemod\get5\backup" | Out-Null

# Deploy admins from config.json -> MatchZy + CounterStrikeSharp
# config.json `admins` is the source of truth; runtime admin files are regenerated.
$configJsonPath = Join-Path $RepoDir "config.json"
if (Test-Path $configJsonPath) {
    $configJson = Get-Content $configJsonPath -Raw -Encoding UTF8 | ConvertFrom-Json
    $validAdmins = @($configJson.admins | Where-Object { $_.steamId -match '^7656119[89]\d{9}$' })

    if ($validAdmins.Count -eq 0) {
        Write-Warn "No valid SteamID64 entries in config.json admins -skipping admin deployment."
    } else {
        Write-Info "Deploying $($validAdmins.Count) admin(s) from config.json..."

        $matchzyDir = "$CsgoDir\cfg\MatchZy"
        $cssConfigsDir = "$CsgoDir\addons\counterstrikesharp\configs"
        New-Item -ItemType Directory -Force -Path $matchzyDir | Out-Null
        New-Item -ItemType Directory -Force -Path $cssConfigsDir | Out-Null

        # PS 5.1 ConvertTo-Json unwraps single-element arrays; build JSON as strings for control.
        $utf8NoBom = New-Object System.Text.UTF8Encoding $false

        # MatchZy admins.json: { "<steamid64>": "<css-flag>" }
        $matchzyEntries = foreach ($a in $validAdmins) {
            $flag = if ($a.flags -match 'z') { '@css/root' } else { '@css/generic' }
            "  `"$($a.steamId)`": `"$flag`""
        }
        $matchzyJson = "{`n" + ($matchzyEntries -join ",`n") + "`n}`n"
        [System.IO.File]::WriteAllText("$matchzyDir\admins.json", $matchzyJson, $utf8NoBom)

        # CounterStrikeSharp admins.json: { "<name>": { identity, immunity, flags: [...] } }
        $cssEntries = @()
        $i = 0
        foreach ($a in $validAdmins) {
            $i++
            $key = if ($a.comment) { "$($a.comment) [$($a.steamId)]" } else { "Admin$i [$($a.steamId)]" }
            $flag = if ($a.flags -match 'z') { '@css/root' } else { '@css/generic' }
            $imm = [int]$a.immunity
            $cssEntries += "  `"$key`": {`n    `"identity`": `"$($a.steamId)`",`n    `"immunity`": $imm,`n    `"flags`": [`"$flag`"]`n  }"
        }
        $cssJson = "{`n" + ($cssEntries -join ",`n") + "`n}`n"
        [System.IO.File]::WriteAllText("$cssConfigsDir\admins.json", $cssJson, $utf8NoBom)

        # MatchZy whitelist.cfg: one SteamID per line
        $whitelistContent = (($validAdmins | ForEach-Object { $_.steamId }) -join "`n") + "`n"
        [System.IO.File]::WriteAllText("$matchzyDir\whitelist.cfg", $whitelistContent, $utf8NoBom)
    }
} else {
    Write-Warn "config.json not found at $configJsonPath -skipping admin deployment."
}

Write-Host ""
Write-Info "Config deployment complete!"
Write-Host "  Server: $ServerDir"
if ($backupDir) { Write-Host "  Backup: $backupDir" }
Write-Host ""
