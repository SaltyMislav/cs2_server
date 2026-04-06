const fs = require('fs');
const path = require('path');

class DemoManager {
  static listDemos(serverDir, instance) {
    const demosDir = path.join(serverDir, 'game', 'csgo', 'demos');
    // Check instance subdirectory first, then root demos dir
    const dirs = [
      path.join(demosDir, `server${instance}`),
      demosDir
    ];

    const demos = [];
    const seen = new Set();

    for (const dir of dirs) {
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
