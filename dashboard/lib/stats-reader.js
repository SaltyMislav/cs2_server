const fs = require('fs');
const path = require('path');

class StatsReader {
  static listStats(serverDir) {
    const logsDir = path.join(serverDir, 'game', 'csgo', 'logs');
    try {
      const files = fs.readdirSync(logsDir)
        .filter(f => f.endsWith('_stats.json'))
        .map(f => {
          const filepath = path.join(logsDir, f);
          const stat = fs.statSync(filepath);
          return {
            filename: f,
            path: filepath,
            modified: stat.mtime.toISOString(),
            size: stat.size
          };
        })
        .sort((a, b) => new Date(b.modified) - new Date(a.modified));
      return files;
    } catch {
      return [];
    }
  }

  static loadStats(serverDir, filename) {
    const filepath = path.join(serverDir, 'game', 'csgo', 'logs', filename);
    try {
      const content = fs.readFileSync(filepath, 'utf8');
      const data = JSON.parse(content);
      return { success: true, data, filename };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }
}

module.exports = StatsReader;
