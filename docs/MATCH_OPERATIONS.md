# Match Operations Guide

Complete guide for running tournament matches with get5.

## Creating a Match Config

Copy a template and edit it:
```bash
cp get5/match_bo3.json get5/playoffs_match1.json
```

### Required fields to update:
- `matchid` - Unique ID (e.g., "playoffs_match1", "group_a_round1")
- `team1.name` / `team2.name` - Team names
- `team1.players` / `team2.players` - SteamID64 -> player name mappings
- `team1.coaches` / `team2.coaches` - Coach SteamID64s (optional)

### Match format options:
| Format | `num_maps` | Template |
|--------|-----------|----------|
| Bo1 | 1 | `match_bo1.json` |
| Bo3 | 3 | `match_bo3.json` |
| Bo5 | 5 | `match_bo5.json` |
| Wingman | 1 | `match_wingman_bo1.json` |

## Loading a Match

```
rcon get5_loadmatch get5/playoffs_match1.json
```

Or load from a URL:
```
rcon get5_loadmatch_url "https://your-api.com/match/123"
```

## Veto Process

Get5 handles the veto automatically. The process depends on the format:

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
3. Team1 picks a map (map 1)
4. Team2 picks a map (map 2)
5. Team1 bans a map
6. Team2 bans a map
7. Remaining map is decider (map 3)

### Bo5 (7-map pool)
1. Team1 bans a map
2. Team2 bans a map
3. Team1 picks a map (map 1)
4. Team2 picks a map (map 2)
5. Team1 picks a map (map 3)
6. Team2 picks a map (map 4)
7. Remaining map is decider (map 5)

Players ban/pick using the in-game menu that get5 displays.

## Knife Round

After the veto, each map begins with a knife round:
1. Players spawn with knives only (no weapons, no bomb)
2. One round is played
3. The winning team votes:
   - `!stay` - Keep current sides
   - `!swap` - Switch sides
4. Match goes live after the vote

## Pausing

### Tactical Timeout (players)
- `!tac` or `!pause` - Request a tactical timeout (30 seconds)
- Each team gets 4 tactical timeouts per map
- `!unpause` - Both teams must unpause to resume

### Technical Pause (admin)
- `!tech` - Request a technical pause (needs admin approval)
- No time limit - admin decides when to resume
- Admin force-unpause: `rcon exec forceunpause`

### Admin Controls
```
rcon get5_pause              // Force pause
rcon mp_unpause_match 1      // Force unpause
rcon exec forceunpause       // Same as above, via config
```

## Round Restore (Backup System)

Get5 creates automatic backups after every round.

### List available backups:
```
rcon get5_listbackups
```

### Restore a round:
```
rcon get5_loadbackup get5_backup_bo3_001_map0_round15.cfg
```
Both teams must `!ready` after a restore to resume.

### Using !stop (player-initiated restore):
If both teams agree by typing `!stop`, the previous round is restored. This is useful for technical issues mid-round.

## Ending/Canceling a Match

```
rcon get5_endmatch           // End the match immediately (no winner declared)
rcon get5_forfeit team1      // Team1 forfeits (if enabled)
rcon get5_forfeit team2      // Team2 forfeits (if enabled)
```

## Player Management Mid-Match

### Add a player (substitute):
```
rcon get5_addplayer <steamid64> team1 "PlayerName"
rcon get5_addplayer <steamid64> team2 "PlayerName"
```

### Remove a player:
```
rcon get5_removeplayer <steamid64>
```

### Add a coach:
```
rcon get5_addcoach <steamid64> team1 "CoachName"
```

## Demo Files

Demos are automatically recorded to:
```
demos/{MATCHID}_map{N}_{TEAM1}_vs_{TEAM2}_{DATE}_{TIME}.dem
```

Example: `demos/bo3_001_map0_TeamAlpha_vs_TeamBravo_20260406_153000.dem`

## Match Stats

Stats are saved as JSON to:
```
logs/{MATCHID}_map{N}_stats.json
```

These include per-player kill/death/assist/damage stats for each round.

## Webhooks (Advanced)

Configure in `get5.cfg` to send real-time match events to an external API:
```
get5_remote_log_url "https://your-api.com/get5/events"
get5_remote_log_header_key "Authorization"
get5_remote_log_header_value "Bearer YOUR_API_KEY"
```

Events include: series start, map start, round end, map end, series end, and more.
