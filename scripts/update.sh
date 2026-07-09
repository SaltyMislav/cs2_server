#!/bin/bash
# =============================================================================
# Update CS2 Server + Plugins
# =============================================================================
# Updates the CS2 dedicated server and reinstalls plugins.
# Backs up existing configs before overwriting.
# =============================================================================

set -euo pipefail

STEAMCMD_DIR="${STEAMCMD_DIR:-$HOME/steamcmd}"
SERVER_DIR="${CS2_SERVER_DIR:-$HOME/cs2-server}"
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

info()  { echo -e "${GREEN}[INFO]${NC} $1"; }
warn()  { echo -e "${YELLOW}[WARN]${NC} $1"; }
error() { echo -e "${RED}[ERROR]${NC} $1"; exit 1; }

# Check SteamCMD exists
if [[ ! -f "$STEAMCMD_DIR/steamcmd.sh" ]]; then
    error "SteamCMD not found. Run scripts/install.sh first."
fi

# =============================================================================
# Update CS2 Server
# =============================================================================
info "Updating CS2 Dedicated Server..."
"$STEAMCMD_DIR/steamcmd.sh" \
    +force_install_dir "$SERVER_DIR" \
    +login anonymous \
    +app_update 730 validate \
    +quit

info "CS2 server updated."

# =============================================================================
# Re-add Metamod to gameinfo.gi
# =============================================================================
# CS2 updates overwrite gameinfo.gi; without the entry MatchZy silently
# does not load.
GAMEINFO="$SERVER_DIR/game/csgo/gameinfo.gi"
if [[ -f "$GAMEINFO" ]]; then
    if ! grep -q "metamod" "$GAMEINFO"; then
        info "Re-adding Metamod to gameinfo.gi (the CS2 update removed it)..."
        sed -i 's/\(SearchPaths\s*{\)/\1\n\t\t\tGame\tcsgo\/addons\/metamod/' "$GAMEINFO"
        info "Metamod entry restored."
    else
        info "Metamod entry intact in gameinfo.gi."
    fi
else
    warn "gameinfo.gi not found at $GAMEINFO — verify the server directory."
fi

# =============================================================================
# Re-deploy Configs
# =============================================================================
info "Re-deploying tournament configs..."
bash "$REPO_DIR/scripts/deploy_config.sh" "$SERVER_DIR"

# =============================================================================
# Summary
# =============================================================================
echo ""
info "Update complete!"
echo ""
echo "  To update plugins (Metamod/SourceMod/get5), edit version"
echo "  numbers in scripts/install.sh and re-run it."
echo ""
echo "  Restart your server to apply changes."
echo ""
