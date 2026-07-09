const fs = require('fs');
const path = require('path');

class MatchManager {
  static listConfigs(repoDir) {
    const get5Dir = path.join(repoDir, 'get5');
    try {
      // teams.json / example_teams.json hold the team library, not match configs.
      const teamFiles = new Set(['teams.json', 'example_teams.json']);
      const files = fs.readdirSync(get5Dir).filter(f => f.endsWith('.json') && !teamFiles.has(f));
      return files.map(f => {
        const filepath = path.join(get5Dir, f);
        const stat = fs.statSync(filepath);
        let data = {};
        try {
          data = JSON.parse(fs.readFileSync(filepath, 'utf8'));
        } catch { /* ignore parse errors */ }
        return {
          filename: f,
          path: filepath,
          modified: stat.mtime.toISOString(),
          size: stat.size,
          matchid: data.matchid || '',
          num_maps: data.num_maps || 0,
          wingman: !!data.wingman,
          team1: data.team1?.name || '',
          team2: data.team2?.name || ''
        };
      });
    } catch {
      return [];
    }
  }

  static loadConfig(repoDir, filename) {
    const filepath = path.join(repoDir, 'get5', filename);
    try {
      const content = fs.readFileSync(filepath, 'utf8');
      return { success: true, data: JSON.parse(content), filename };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  static saveConfig(repoDir, filename, data) {
    const get5Dir = path.join(repoDir, 'get5');
    if (!fs.existsSync(get5Dir)) {
      fs.mkdirSync(get5Dir, { recursive: true });
    }
    const filepath = path.join(get5Dir, filename);
    try {
      // MatchZy 0.15+ requires `matchid` to deserialize as a long. A string
      // matchid silently fails the entire match load. Coerce here so the
      // dashboard never produces a broken config: numeric strings parse;
      // friendly names get a stable djb2 hash.
      data = { ...data, matchid: MatchManager.coerceMatchId(data.matchid) };
      // MatchZy 0.8.15 enforces the match roster as a strict whitelist (admin
      // status in admins.json grants commands, not roster bypass). Inject the
      // config.json admins into `spectators` so they can still connect.
      const specs = MatchManager.mergeAdminSpectators(repoDir, data.spectators);
      if (specs) data = { ...data, spectators: specs };
      fs.writeFileSync(filepath, JSON.stringify(data, null, 2), 'utf8');
      return { success: true, filename };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  static mergeAdminSpectators(repoDir, existing) {
    const players = { ...(existing && existing.players ? existing.players : {}) };
    try {
      const cfg = JSON.parse(fs.readFileSync(path.join(repoDir, 'config.json'), 'utf8'));
      const sidRe = /^7656119[89]\d{9}$/;
      for (const admin of (cfg.admins || [])) {
        if (admin.steamId && sidRe.test(admin.steamId) && !players[admin.steamId]) {
          players[admin.steamId] = admin.comment || 'Admin';
        }
      }
    } catch { /* config.json absent or invalid; preserve existing spectators */ }
    if (Object.keys(players).length === 0) return null;
    return { name: (existing && existing.name) || 'Admins', players };
  }

  static coerceMatchId(value) {
    if (typeof value === 'number' && Number.isFinite(value)) return Math.trunc(value);
    if (value == null || value === '') return Math.floor(Date.now() / 1000);
    const n = Number(value);
    if (Number.isFinite(n)) return Math.trunc(n);
    let h = 5381;
    const s = String(value);
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return Math.abs(h) || 1;
  }

  static deleteConfig(repoDir, filename) {
    const filepath = path.join(repoDir, 'get5', filename);
    try {
      fs.unlinkSync(filepath);
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }
}

module.exports = MatchManager;
