// =============================================================================
// RCON Console Page
// =============================================================================

registerPage('rcon', {
  _currentInstance: 1,
  _history: [],
  _historyIndex: -1,

  render() {
    return `
      <div class="page-header">
        <h2>RCON Console</h2>
        <p>Send commands to your CS2 servers</p>
      </div>

      <div class="tabs">
        <button class="tab active" data-instance="1">Server 1</button>
        <button class="tab" data-instance="2">Server 2</button>
      </div>

      <div class="card">
        <div class="flex-between mb-8">
          <div class="server-status">
            <span class="status-dot" id="rcon-status-dot"></span>
            <span class="status-text" id="rcon-status-text">Disconnected</span>
          </div>
          <div class="btn-group">
            <button class="btn btn-primary btn-sm" id="rcon-connect">Connect</button>
            <button class="btn btn-secondary btn-sm" id="rcon-disconnect">Disconnect</button>
          </div>
        </div>

        <div class="rcon-console" id="rcon-output"></div>

        <div class="rcon-input-row">
          <input type="text" class="form-input" id="rcon-input" placeholder="Enter RCON command..." disabled>
          <button class="btn btn-primary" id="rcon-send" disabled>Send</button>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Quick Commands</h3>
        </div>
        <div class="btn-group" style="flex-wrap: wrap;">
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="status">status</button>
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="get5_status">get5_status</button>
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="get5_listbackups">listbackups</button>
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="get5_endmatch">endmatch</button>
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="get5_forceready">forceready</button>
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="mp_unpause_match 1">unpause</button>
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="tv_status">tv_status</button>
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="bot_kick">bot_kick</button>
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="exec practice.cfg">practice</button>
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="changelevel de_dust2">dust2</button>
        </div>
      </div>
    `;
  },

  async init() {
    const tabs = document.querySelectorAll('.tab');
    tabs.forEach(tab => {
      tab.addEventListener('click', () => {
        tabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        this._currentInstance = parseInt(tab.dataset.instance);
        this.clearConsole();
        this.addLine('Switched to Server ' + this._currentInstance, 'system');
        this.checkConnection();
      });
    });

    document.getElementById('rcon-connect').onclick = () => this.connect();
    document.getElementById('rcon-disconnect').onclick = () => this.disconnect();
    document.getElementById('rcon-send').onclick = () => this.sendCommand();

    const input = document.getElementById('rcon-input');
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.sendCommand();
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (this._historyIndex < this._history.length - 1) {
          this._historyIndex++;
          input.value = this._history[this._historyIndex];
        }
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (this._historyIndex > 0) {
          this._historyIndex--;
          input.value = this._history[this._historyIndex];
        } else {
          this._historyIndex = -1;
          input.value = '';
        }
      }
    });

    document.querySelectorAll('.quick-cmd').forEach(btn => {
      btn.addEventListener('click', () => {
        const cmd = btn.dataset.cmd;
        document.getElementById('rcon-input').value = cmd;
        this.sendCommand();
      });
    });

    this.addLine('Select a server tab and click Connect', 'system');
  },

  async connect() {
    this.addLine(`Connecting to Server ${this._currentInstance}...`, 'system');
    const result = await window.api.rcon.connect(this._currentInstance);
    if (result.success) {
      this.addLine('Connected! RCON authenticated.', 'system');
      this.setConnected(true);
    } else {
      this.addLine(`Connection failed: ${result.error}`, 'error');
      this.setConnected(false);
    }
  },

  async disconnect() {
    await window.api.rcon.disconnect(this._currentInstance);
    this.addLine('Disconnected.', 'system');
    this.setConnected(false);
  },

  async sendCommand() {
    const input = document.getElementById('rcon-input');
    const cmd = input.value.trim();
    if (!cmd) return;

    this._history.unshift(cmd);
    this._historyIndex = -1;
    input.value = '';

    this.addLine(`> ${cmd}`, 'cmd');

    const result = await window.api.rcon.exec(this._currentInstance, cmd);
    if (result.success) {
      if (result.response) {
        this.addLine(result.response, 'response');
      }
    } else {
      this.addLine(`Error: ${result.error}`, 'error');
    }
  },

  setConnected(connected) {
    const dot = document.getElementById('rcon-status-dot');
    const text = document.getElementById('rcon-status-text');
    const input = document.getElementById('rcon-input');
    const send = document.getElementById('rcon-send');

    if (connected) {
      dot.classList.add('running');
      text.textContent = `Connected (Server ${this._currentInstance})`;
      text.style.color = 'var(--success)';
      input.disabled = false;
      send.disabled = false;
      input.focus();
    } else {
      dot.classList.remove('running');
      text.textContent = 'Disconnected';
      text.style.color = 'var(--danger)';
      input.disabled = true;
      send.disabled = true;
    }
  },

  async checkConnection() {
    // Quick status check - try a harmless command
    const result = await window.api.rcon.exec(this._currentInstance, 'echo test');
    this.setConnected(result.success);
  },

  addLine(text, type) {
    const output = document.getElementById('rcon-output');
    if (!output) return;
    const line = document.createElement('div');
    line.className = `line ${type}`;
    line.textContent = text;
    output.appendChild(line);
    output.scrollTop = output.scrollHeight;
  },

  clearConsole() {
    const output = document.getElementById('rcon-output');
    if (output) output.innerHTML = '';
  }
});
