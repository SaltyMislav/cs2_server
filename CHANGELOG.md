# Changelog

All notable changes to the CS2 Tournament Server dashboard and configs.

## v2.0.2

- **Server launch no longer goes through cmd.exe** — the dashboard now spawns `cs2.exe` directly with an argument array. Previously the command line was assembled as a string and re-parsed by `cmd /c start`, so a hostname, password, or tag containing `& | ^ "` could break out and run as a shell command. The server still gets its own console window; ports are also validated as numbers before reaching `netstat` lookups and the wizard's port-check regex.
- **RCON client hardened** — a malformed packet length from the server (or anything else on the RCON port) used to send the packet parser into an infinite loop and freeze the whole dashboard; it now drops the connection instead. Command bodies are sent as UTF-8 (accented names were silently mangled before), and a reconnect starts with a clean buffer.
- **Match IDs survive dashboard restarts** — the auto-incrementing match ID counter reset to the current time on every launch, so a restart could reissue an ID from the previous session and silently merge two different series into one history file and stats rollup. The last issued ID is now persisted.
- **Crash watchdog failures are visible** — a failed auto-restart was silently swallowed and never retried; it is now logged and falls back to the regular crash alert with the one-click Restart & restore.
- **Config export warns about credentials** — exporting the config bundle now shows an explicit warning that RCON/server passwords and GSLT tokens are included in plain text before the file is written.
- **Scripts fixed for fresh clones and Wingman** — `deploy_config.(sh|ps1)` no longer abort on a clean checkout (gitignored match configs and generated admin files are skipped with a message, and the backup summary is truthful); `start_server.(sh|ps1)` now honor `server.gameType`/`gameMode` from config.json instead of hardcoding Competitive 5v5, so the script path can start Wingman. The bash variant also gets per-instance default ports (previously every instance fell back to 27015 and collided), safe handling of passwords containing spaces, and a validated `CS2_INSTANCE`.
- **Smaller fixes** — the global `webhook-events.jsonl` event log rotates at 20MB instead of growing forever (appends are async now); the log viewer no longer duplicates lines when Windows fires bursty file events, and a log file vanishing mid-read can no longer crash the app; corrected stale comments claiming the webhook shared secret is "not enforced yet" (it is, with a 401); defined the missing `--bg-hover` CSS token and unified the divergent `--warning` fallback colors.

## v2.0.1

- **Fixed the auto-followed Active Duty pool showing an outdated map list** — the `mg_active` mapgroup in CS2's gamemodes.txt is no longer maintained by Valve (it still lists Train, Overpass, and Vertigo together), so the dashboard was faithfully mirroring a stale group. The pool is now derived from the parts of the file Valve does keep current — the competitive template intersected with each map's `grouptype "active"` tag — which yields the real Season 5 pool (Ancient, Anubis, Cache, Dust2, Inferno, Mirage, Nuke). Also refreshed the built-in offline fallback, the New Match form's reset/edit map lists (these now render from the resolved pool instead of a hardcoded copy), the RCON quick-map buttons, and the docs.
- **Map pool follows the selected gamemode** — choosing Wingman (2v2) in the match builder or round generator now offers CS2's Wingman rotation (from the same auto-followed sources) instead of the 5v5 Active Duty pool; switching the Format re-renders the map checkboxes accordingly. Settings → Map Pool shows both rotations; a custom list still applies to every gamemode.
- **RCON quick map buttons follow the server's running mode** — the Maps row on the RCON page is now generated from the configured pool instead of a hardcoded list, and it asks the selected server which mode it is running (`game_type`/`game_mode`): a server in Wingman gets the 2v2 rotation, anything else (or an unreachable server) gets the 5v5 pool. A label next to the row shows which pool is displayed, and the buttons re-probe on tab switch and when returning to the page.

## v2.0.0

- **Real player stats** — the Stats page now computes full stats from recorded match events (no database needed): per-map and whole-series tables with K/D/A, +/-, K/D, ADR, HS%, KAST, first kills/deaths, trade kills, multi-kills, clutches (1vX), utility damage, enemies flashed, MVPs, and HLTV-1.0 rating. Click any player for their cross-match record. CSV export included. Works for every match with live events enabled — including unfinished maps (stats as of the last completed round).
- **Input hardening** — server instance numbers are validated against the configured list everywhere they reach file paths, process control, or RCON; match filenames are whitelisted (no path traversal); demo deletion refuses anything outside the known demo folders; the event receiver now requires the per-machine shared secret on every event (anything without it gets 401), and its bind address is config-gated (`webhook.bind`, localhost by default) for future remote-server setups.

## v1.9.0

- **Map pool follows CS2's competitive pool** — the match builder and round generator now render from a configurable map pool (Settings → Map Pool). Default mode tracks the official Active Duty mapgroup automatically (read from the server's own game files when possible, otherwise from SteamDatabase's live mirror of them, with offline fallbacks), so map rotations by Valve show up without a dashboard update. Or switch to a custom list and add any maps — workshop names included.
- **Round generator** — pick teams from the library on the Matches page, choose a format and pairing mode (manual, seeded bracket, or round-robin), and one match config per pairing is generated — optionally distributed straight into server queues.
- **Match queue per server** — queue any config on any server (＋Q buttons on the Matches page, or from the generator). The Servers page shows each queue with reorder/remove controls and a Load Next button; when a series ends you get a one-click "Load next" toast, or enable auto-advance (Settings → Crash Watchdog) to load the next match unattended 20s after the series ends.
- **Start Round** — one button on the Servers page starts every server that has a queue and no match loaded, waits for each to boot, and loads its first queued match, streaming per-server progress into a console.

## v1.8.0

- **Crash watchdog** — the dashboard checks every 15 seconds that servers it started are still running. When one vanishes you get a persistent alert with a one-click **Restart & restore**: the server starts, the match that was loaded is reloaded, and the newest round backup of the crashed match is offered so play resumes where it stopped. An optional auto-restart mode (Settings → Crash Watchdog) does all of it unattended.
- **Graceful stop** — stopping a server now warns connected players, stops the GOTV recording, and asks the server to quit cleanly, only force-killing if it doesn't exit. Stopping a server that is still booting works now too (the launcher PID is tracked from the moment of spawn).
- **Match Rules card** — a managed MatchZy ruleset in Settings with ESL-style / BLAST-style / Custom presets: tactical pause count and length, knife round, roster whitelist, damage report, `!stop` command, ready count, and demo filename format. Saved to `config.json`, deployed as `cfg/MatchZy/config.cfg` + `live.cfg` on every server start, and re-exec'd live on running servers when saved.
- Fixed the Servers page status poll (netstat/tasklist every 5s) continuing to run after navigating away.

## v1.7.0

- **Match History page** — every series with live events enabled is recorded to a per-match event log and shown on the new History page: series list with map scores, a per-map round strip (CT/T colored, pause markers where they happened), the full veto sequence, links to that match's demos and round backups, and a round-by-round CSV export. In-progress matches appear alongside finished ones.
- **Typed event pipeline** — MatchZy events are now normalised by a typed dispatcher that folds them into a per-server live snapshot; the scoreboard and server cards update the moment a round ends instead of waiting for the next RCON poll.
- **Tray + single instance** — the dashboard now lives in the system tray (per-server status in the tray menu); closing the window hides it while servers, log watchers, and the event receiver keep running — only Quit actually exits. A second launch focuses the existing window instead of fighting over ports. The window also remembers its size and position.

## v1.6.0

- **Live match events, wired automatically** — loading a match now points MatchZy's event system (`matchzy_remote_log_url`) at the dashboard's local receiver and starts the receiver on demand; events also persist to `webhook-events.jsonl` and are tagged with the server they came from. Previously the receiver existed but MatchZy was never configured to send to it.
- **Discord / external forwarding** — the Webhooks page forwards selected events (series start, going live, round end, map result, series end) to any URL: Discord webhook URLs get formatted score embeds, other endpoints get raw event JSON. Includes a "Send Test Event" button.
- **Scoreboard: real rosters + team check-in** — players now come from the same SteamID64-precise source as the match builder (names with spaces no longer truncated); expected rosters from the loaded match config are shown as check-in chips with per-team ready counts and a toast when everyone is connected.
- **Production panel on server cards** — copy-paste player connect and GOTV connect strings (built from your LAN IP, ports, and password), plus GOTV delay control and `tv_status` without opening the RCON console.
- **CS2 build update detection** — the Setup page's version card now also asks Steam whether the installed CS2 server build is current (the same check behind "Your server is out of date") with a one-click update that re-patches gameinfo.gi.
- **Wizard: Play Mode step** — first-run setup now covers LAN vs Internet mode and per-server GSLT tokens, validates the webhook port, and enables live events by default.

## v1.5.0

- **Online play** — per-server GSLT tokens (`+sv_setsteamaccount`) and a LAN/Internet network-mode setting (`sv_lan`), honored by both the dashboard launcher and the start scripts. See docs/NETWORK_SETTINGS.md "Internet Play".

## v1.4.0

- **Multi-server support** — run any number of server instances from one CS2 install; add/remove servers from the dashboard, ports auto-assigned, every page renders per-instance.
- **Admins & Roles editor** — role presets (Head Admin, Match Admin, Observer, Custom) in Settings; saving regenerates all deployed admin files and live-reloads them on running servers.
- One-time config.json reset (with backup) for the new instances schema.

## v1.3.0

- **Round Replay** — new card on the Demos page lists MatchZy's automatic per-round backups grouped by match; pick any round of any past match and restore it on either server (`matchzy_loadbackup` over RCON). The server rewinds scores/economy/sides, changes map if needed, and pauses until teams `!unpause`.
- **Demo recording fixed** — `tv_autorecord` turned off in `gotv.cfg` (the engine's autorecord grabbed the GOTV recorder before MatchZy, so match demos were never saved); the dashboard now points MatchZy at `demos/server1/`/`demos/server2/` on match load, and the demo browser also scans the fallback `MatchZy/` and legacy `replays/` folders.
- **Plugin pins updated** — CounterStrikeSharp 1.0.371 (fixes the 2026-07-09 CS2 update breakage), Metamod build 1403.
- Docs: round restore/replay and demo recording guides rewritten for MatchZy (previous instructions referenced CS:GO-era get5 paths).

## v1.2.0

- **Setup page: live install progress** — CS2 installs/updates now show real download/verify progress by polling SteamCMD's appmanifest.

## v1.1.0

- **Auto-update** — NSIS installs check [GitHub Releases](https://github.com/SaltyMislav/cs2_server/releases) on launch, download new versions in the background, and offer a one-click "Restart to update". The portable exe and dev runs get a manual version check on the Setup page with a link to the releases page instead.
- **Security: HTML-escaping in the dashboard** — filenames, team/player names, hostnames, and webhook payloads are now escaped everywhere the UI renders them; row actions no longer inline data into `onclick` handlers.
- **Data & Backup (Settings page)** — "Open Data Folder" button for the `%APPDATA%` data dir, plus config export/import: bundle `config.json` + the team library into one file and import it on another machine.

## v1.0.0

- First packaged release: NSIS installer + portable exe, first-run setup wizard, in-app CS2/plugin installer, match & team management, live scoreboard, RCON console, log viewer, demo browser, webhooks.
