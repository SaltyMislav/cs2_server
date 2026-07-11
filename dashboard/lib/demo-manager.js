const fs = require('fs');
const path = require('path');

class DemoManager {
  static listDemos(serverDir, instance) {
    const csgoDir = path.join(serverDir, 'game', 'csgo');
    // Check the instance subdirectory first, then the shared fallbacks:
    // demos/ root, MatchZy/ (the plugin's default matchzy_demo_path), and
    // replays/ (where the engine's tv_autorecord used to dump recordings).
    const dirs = [
      { dir: path.join(csgoDir, 'demos', `server${instance}`), source: null },
      { dir: path.join(csgoDir, 'demos'), source: null },
      { dir: path.join(csgoDir, 'MatchZy'), source: 'MatchZy' },
      { dir: path.join(csgoDir, 'replays'), source: 'replays' }
    ];

    const demos = [];
    const seen = new Set();

    for (const { dir, source } of dirs) {
      try {
        const files = fs.readdirSync(dir).filter(f => f.endsWith('.dem'));
        for (const f of files) {
          if (seen.has(f)) continue;
          seen.add(f);
          const filepath = path.join(dir, f);
          const stat = fs.statSync(filepath);
          demos.push({
            filename: f,
            path: filepath,
            source,
            modified: stat.mtime.toISOString(),
            size: stat.size,
            sizeMB: (stat.size / (1024 * 1024)).toFixed(1)
          });
        }
      } catch {
        // Directory may not exist
      }
    }

    return demos.sort((a, b) => new Date(b.modified) - new Date(a.modified));
  }

  static deleteDemo(filepath) {
    try {
      fs.unlinkSync(filepath);
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }
}

module.exports = DemoManager;
