# CS2 Tournament Server

Professional Counter-Strike 2 dedicated server configuration for competitive tournaments. Uses [get5](https://github.com/splewis/get5) for match management with ESL/BLAST/PGL standard settings.

## Features

- **Match formats**: Bo1, Bo3, Bo5, and Wingman (2v2)
- **Knife round**: Side selection with `!stay` / `!swap` voting
- **Map veto**: Automated veto system via get5
- **Pause system**: Tactical timeouts (4 per team, 30s) + admin technical pauses
- **Round backups**: Automatic backups with restore capability
- **Demo recording**: Auto-record with structured naming convention
- **Overtime**: MR3 with $16,000 start money
- **Practice mode**: Grenade trajectories, infinite ammo, noclip
- **GOTV**: 90-second delay, 128 spectator slots, auto-record
- **Coach support**: Dedicated coach slots per team
- **Damage reports**: Per-round damage summary in chat
- **Webhook support**: Send match events to external APIs

## Quick Start

```bash
# 1. Clone the repo
git clone <your-repo-url> cs2-tournament
cd cs2-tournament

# 2. Install everything (Linux)
bash scripts/install.sh

# 3. Configure your server
#    Edit cfg/server.cfg - set hostname and rcon_password
#    Edit addons/sourcemod/configs/admins_simple.ini - add your SteamID

# 4. Start the server
bash scripts/start_server.sh

# 5. Load a match (via RCON)
rcon get5_loadmatch get5/match_bo3.json
```

See [docs/QUICK_START.md](docs/QUICK_START.md) for detailed setup instructions.

## Directory Structure

```
cfg/                    Server config files (.cfg)
  server.cfg            Base server settings (exec'd on start)
  gamemode_competitive  Tournament competitive ruleset
  warmup.cfg            Warmup phase settings
  knife.cfg             Knife round settings
  live.cfg              Match-live transition
  overtime.cfg          Overtime rules
  practice.cfg          Practice/scrim mode
  gotv.cfg              GOTV broadcast settings

get5/                   Match configuration templates (.json)
  match_bo1.json        Best of 1 template
  match_bo3.json        Best of 3 template
  match_bo5.json        Best of 5 template

addons/                 Plugin configs
  sourcemod/get5/       get5 plugin settings
  sourcemod/configs/    Admin whitelist, SourceMod core

scripts/                Installation and management scripts
docs/                   Documentation
```

## Tournament Settings

| Setting | Value | Standard |
|---------|-------|----------|
| Round time | 1:55 | ESL/BLAST/PGL |
| Freeze time | 20s | ESL/BLAST/PGL |
| Bomb timer | 40s | ESL/BLAST/PGL |
| Max rounds | MR12 (24 total) | Universal |
| Overtime | MR3, $16,000 | Universal |
| Tactical timeouts | 4 per team, 30s | ESL |
| GOTV delay | 90s | Anti-ghosting |
| Coach slots | 1 per team | Universal |

## Match Operations

### Loading a match
```
rcon get5_loadmatch get5/match_bo3.json
```

### Pausing
- Players: `!pause` / `!unpause`
- Tactical timeout: `!tac`
- Technical pause (admin): `!tech`

### Round restore
```
rcon get5_listbackups
rcon get5_loadbackup <filename>
```

See [docs/MATCH_OPERATIONS.md](docs/MATCH_OPERATIONS.md) for the full guide.

## Documentation

- [Quick Start Guide](docs/QUICK_START.md) - 5-minute setup
- [Match Operations](docs/MATCH_OPERATIONS.md) - Running tournament matches
- [Admin Commands](docs/ADMIN_COMMANDS.md) - Command reference
- [Network Settings](docs/NETWORK_SETTINGS.md) - Rate tuning guide
- [GOTV Guide](docs/GOTV_GUIDE.md) - Spectator broadcasting

## Requirements

- Linux server (Ubuntu 22.04+ / Debian 12+ recommended)
- 2+ CPU cores, 4GB+ RAM, 50GB+ disk
- SteamCMD (installed by `install.sh`)
- [Metamod:Source](https://www.metamodsource.net/)
- [SourceMod](https://www.sourcemod.net/)
- [get5](https://github.com/splewis/get5)

## License

MIT License - see [LICENSE](LICENSE)

## Credits

- [get5](https://github.com/splewis/get5) - Match management plugin
- [SourceMod](https://www.sourcemod.net/) - Scripting platform
- [Metamod:Source](https://www.metamodsource.net/) - Plugin loader
- [Valve](https://www.counter-strike.net/) - Counter-Strike 2
