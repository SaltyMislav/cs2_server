# Quick Start Guide

Get a CS2 tournament server running in 5 minutes.

## Prerequisites

- Linux server (Ubuntu 22.04+ or Debian 12+)
- Non-root user with sudo access
- 50GB+ free disk space
- Ports open: 27015/udp (game), 27020/udp (GOTV)

## Step 1: Clone the Repository

```bash
git clone <your-repo-url> cs2-tournament
cd cs2-tournament
```

## Step 2: Run the Installer

```bash
bash scripts/install.sh
```

This installs SteamCMD, CS2 dedicated server (~35GB), Metamod:Source, SourceMod, and get5. First run takes 15-30 minutes depending on your connection.

You can customize install paths with environment variables:
```bash
CS2_SERVER_DIR=/opt/cs2 STEAMCMD_DIR=/opt/steamcmd bash scripts/install.sh
```

## Step 3: Configure Your Server

### Set server name and RCON password
Edit `cfg/server.cfg`:
```
hostname "Your Tournament Server Name"
rcon_password "your_secure_password_here"
sv_password ""       // Set for private server, empty for public
```

Then redeploy:
```bash
bash scripts/deploy_config.sh
```

### Add yourself as admin
Edit `addons/sourcemod/configs/admins_simple.ini`:
```
"76561198XXXXXXXXX" "99:z"    // Your SteamID64 - find it at steamid.io
```

## Step 4: Start the Server

```bash
bash scripts/start_server.sh
```

Or with a specific map:
```bash
bash scripts/start_server.sh de_inferno
```

## Step 5: Load a Match

Connect to the server and use RCON:

```
rcon_password "your_password"
rcon get5_loadmatch get5/match_bo3.json
```

Or from the server console directly:
```
get5_loadmatch get5/match_bo3.json
```

## Step 6: Create Your Own Match Config

1. Copy a template: `cp get5/match_bo3.json get5/my_match.json`
2. Edit `my_match.json`:
   - Set `matchid` to a unique identifier
   - Replace team names, tags, and flags
   - Replace SteamID64s with real player IDs
   - Add coach SteamID64s if applicable
3. Deploy: `bash scripts/deploy_config.sh`
4. Load: `rcon get5_loadmatch get5/my_match.json`

## What Happens During a Match

1. **Warmup** - Players join and type `!ready`
2. **Knife round** - Winner types `!stay` or `!swap` to pick side
3. **Match live** - Competitive play begins (MR12)
4. **Half time** - Teams switch sides automatically
5. **Overtime** - If tied 12-12, MR3 with $16K (repeats until winner)
6. **Match end** - Stats saved, demo recorded

## Troubleshooting

**Server won't start**: Check that ports 27015 and 27020 are not in use. Check firewall rules.

**get5 not loading**: Verify Metamod is in gameinfo.gi. Run `meta list` in server console - you should see SourceMod.

**Players can't connect**: Ensure `sv_password` matches what players are using. Check that SteamIDs in the match config are correct (SteamID64 format).

**GOTV not working**: Verify `tv_enable 1` is set and port 27020 is open.

See [MATCH_OPERATIONS.md](MATCH_OPERATIONS.md) for advanced usage.
