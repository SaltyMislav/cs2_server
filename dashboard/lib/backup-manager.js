const fs = require('fs');
const path = require('path');

// MatchZy writes one JSON backup per round to game/csgo/MatchZyDataBackup/
// (matchzy_{matchid}_{mapnumber}_round{NN}.json). Each file carries the full
// match state — teams, scores, map, match config, and the embedded Valve
// round backup — so restoring one replays the match from that round even
// after a server restart or from a different map. Restore is triggered over
// RCON with `matchzy_loadbackup <filename>`.
const BACKUP_FILE_RE = /^matchzy_(\d+)_(\d+)_round(\d+)\.json$/;

class BackupManager {
  /**
   * List all round backups grouped by match (matchid + map number),
   * newest match first, rounds in ascending order.
   */
  static listBackups(serverDir) {
    const dir = path.join(serverDir, 'game', 'csgo', 'MatchZyDataBackup');
    let files;
    try {
      files = fs.readdirSync(dir);
    } catch {
      return []; // no backups recorded yet
    }

    const matches = new Map();
    for (const f of files) {
      const m = BACKUP_FILE_RE.exec(f);
      if (!m) continue;
      const [, matchid, mapNumberStr, roundStr] = m;

      let meta = {};
      try {
        meta = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      } catch { /* corrupt file — keep filename-derived info */ }

      const key = `${matchid}_${mapNumberStr}`;
      if (!matches.has(key)) {
        matches.set(key, {
          matchid,
          mapNumber: parseInt(mapNumberStr, 10),
          team1: 'Team 1',
          team2: 'Team 2',
          map: '',
          latest: '',
          rounds: []
        });
      }
      const entry = matches.get(key);
      if (meta.team1_name) entry.team1 = meta.team1_name;
      if (meta.team2_name) entry.team2 = meta.team2_name;
      if (meta.map_name) entry.map = meta.map_name;
      // MatchZy timestamps are "yyyy-MM-dd HH:mm:ss" — lexicographic order works
      const ts = meta.timestamp || '';
      if (ts > entry.latest) entry.latest = ts;

      entry.rounds.push({
        filename: f,
        round: parseInt(roundStr, 10),
        team1Score: meta.team1_score != null ? Number(meta.team1_score) : null,
        team2Score: meta.team2_score != null ? Number(meta.team2_score) : null,
        timestamp: ts
      });
    }

    const result = [...matches.values()];
    for (const match of result) {
      match.rounds.sort((a, b) => a.round - b.round);
    }
    result.sort((a, b) => (b.latest || '').localeCompare(a.latest || ''));
    return result;
  }

  static isBackupFilename(filename) {
    return BACKUP_FILE_RE.test(String(filename));
  }
}

module.exports = BackupManager;
