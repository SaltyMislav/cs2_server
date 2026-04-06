# Admin Commands Reference

Quick reference for tournament server administration.

## Get5 Commands

### Match Management
| Command | Description |
|---------|-------------|
| `get5_loadmatch <file>` | Load a match config from file |
| `get5_loadmatch_url <url>` | Load a match config from URL |
| `get5_endmatch` | End the current match |
| `get5_status` | Show current match status |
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

| Command | Description |
|---------|-------------|
| `!ready` / `.ready` | Mark team as ready |
| `!unready` | Mark team as not ready |
| `!pause` / `!tac` | Request tactical timeout |
| `!tech` | Request technical pause |
| `!unpause` | Unpause (both teams needed) |
| `!stay` | Keep current side (after knife) |
| `!swap` | Switch sides (after knife) |
| `!stop` | Request round restore (both teams needed) |

## RCON Essentials

Connect to RCON first:
```
rcon_password "your_password"
```

| Command | Description |
|---------|-------------|
| `rcon status` | Show connected players |
| `rcon changelevel <map>` | Change map |
| `rcon kick <name>` | Kick a player |
| `rcon say <message>` | Send server message |
| `rcon exec <file>` | Execute a config file |
| `rcon mp_restartgame 1` | Restart the current round |

## SourceMod Admin Commands

Requires admin flags set in `admins_simple.ini`.

| Command | Description | Flag |
|---------|-------------|------|
| `sm_kick <name> [reason]` | Kick with reason | c |
| `sm_ban <name> <minutes> [reason]` | Ban player | d |
| `sm_unban <steamid>` | Unban player | e |
| `sm_map <mapname>` | Change map | g |
| `sm_rcon <command>` | Execute RCON command | m |
| `sm_who` | List connected players with SteamIDs | b |
| `sm_admin` | Open admin menu | b |

## Config Execution

| Command | Description |
|---------|-------------|
| `rcon exec server.cfg` | Reload base server config |
| `rcon exec live.cfg` | Force match-live settings |
| `rcon exec warmup.cfg` | Force warmup settings |
| `rcon exec practice.cfg` | Enable practice mode |
| `rcon exec forceunpause` | Force unpause match |

## GOTV Commands

| Command | Description |
|---------|-------------|
| `tv_status` | Show GOTV status |
| `tv_record <filename>` | Manual demo recording |
| `tv_stoprecord` | Stop manual recording |
| `tv_clients` | List connected GOTV clients |
| `tv_delay <seconds>` | Change broadcast delay |

## Useful Diagnostic Commands

```
rcon status                    // Players, map, tickrate
rcon net_status                // Network info
rcon plugin_print              // Loaded Metamod plugins
rcon sm plugins list           // Loaded SourceMod plugins
rcon meta list                 // Metamod plugin list
rcon get5_status               // Current match state
```
