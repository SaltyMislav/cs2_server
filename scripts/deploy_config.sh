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

# Backup existing configs
BACKUP_DIR="$CSGO_DIR/cfg/backup_$(date +%Y%m%d_%H%M%S)"
if ls "$CSGO_DIR/cfg/"*.cfg &>/dev/null; then
    info "Backing up existing configs to $BACKUP_DIR..."
    mkdir -p "$BACKUP_DIR"
    cp "$CSGO_DIR/cfg/"*.cfg "$BACKUP_DIR/" 2>/dev/null || true
fi

# Deploy .cfg files
info "Deploying .cfg files to $CSGO_DIR/cfg/..."
cp "$REPO_DIR/cfg/"*.cfg "$CSGO_DIR/cfg/"

# Deploy get5 match configs
info "Deploying get5 match configs to $CSGO_DIR/cfg/get5/..."
mkdir -p "$CSGO_DIR/cfg/get5"
cp "$REPO_DIR/get5/"*.json "$CSGO_DIR/cfg/get5/"

# Deploy get5 plugin config
info "Deploying get5 plugin config..."
mkdir -p "$CSGO_DIR/addons/sourcemod/get5"
cp "$REPO_DIR/addons/sourcemod/get5/get5.cfg" "$CSGO_DIR/addons/sourcemod/get5/"

# Deploy SourceMod configs (only if not already customized)
if [[ ! -f "$CSGO_DIR/addons/sourcemod/configs/admins_simple.ini" ]] || \
   grep -q "CHANGE ME" "$CSGO_DIR/addons/sourcemod/configs/admins_simple.ini" 2>/dev/null; then
    info "Deploying SourceMod admin config..."
    mkdir -p "$CSGO_DIR/addons/sourcemod/configs"
    cp "$REPO_DIR/addons/sourcemod/configs/admins_simple.ini" "$CSGO_DIR/addons/sourcemod/configs/"
    cp "$REPO_DIR/addons/sourcemod/configs/core.cfg" "$CSGO_DIR/addons/sourcemod/configs/"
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

echo ""
info "Config deployment complete!"
echo "  Server: $SERVER_DIR"
echo "  Backup: ${BACKUP_DIR:-none}"
echo ""
