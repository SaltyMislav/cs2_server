const fs = require('fs');
const path = require('path');

class MatchManager {
  static listConfigs(repoDir) {
    const get5Dir = path.join(repoDir, 'get5');
    try {
      const files = fs.readdirSync(get5Dir).filter(f => f.endsWith('.json'));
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
      fs.writeFileSync(filepath, JSON.stringify(data, null, 2), 'utf8');
      return { success: true, filename };
    } catch (err) {
      return { success: false, error: err.message };
    }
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
