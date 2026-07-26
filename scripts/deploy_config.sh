#!/bin/bash
# =============================================================================
# Deploy Configs - Copy repo configs to CS2 server paths
# =============================================================================
# Usage: bash scripts/deploy_config.sh [server_dir]
# =============================================================================

set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SERVER_DIR="${1:-${CS2_SERVER_DIR:-$HOME/cs2-server}}"
CSGO_DIR="$SERVER_DIR/game/csgo"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

info()  { echo -e "${GREEN}[INFO]${NC} $1"; }
warn()  { echo -e "${YELLOW}[WARN]${NC} $1"; }
error() { echo -e "${RED}[ERROR]${NC} $1"; exit 1; }

# Verify server directory exists
if [[ ! -d "$CSGO_DIR" ]]; then
    error "CS2 server not found at $SERVER_DIR (no game/csgo directory)"
fi

# Backup existing configs (BACKUP_DIR stays empty when there was nothing to
# back up, so the summary line at the bottom prints "none" truthfully)
BACKUP_DIR=""
if ls "$CSGO_DIR/cfg/"*.cfg &>/dev/null; then
    BACKUP_DIR="$CSGO_DIR/cfg/backup_$(date +%Y%m%d_%H%M%S)"
    info "Backing up existing configs to $BACKUP_DIR..."
    mkdir -p "$BACKUP_DIR"
    cp "$CSGO_DIR/cfg/"*.cfg "$BACKUP_DIR/" 2>/dev/null || true
fi

# Deploy .cfg files
info "Deploying .cfg files to $CSGO_DIR/cfg/..."
cp "$REPO_DIR/cfg/"*.cfg "$CSGO_DIR/cfg/"

# Deploy get5 match configs
# MatchZy reads from <csgo>/get5/ (not <csgo>/cfg/get5/), matching the path
# passed to `matchzy_loadmatch get5/<file>.json`.
info "Deploying get5 match configs to $CSGO_DIR/get5/..."
mkdir -p "$CSGO_DIR/get5"
# get5/*.json is user data (gitignored) — a fresh clone has none, and the
# unmatched glob would make cp fail and abort the script under `set -e`.
if compgen -G "$REPO_DIR/get5/*.json" > /dev/null; then
    cp "$REPO_DIR/get5/"*.json "$CSGO_DIR/get5/"
else
    info "No match configs in $REPO_DIR/get5/ yet — skipping."
fi

# Deploy get5 plugin config
info "Deploying get5 plugin config..."
mkdir -p "$CSGO_DIR/addons/sourcemod/get5"
cp "$REPO_DIR/addons/sourcemod/get5/get5.cfg" "$CSGO_DIR/addons/sourcemod/get5/"

# Deploy SourceMod configs (only if not already customized)
if [[ ! -f "$CSGO_DIR/addons/sourcemod/configs/admins_simple.ini" ]] || \
   grep -q "CHANGE ME" "$CSGO_DIR/addons/sourcemod/configs/admins_simple.ini" 2>/dev/null; then
    mkdir -p "$CSGO_DIR/addons/sourcemod/configs"
    # admins_simple.ini is generated from config.json (gitignored) — it only
    # exists in the repo after an earlier deploy/generation has run.
    if [[ -f "$REPO_DIR/addons/sourcemod/configs/admins_simple.ini" ]]; then
        info "Deploying SourceMod admin config..."
        cp "$REPO_DIR/addons/sourcemod/configs/admins_simple.ini" "$CSGO_DIR/addons/sourcemod/configs/"
    fi
    if [[ -f "$REPO_DIR/addons/sourcemod/configs/core.cfg" ]]; then
        cp "$REPO_DIR/addons/sourcemod/configs/core.cfg" "$CSGO_DIR/addons/sourcemod/configs/"
    fi
else
    warn "Skipping admins_simple.ini (already customized). Update manually if needed."
fi

# Deploy Metamod config
if [[ -d "$CSGO_DIR/addons/metamod" ]]; then
    info "Deploying Metamod config..."
    cp "$REPO_DIR/addons/metamod/metaplugins.ini" "$CSGO_DIR/addons/metamod/"
fi

# Create directories for demos and logs
mkdir -p "$CSGO_DIR/demos"
mkdir -p "$CSGO_DIR/logs"
mkdir -p "$CSGO_DIR/addons/sourcemod/get5/backup"

# Deploy admins from config.json → MatchZy + CounterStrikeSharp
# config.json `admins` is the source of truth; runtime admin files are regenerated.
CONFIG_JSON="$REPO_DIR/config.json"
if [[ -f "$CONFIG_JSON" ]]; then
    if ! command -v jq &>/dev/null; then
        warn "jq not installed — cannot deploy admins from config.json. Install jq to enable."
    else
        VALID_COUNT=$(jq '[.admins[] | select(.steamId // "" | test("^7656119[89][0-9]{9}$"))] | length' "$CONFIG_JSON")
        if [[ "$VALID_COUNT" -eq 0 ]]; then
            warn "No valid SteamID64 entries in config.json admins — skipping admin deployment."
        else
            info "Deploying $VALID_COUNT admin(s) from config.json..."
            mkdir -p "$CSGO_DIR/cfg/MatchZy"
            mkdir -p "$CSGO_DIR/addons/counterstrikesharp/configs"

            # MatchZy admins.json: { "<steamid64>": "<css-flag>" }
            jq '[.admins[] | select(.steamId // "" | test("^7656119[89][0-9]{9}$"))]
                | map({ (.steamId): (if (.flags // "" | test("z")) then "@css/root" else "@css/generic" end) })
                | add' "$CONFIG_JSON" > "$CSGO_DIR/cfg/MatchZy/admins.json"

            # CounterStrikeSharp admins.json: { "<name>": { identity, immunity, flags } }
            jq '[.admins[] | select(.steamId // "" | test("^7656119[89][0-9]{9}$"))]
                | to_entries
                | map({
                    ((.value.comment // ("Admin" + ((.key + 1) | tostring))) + " [" + .value.steamId + "]"): {
                        identity: .value.steamId,
                        immunity: (.value.immunity // 0),
                        flags: [ if (.value.flags // "" | test("z")) then "@css/root" else "@css/generic" end ]
                    }
                })
                | add' "$CONFIG_JSON" > "$CSGO_DIR/addons/counterstrikesharp/configs/admins.json"

            # MatchZy whitelist.cfg: one SteamID per line
            jq -r '.admins[] | select(.steamId // "" | test("^7656119[89][0-9]{9}$")) | .steamId' \
                "$CONFIG_JSON" > "$CSGO_DIR/cfg/MatchZy/whitelist.cfg"
        fi
    fi
else
    warn "config.json not found at $CONFIG_JSON — skipping admin deployment."
fi

echo ""
info "Config deployment complete!"
echo "  Server: $SERVER_DIR"
echo "  Backup: ${BACKUP_DIR:-none}"
echo ""
