const { execSync } = require('child_process');

class SystemMonitor {
  constructor() {
    this.interval = null;
  }

  async getUsage(pids) {
    const results = {};

    for (const { instance, pid } of pids) {
      try {
        // Use PowerShell Get-Process for reliable memory/CPU stats
        const output = execSync(
          `powershell -NoProfile -Command "(Get-Process -Id ${pid} | Select-Object WorkingSet64,CPU | ConvertTo-Csv -NoTypeInformation | Select-Object -Last 1)"`,
          { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'], timeout: 5000 }
        );

        const line = output.trim().replace(/"/g, '');
        const values = line.split(',');
        const workingSet = parseInt(values[0]) || 0;
        const cpuSeconds = parseFloat(values[1]) || 0;

        results[instance] = {
          pid,
          memoryMB: (workingSet / (1024 * 1024)).toFixed(0),
          cpuTime: cpuSeconds.toFixed(1),
          running: true
        };
      } catch {
        results[instance] = { pid, running: false };
      }
    }

    return results;
  }

  stop() {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }
}

module.exports = SystemMonitor;
