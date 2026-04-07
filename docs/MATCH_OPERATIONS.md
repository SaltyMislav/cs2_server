# Match Operations Guide

Complete guide for running tournament matches with get5. Covers both dashboard and command-line workflows.

## Creating a Match Config

### Method 1: Dashboard UI (Recommended)

1. Open the dashboard (`cd dashboard && npm start`)
2. Go to **Matches** > **Create New** tab
3. Fill in:
   - **Match ID** - Unique identifier (e.g., `playoffs_match1`)
   - **Format** - Bo1, Bo3, or Bo5
   - **Side Selection** - Knife round (default), Standard, or No Knife
   - **Map Pool** - Check/uncheck maps
   - **Team 1** - Name, tag, country code, 5 player SteamID64s, optional coach
   - **Team 2** - Same as above
4. Click **Save Config** (saves to `get5/` directory)

### Method 2: Copy a Template

```powershell
# Windows
copy get5\match_bo3.json get5\playoffs_match1.json

# Linux
cp get5/match_bo3.json get5/playoffs_match1.json
```

Edit the JSON file and update:
- `matchid` - Unique ID (e.g., `"playoffs_match1"`)
- `team1.name` / `team2.name` - Team names
- `team1.players` / `team2.players` - SteamID64 -> player name mappings
- `team1.coaches` / `team2.coaches` - Coach SteamID64s (optional)

Then redeploy configs:
```powershell
.\scripts\deploy_config.ps1    # Windows
bash scripts/deploy_config.sh  # Linux
```

### Match Format Options

| Format | `num_maps` | Template | Veto |
|--------|-----------|----------|------|
| Bo1 | 1 | `match_bo1.json` | 6 bans, last map played |
| Bo3 | 3 | `match_bo3.json` | 2 bans, 2 picks, 2 bans, decider |
| Bo5 | 5 | `match_bo5.json` | 2 bans, 4 picks, decider |
| Wingman | 1 | `match_wingman_bo1.json` | 2v2 format |

## Loading a Match

### From Dashboard
- **Matches** page > click **Load S1** or **Load S2** next to any config
- Or use **Save & Load on Server 1/2** when creating a new config

### From Dashboard RCON Console
1. Go to **RCON** page
2. Select server tab (Server 1 or Server 2)
3. Click **Connect**
4. Type: `get5_loadmatch get5/playoffs_match1.json`

### From In-Game Console
```
rcon_password "your_password"
rcon get5_loadmatch get5/playoffs_match1.json
```

### From URL
```
rcon get5_loadmatch_url "https://your-api.com/match/123"
```

## Veto Process

Get5 handles the veto automatically in-game. Players ban/pick using the menu get5 displays.

### Bo1 (7-map pool)
1. Team1 bans a map
2. Team2 bans a map
3. Team1 bans a map
4. Team2 bans a map
5. Team1 bans a map
6. Team2 bans a map
7. Remaining map is played

### Bo3 (7-map pool)
1. Team1 bans a map
2. Team2 bans a map
3. Team1 picks a map (played as map 1)
4. Team2 picks a map (played as map 2)
5. Team1 bans a map
6. Team2 bans a map
7. Remaining map is decider (map 3, if needed)

### Bo5 (7-map pool)
1. Team1 bans a map
2. Team2 bans a map
3. Team1 picks a map (map 1)
4. Team2 picks a map (map 2)
5. Team1 picks a map (map 3)
6. Team2 picks a map (map 4)
7. Remaining map is decider (map 5, if needed)

## Knife Round

After the veto, each map begins with a knife round (if `side_type` is set to `"knife"`):

1. Players spawn with knives only (no weapons, no bomb)
2. One round is played
3. The winning team votes:
   - `!stay` - Keep current sides
   - `!swap` - Switch sides
4. Match goes live after the vote

## Pausing

### Tactical Timeout (Players)
- `!tac` or `!pause` - Request a tactical timeout (30 seconds)
- Each team gets **4 tactical timeouts per map**
- `!unpause` - Both teams must unpause to resume

### Technical Pause (Admin)
- `!tech` - Request a technical pause (needs admin approval)
- No time limit - admin decides when to resume

### Admin Controls

**From Dashboard:** RCON page > quick commands > **unpause**

**From RCON:**
```
rcon get5_pause              // Force pause
rcon mp_unpause_match 1      // Force unpause
rcon exec forceunpause       // Same as above, via config
```

## Round Restore (Backup System)

Get5 creates automatic backups after every round.

### List Available Backups

**Dashboard:** RCON page > quick commands > **listbackups**

**RCON:**
```
rcon get5_listbackups
```

### Restore a Round
```
rcon get5_loadbackup get5_backup_bo3_001_map0_round15.cfg
```
Both teams must `!ready` after a restore to resume.

### Using !stop (Player-Initiated Restore)
If both teams agree by typing `!stop`, the previous round is restored. Useful for technical issues mid-round.

## Ending / Canceling a Match

```
rcon get5_endmatch           // End immediately (no winner declared)
rcon get5_forfeit team1      // Team1 forfeits (if enabled)
rcon get5_forfeit team2      // Team2 forfeits (if enabled)
```

## Player Management Mid-Match

### Add a Substitute
```
rcon get5_addplayer <steamid64> team1 "PlayerName"
rcon get5_addplayer <steamid64> team2 "PlayerName"
```

### Remove a Player
```
rcon get5_removeplayer <steamid64>
```

### Add a Coach
```
rcon get5_addcoach <steamid64> team1 "CoachName"
```

## Demo Files

Demos are automatically recorded with structured names:
```
demos/{MATCHID}_map{N}_{TEAM1}_vs_{TEAM2}_{DATE}_{TIME}.dem
```

Example: `demos/bo3_001_map0_TeamAlpha_vs_TeamBravo_20260406_153000.dem`

### Browsing Demos
- **Dashboard:** Go to **Demos** page, select Server 1 or Server 2 tab
- **File system:** Check `<server_dir>/game/csgo/demos/server1/` and `server2/`
- **Dashboard:** Click **Open Folder** to open the demos directory in Explorer

## Match Stats

Stats are saved as JSON after each map:
```
logs/{MATCHID}_map{N}_stats.json
```

### Viewing Stats
- **Dashboard:** Go to **Stats** page, click **View** on any stats file
- Shows per-player: Kills, Deaths, Assists, ADR, K/D ratio

## Live Scoreboard

### Dashboard Scoreboard
The **Scoreboard** page shows real-time match data:
- Current map score
- Series score (Bo3/Bo5)
- Match phase (warmup, knife, live, overtime)

It works via two methods:
1. **RCON polling** - Runs `get5_status` every 5 seconds (requires RCON connection)
2. **Webhook events** - Receives real-time events from get5 (requires webhook receiver)

### Setting Up Webhooks for Live Data
1. Go to **Webhooks** page in the dashboard
2. Click **Start Receiver** (runs on port 27080 by default)
3. Update `addons/sourcemod/get5/get5.cfg`:
   ```
   get5_remote_log_url "http://localhost:27080/events"
   ```
4. Redeploy configs and reload the server

## Running Matches on Both Servers

You can run independent matches on Server 1 and Server 2 simultaneously:

1. **Servers** page > **Start Both**
2. **RCON** page > connect to both (switch tabs)
3. **Matches** page > Load different configs on S1 and S2
4. **Scoreboard** page > switch tabs to view either match
5. **Logs** page > switch tabs to monitor either server

Each server has its own:
- Hostname (configured in dashboard Settings)
- RCON password (configured in dashboard Settings)
- Server password (configured in dashboard Settings)
- Game port (27015 / 27025)
- GOTV port (27020 / 27030)
- Demo recording
- Log files
