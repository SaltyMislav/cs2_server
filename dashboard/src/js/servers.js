// =============================================================================
// Servers Page - Start/Stop/Monitor server instances
// =============================================================================

registerPage('servers', {
  _interval: null,

  render() {
    return `
      <div class="page-header">
        <h2>Server Management</h2>
        <p>Control and monitor your CS2 server instances</p>
      </div>
      <div class="card-grid">
        <div class="card server-card" id="server1-card">
          <div class="card-header">
            <h3>Server 1</h3>
            <div class="btn-group">
              <button class="btn btn-success btn-sm" id="start-server1">Start</button>
              <button class="btn btn-danger btn-sm" id="stop-server1">Stop</button>
            </div>
          </div>
          <div class="server-status">
            <span class="status-dot" id="status-dot-1"></span>
            <span class="status-text" id="status-text-1">Checking...</span>
          </div>
          <div class="server-info" id="server1-info">
            <span>Port: -- | GOTV: --</span>
            <span>PID: --</span>
          </div>
          <div class="server-monitor" id="server1-monitor">
            <span>Memory: -- | CPU Time: --</span>
          </div>
        </div>

        <div class="card server-card" id="server2-card">
          <div class="card-header">
            <h3>Server 2</h3>
            <div class="btn-group">
              <button class="btn btn-success btn-sm" id="start-server2">Start</button>
              <button class="btn btn-danger btn-sm" id="stop-server2">Stop</button>
            </div>
          </div>
          <div class="server-status">
            <span class="status-dot" id="status-dot-2"></span>
            <span class="status-text" id="status-text-2">Checking...</span>
          </div>
          <div class="server-info" id="server2-info">
            <span>Port: -- | GOTV: --</span>
            <span>PID: --</span>
          </div>
          <div class="server-monitor" id="server2-monitor">
            <span>Memory: -- | CPU Time: --</span>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Quick Actions</h3>
        </div>
        <div class="btn-group">
          <button class="btn btn-secondary" id="refresh-status">Refresh Status</button>
          <button class="btn btn-secondary" id="start-both">Start Both</button>
          <button class="btn btn-secondary" id="stop-both">Stop Both</button>
        </div>
      </div>

      <div id="server-alert"></div>
    `;
  },

  async init() {
    document.getElementById('start-server1').onclick = () => this.startServer(1);
    document.getElementById('stop-server1').onclick = () => this.stopServer(1);
    document.getElementById('start-server2').onclick = () => this.startServer(2);
    document.getElementById('stop-server2').onclick = () => this.stopServer(2);
    document.getElementById('refresh-status').onclick = () => this.refreshAll();
    document.getElementById('start-both').onclick = async () => {
      await this.startServer(1);
      await this.startServer(2);
    };
    document.getElementById('stop-both').onclick = async () => {
      await this.stopServer(1);
      await this.stopServer(2);
    };

    // Load configured ports for display
    this._ports = {
      1: {
        game: await window.api.config.get('server1Port'),
        tv: await window.api.config.get('server1TvPort')
      },
      2: {
        game: await window.api.config.get('server2Port'),
        tv: await window.api.config.get('server2TvPort')
      }
    };

    await this.refreshAll();
    this._interval = setInterval(() => this.refreshAll(), 5000);
  },

  destroy() {
    if (this._interval) {
      clearInterval(this._interval);
      this._interval = null;
    }
  },

  async startServer(instance) {
    const result = await window.api.server.start(instance);
    if (result.success) {
      showToast(`Server ${instance} started (PID: ${result.pid})`, 'success');
    } else {
      showToast(`Failed: ${result.error}`, 'danger');
    }
    setTimeout(() => this.refreshAll(), 1000);
  },

  async stopServer(instance) {
    const result = await window.api.server.stop(instance);
    if (result.success) {
      showToast(`Server ${instance} stopped`, 'info');
    } else {
      showToast(`Failed: ${result.error}`, 'danger');
    }
    setTimeout(() => this.refreshAll(), 500);
  },

  async refreshAll() {
    const statuses = await window.api.server.statusAll();
    this.updateUI(1, statuses[1]);
    this.updateUI(2, statuses[2]);

    // System monitoring
    const usage = await window.api.monitor.getUsage();
    for (const inst of [1, 2]) {
      const monEl = document.getElementById(`server${inst}-monitor`);
      if (monEl && usage[inst]) {
        monEl.innerHTML = `<span>Memory: ${usage[inst].memoryMB} MB | CPU Time: ${usage[inst].cpuTime}s</span>`;
      } else if (monEl) {
        monEl.innerHTML = `<span>Memory: -- | CPU Time: --</span>`;
      }
    }
  },

  updateUI(instance, status) {
    const dot = document.getElementById(`status-dot-${instance}`);
    const text = document.getElementById(`status-text-${instance}`);
    const info = document.getElementById(`server${instance}-info`);

    if (!dot) return;

    if (status.running) {
      dot.classList.add('running');
      text.textContent = 'Running';
      text.style.color = 'var(--success)';
    } else {
      dot.classList.remove('running');
      text.textContent = 'Stopped';
      text.style.color = 'var(--danger)';
    }

    const p = this._ports && this._ports[instance];
    const portStr = p ? `${p.game} | GOTV: ${p.tv}` : '-- | GOTV: --';
    info.innerHTML = `
      <span>Port: ${portStr}</span>
      <span>PID: ${status.pid || '--'}</span>
    `;
  }
});
