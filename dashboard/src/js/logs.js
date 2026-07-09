// =============================================================================
// Logs Page - Real-time log viewer
// =============================================================================

registerPage('logs', {
  _currentInstance: 1,
  _autoScroll: true,

  render() {
    return `
      <div class="page-header">
        <h2>Log Viewer</h2>
        <p>Real-time server log output</p>
      </div>

      <div class="tabs">
        <button class="tab active" data-instance="1">Server 1</button>
        <button class="tab" data-instance="2">Server 2</button>
      </div>

      <div class="card">
        <div class="flex-between mb-8">
          <div class="btn-group">
            <button class="btn btn-success btn-sm" id="start-logs">Start Watching</button>
            <button class="btn btn-secondary btn-sm" id="stop-logs">Stop</button>
            <button class="btn btn-secondary btn-sm" id="clear-logs">Clear</button>
          </div>
          <label style="font-size:12px;color:var(--text-secondary)">
            <input type="checkbox" id="auto-scroll" checked> Auto-scroll
          </label>
        </div>
        <div class="log-viewer" id="log-output"></div>
      </div>
    `;
  },

  async init() {
    const tabs = document.querySelectorAll('[data-page-name="logs"] .tab');
    tabs.forEach(tab => {
      tab.addEventListener('click', async () => {
        tabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        await window.api.logs.stop(this._currentInstance);
        this._currentInstance = parseInt(tab.dataset.instance);
        this.clearOutput();
        await this.startWatching(true);
      });
    });

    document.getElementById('start-logs').onclick = () => this.startWatching();
    document.getElementById('stop-logs').onclick = () => this.stopWatching();
    document.getElementById('clear-logs').onclick = () => this.clearOutput();
    document.getElementById('auto-scroll').onchange = (e) => {
      this._autoScroll = e.target.checked;
    };

    // Listen for log lines
    window.api.logs.onLine(({ instance, line }) => {
      if (instance === this._currentInstance) {
        this.addLine(line);
      }
    });

    // Watch automatically — the router only fires onShow for cached pages,
    // so cover the first visit here.
    await this.startWatching(true);
  },

  onShow() {
    this.startWatching(true);
  },

  onHide() {
    window.api.logs.stop(this._currentInstance);
  },

  destroy() {
    window.api.logs.stop(this._currentInstance);
  },

  async startWatching(auto = false) {
    const result = await window.api.logs.start(this._currentInstance);
    if (result.success) {
      if (!auto) showToast(`Watching logs for Server ${this._currentInstance}`, 'success');
    } else {
      showToast(`Log watching failed: ${result.error}`, 'danger');
    }
  },

  async stopWatching() {
    await window.api.logs.stop(this._currentInstance);
    showToast('Stopped watching logs', 'info');
  },

  addLine(text) {
    const output = document.getElementById('log-output');
    if (!output) return;
    const line = document.createElement('div');
    line.className = 'log-line';
    line.textContent = text;
    output.appendChild(line);

    // Keep max 2000 lines
    while (output.children.length > 2000) {
      output.removeChild(output.firstChild);
    }

    if (this._autoScroll) {
      output.scrollTop = output.scrollHeight;
    }
  },

  clearOutput() {
    const output = document.getElementById('log-output');
    if (output) output.innerHTML = '';
  }
});
