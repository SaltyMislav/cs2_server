const fs = require('fs');
const path = require('path');
const EventEmitter = require('events');

class LogWatcher extends EventEmitter {
  constructor(serverDir, instance) {
    super();
    this.serverDir = serverDir;
    this.instance = instance;
    this.watcher = null;
    this.currentFile = null;
    this.fileSize = 0;
  }

  start() {
    const logDir = path.join(this.serverDir, 'game', 'csgo', 'logs');

    // Find the most recent log file
    this._findLatestLog(logDir);

    // Watch for new files and changes
    try {
      this.watcher = fs.watch(logDir, (eventType, filename) => {
        // The whole body is guarded: fs.watch also fires for renames and
        // deletions, so any stat below can throw for a file that just
        // vanished — an uncaught throw here would take down the app.
        try {
          if (!filename || !filename.endsWith('.log')) return;

          const filepath = path.join(logDir, filename);
          if (filepath === this.currentFile) {
            this._readNewLines();
          } else {
            // New log file appeared, switch to it
            const stat = fs.statSync(filepath);
            if (!this.currentFile || stat.mtimeMs > fs.statSync(this.currentFile).mtimeMs) {
              this.currentFile = filepath;
              this.fileSize = 0;
              this._readNewLines();
            }
          }
        } catch { /* file vanished mid-event (rotation) — next event resyncs */ }
      });
    } catch {
      // Log directory may not exist yet
    }
  }

  stop() {
    if (this.watcher) {
      this.watcher.close();
      this.watcher = null;
    }
  }

  _findLatestLog(logDir) {
    try {
      const files = fs.readdirSync(logDir)
        .filter(f => f.endsWith('.log'))
        .map(f => ({ name: f, path: path.join(logDir, f), mtime: fs.statSync(path.join(logDir, f)).mtimeMs }))
        .sort((a, b) => b.mtime - a.mtime);

      if (files.length > 0) {
        this.currentFile = files[0].path;
        this.fileSize = fs.statSync(this.currentFile).size;
        // Read last 50 lines for initial display
        this._readLastLines(50);
      }
    } catch {
      // Directory may not exist
    }
  }

  _readNewLines() {
    if (!this.currentFile) return;
    try {
      const stat = fs.statSync(this.currentFile);
      if (stat.size <= this.fileSize) return;

      // Advance the offset before the async read: fs.watch fires in bursts,
      // and two overlapping reads starting from the same stale offset used
      // to emit every new line twice.
      const start = this.fileSize;
      this.fileSize = stat.size;

      const stream = fs.createReadStream(this.currentFile, {
        start,
        end: stat.size - 1,
        encoding: 'utf8'
      });
      stream.on('error', () => { /* file rotated away mid-read */ });

      let data = '';
      stream.on('data', (chunk) => { data += chunk; });
      stream.on('end', () => {
        const lines = data.split('\n').filter(l => l.trim());
        for (const line of lines) {
          this.emit('line', line);
        }
      });
    } catch {
      // File may have been rotated
    }
  }

  _readLastLines(count) {
    if (!this.currentFile) return;
    try {
      const content = fs.readFileSync(this.currentFile, 'utf8');
      const lines = content.split('\n').filter(l => l.trim());
      const lastLines = lines.slice(-count);
      for (const line of lastLines) {
        this.emit('line', line);
      }
    } catch {
      // Ignore
    }
  }
}

module.exports = LogWatcher;
