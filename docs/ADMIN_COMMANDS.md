# Admin Commands Reference

Quick reference for tournament server administration. Commands can be run from the **Dashboard RCON console**, in-game console, or server terminal.

## Dashboard Quick Commands

The **RCON** page in the dashboard includes one-click buttons for common commands:

| Button | Command | Description |
|--------|---------|-------------|
| status | `status` | Show connected players, map, tickrate |
| get5_status | `get5_status` | Current match state |
| listbackups | `get5_listbackups` | List round backups |
| endmatch | `get5_endmatch` | End the current match |
| forceready | `get5_forceready` | Force all teams to ready up |
| unpause | `mp_unpause_match 1` | Force unpause |
| tv_status | `tv_status` | GOTV status |
| bot_kick | `bot_kick` | Remove all bots |
| practice | `exec practice.cfg` | Enable practice mode |
| dust2 | `changelevel de_dust2` | Switch to Dust 2 |

## MatchZy / Get5 Commands

### Match Management
| Command | Description |
|---------|-------------|
| `matchzy_loadmatch <file>` | Load a match config from file |
| `matchzy_loadmatch_url <url>` | Load a match config from URL |
| `get5_endmatch` | End the current match |
| `get5_status` | Show current match status (JSON) |
| `get5_forceready` | Force all teams to ready up |

### Player Management
| Command | Description |
|---------|-------------|
| `get5_addplayer <steamid> <team> "name"` | Add player to team (team1/team2) |
| `get5_removeplayer <steamid>` | Remove player from match |
| `get5_addcoach <steamid> <team> "name"` | Add coach to team |

### Backup / Restore
| Command | Description |
|---------|-------------|
| `get5_listbackups` | List all round backups |
| `get5_loadbackup <file>` | Restore from a backup file |

### Pause Controls
| Command | Description |
|---------|-------------|
| `get5_pause` | Force pause the match |
| `mp_unpause_match 1` | Force unpause the match |

## Player Chat Commands

These commands are typed by players in the in-game chat:

| Command | Description |
|---------|-------------|
| `!ready` / `.ready` | Mark team as ready |
| `!unready` | Mark team as not ready |
| `!pause` / `!tac` | Request tactical timeout (30s, max 4 per team) |
| `!tech` | Request technical pause (admin approval needed) |
| `!unpause` | Unpause (both teams must agree) |
| `!stay` | Keep current side (after knife round win) |
| `!swap` | Switch sides (after knife round win) |
| `!stop` | Request round restore (both teams must agree) |

## RCON Essentials

### Connecting to RCON

**From Dashboard:** Go to RCON page > select Server tab > click Connect

**From in-game console:**
```
rcon_password "your_password"
```

Ports are configured in `config.json` under `instances`.

### Common Commands
| Command | Description |
|---------|-------------|
| `rcon status` | Show connected players, map, tickrate |
| `rcon changelevel <map>` | Change map (e.g., `changelevel de_inferno`) |
| `rcon kick <name>` | Kick a player |
| `rcon say <message>` | Send server-wide message |
| `rcon exec <file>` | Execute a config file |
| `rcon mp_restartgame 1` | Restart the current round |

## SourceMod Admin Commands

Requires admin flags set in `config.json` under `admins` (auto-generates `admins_simple.ini` on server start).

| Command | Description | Flag |
|---------|-------------|------|
| `sm_kick <name> [reason]` | Kick with reason | c |
| `sm_ban <name> <minutes> [reason]` | Ban player | d |
| `sm_unban <steamid>` | Unban player | e |
| `sm_map <mapname>` | Change map | g |
| `sm_rcon <command>` | Execute RCON command | m |
| `sm_who` | List connected players with SteamIDs | b |
| `sm_admin` | Open admin menu | b |

### Admin Flag Reference
```
a - Reserved              j - Chat commands
b - Generic admin         k - Vote commands
c - Kick players          l - Password (reserved)
d - Ban players           m - RCON commands
e - Unban players         n - sv_cheats access
f - Slay players          o-t - Custom flags
g - Change map            z - Root (all permissions)
h - Change cvars
i - Execute configs
```

### Admin Roles (configured in config.json)

| Role | Flags | Immunity | Permissions |
|------|-------|----------|-------------|
| Head Admin | `z` | 99 | Full root access |
| Match Admin | `bcdghi` | 50 | Kick, ban, change map, change cvars, exec configs |
| Observer | `g` | 10 | Change map only (camera operators) |

## Config Execution

| Command | Description |
|---------|-------------|
| `rcon exec server.cfg` | Reload base server config |
| `rcon exec live.cfg` | Force match-live settings |
| `rcon exec warmup.cfg` | Force warmup settings |
| `rcon exec practice.cfg` | Enable practice mode (WARNING: enables sv_cheats) |
| `rcon exec forceunpause` | Force unpause match |
| `rcon exec gamemode_competitive.cfg` | Reload competitive ruleset |
| `rcon exec overtime.cfg` | Apply overtime settings |

## GOTV Commands

| Command | Description |
|---------|-------------|
| `tv_status` | Show GOTV status (enabled, delay, clients) |
| `tv_record <filename>` | Start manual demo recording |
| `tv_stoprecord` | Stop manual recording |
| `tv_clients` | List connected GOTV spectators |
| `tv_delay <seconds>` | Change broadcast delay |

GOTV ports are configured per instance in `config.json` under `instances.X.tvPort`.

## Useful Diagnostic Commands

```
rcon status                    // Players, map, tickrate
rcon net_status                // Network info
rcon plugin_print              // Loaded Metamod plugins
rcon sm plugins list           // Loaded SourceMod plugins
rcon meta list                 // Metamod plugin list
rcon get5_status               // Current match state (JSON)
```

## Dashboard-Specific Operations

These operations are only available through the Electron dashboard:

| Page | Action |
|------|--------|
| **Servers** | Start/stop either server instance, view CPU/memory usage |
| **Servers** | Start Both / Stop Both buttons |
| **Matches** | Create match configs via UI form (no JSON editing) |
| **Matches** | One-click load config onto Server 1 or Server 2 |
| **Scoreboard** | Live score display, webhook event feed |
| **Stats** | Browse and view player stats from completed matches |
| **Logs** | Real-time log viewer for either server |
| **Demos** | Browse/delete demos, open folder in Explorer |
| **Webhooks** | Start/stop local webhook receiver, configure external webhook |
| **Setup** | Environment health checks with one-click fixes, install/update CS2 + plugins, check for dashboard updates |
| **Settings** | View/edit settings from config.json, export/import config + team library, open data folder |
