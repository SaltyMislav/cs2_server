# Match Operations Guide

Complete guide for running tournament matches with MatchZy. Covers both dashboard and command-line workflows.

## Creating a Match Config

### Method 1: Dashboard UI (Recommended)

1. Open the dashboard (launch the installed app, or `cd dashboard && npm start` from source)
2. Go to **Matches** > **Create New** tab
3. Fill in:
   - **Match ID** - Unique identifier (e.g., `playoffs_match1`)
   - **Format** - Bo1, Bo3, or Bo5
   - **Side Selection** - Knife round (default), Standard, or No Knife
   - **Map Pool** - Check/uncheck maps
   - **Team 1** - Name, tag, country code, 5 player SteamID64s, optional coach
   - **Team 2** - Same as above
4. Click **Save Config** (saves to `get5/` directory)

> **Note:** Match configs in `get5/` are gitignored and exist only on your machine. For installed builds they live in `%APPDATA%\cs2-tournament-dashboard\get5\`; for source runs, in the repo's `get5/` folder.

> **Tip:** Save both teams to the **Team Library** first (Matches page) — then building a match is just picking Team 1 and Team 2 from the library instead of re-entering SteamIDs each time.

### Method 2: Create Manually

Create a JSON file in the `get5/` folder following this structure:

```json
{
  "matchid": "playoffs_match1",
  "num_maps": 3,
  "clinch_series": true,
  "players_per_team": 5,
  "coaches_per_team": 1,
  "skip_veto": false,
  "veto_first": "team1",
  "side_type": "knife",
  "map_pool": ["de_ancient", "de_anubis", "de_dust2", "de_inferno", "de_mirage", "de_nuke", "de_overpass"],
  "team1": {
    "name": "Team Alpha",
    "tag": "ALPHA",
    "flag": "US",
    "players": { "76561198XXXXXXXXX": "Player1" },
    "coaches": { "76561198XXXXXXXXX": "Coach1" }
  },
  "team2": {
    "name": "Team Bravo",
    "tag": "BRAVO",
    "flag": "EU",
    "players": { "76561198XXXXXXXXX": "Player1" },
    "coaches": {}
  }
}
```

### Match Format Options

| Format | `num_maps` | Veto |
|--------|-----------|------|
| Bo1 | 1 | 6 bans, last map played |
| Bo3 | 3 | 2 bans, 2 picks, 2 bans, decider |
| Bo5 | 5 | 2 bans, 4 picks, decider |
| Wingman | 1 | 2v2 format |

## Loading a Match

### From Dashboard
- **Matches** page > click **Load S1** or **Load S2** next to any config
- Or use **Save & Load on Server 1/2** when creating a new config

### From Dashboard RCON Console
1. Go to **RCON** page
2. Select server tab (Server 1 or Server 2)
3. Click **Connect**
4. Type: `matchzy_loadmatch get5/playoffs_match1.json`

### From In-Game Console
```
rcon_password "your_password"
rcon matchzy_loadmatch get5/playoffs_match1.json
```

### From URL
```
rcon matchzy_loadmatch_url "https://your-api.com/match/123"
```

## Veto Process

MatchZy handles the veto automatically in-game. Players ban/pick using the menu displayed.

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

## Round Restore / Round Replay (Backup System)

MatchZy saves a backup after **every round** of a live match to
`game/csgo/MatchZyDataBackup/matchzy_{matchid}_{mapnumber}_round{NN}.json`.
Each backup carries the full match state (teams, sides, scores, map, economy),
so any past round — of the current match or an earlier one — can be replayed.

### Replay Any Past Round (Dashboard)

Go to **Demos** page > **Round Replay** card. Backups are grouped by match;
pick a round from the dropdown and click **Restore on S1** / **Restore on S2**.
The server rewinds to the start of that round (changing map if needed) and
pauses; both teams `!unpause` (or an admin force-unpauses) to resume.

### Restore a Round of the Live Match

**Dashboard:** Servers page > match panel > enter round number > **Restore Round**

**RCON:**
```
rcon css_restore 15
```

### Restore via RCON (any match)
```
rcon matchzy_listbackups [matchid]
rcon matchzy_loadbackup matchzy_1752192000_0_round15.json
```

### Using !stop (Player-Initiated Restore)
If both teams agree by typing `!stop`, the current round is restored. Useful for technical issues mid-round. (Disabled by default — `matchzy_stop_command_available` in `cfg/MatchZy/config.cfg`.)

## End-of-Round Damage Report

MatchZy prints a Faceit-style damage report in chat at the end of every round
of a live match (enabled via `matchzy_enable_damage_report` in
`cfg/MatchZy/config.cfg`). Each player sees one line per enemy:

```
To: [87 / 3 hits] From: [45 / 2 hits] - PlayerName - (32 hp)
```

damage you dealt / your hits, damage taken / hits taken, and the enemy's remaining HP.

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

MatchZy records a demo automatically when a match goes live and stops it when
the map ends. Files are named:
```
demos/serverN/{TIME}_{MATCH_ID}_{MAP}_{TEAM1}_vs_{TEAM2}.dem
```
The dashboard points MatchZy at `demos/server1/` or `demos/server2/` when it
loads a match; matches loaded outside the dashboard fall back to MatchZy's
default `game/csgo/MatchZy/` folder.

> `tv_autorecord` must stay **0** (see `cfg/gotv.cfg`): the engine's autorecord
> grabs the GOTV recorder before MatchZy can, MatchZy's `tv_record` then fails,
> and no match demo is saved.

### Browsing Demos
- **Dashboard:** Go to **Demos** page, select Server 1 or Server 2 tab
  (also lists demos found in the fallback `MatchZy/` and legacy `replays/` folders)
- **File system:** Check `<server_dir>/game/csgo/demos/server1/` and `server2/`
- **Dashboard:** Click **Open Folder** to open the demos directory in Explorer

> **Note:** Demo files are gitignored. They exist only on your server.

## Match Stats

Stats are saved as JSON after each map.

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
1. **RCON polling** - Runs `get5_status` periodically (connects automatically)
2. **Webhook events** - Receives real-time events from MatchZy's get5-compatible event system

### Webhook Events Are Wired Automatically
Loading a match from the dashboard does all of this for you:
1. Starts the local event receiver (port from `config.json` under `webhook.port`)
2. Sets `matchzy_remote_log_url` on the server over RCON so MatchZy posts events to the dashboard

Nothing to configure. The **Webhooks** page shows the live event feed, lets you
toggle auto-start on launch, and can forward selected events to an external
URL — a **Discord webhook** gets formatted score embeds; any other endpoint
receives the raw event JSON.

If you load matches from outside the dashboard, point MatchZy at the receiver
yourself (RCON or server console):
```
matchzy_remote_log_url "http://127.0.0.1:<webhook_port>/events"
```

## Running Matches on Both Servers

You can run independent matches on Server 1 and Server 2 simultaneously:

1. **Servers** page > **Start Both**
2. **RCON** page > connect to both (switch tabs)
3. **Matches** page > Load different configs on S1 and S2
4. **Scoreboard** page > switch tabs to view either match
5. **Logs** page > switch tabs to monitor either server

Each server has its own (configured in `config.json`):
- Hostname
- RCON password
- Server password
- Game port
- GOTV port
- Demo recording
- Log files
