const { execSync } = require('child_process');

class SystemMonitor {
  constructor() {
    this.interval = null;
  }

  async getUsage(pids) {
    const results = {};

    for (const { instance, pid } of pids) {
      try {
        // Use WMIC to get CPU and memory usage
        const output = execSync(
          `wmic process where ProcessId=${pid} get WorkingSetSize,KernelModeTime,UserModeTime /FORMAT:CSV`,
          { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'], timeout: 3000 }
        );

        const lines = output.trim().split('\n').filter(l => l.trim());
        if (lines.length >= 2) {
          const values = lines[lines.length - 1].split(',');
          // CSV format: Node, KernelModeTime, UserModeTime, WorkingSetSize
          const kernelTime = parseInt(values[1]) || 0;
          const userTime = parseInt(values[2]) || 0;
          const workingSet = parseInt(values[3]) || 0;

          results[instance] = {
            pid,
            memoryMB: (workingSet / (1024 * 1024)).toFixed(0),
            cpuTime: ((kernelTime + userTime) / 10000000).toFixed(1), // Convert 100ns units to seconds
            running: true
          };
        } else {
          results[instance] = { pid, running: false };
        }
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
