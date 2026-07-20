// =============================================================================
// RCON Console Page
// =============================================================================

registerPage("rcon", {
  _currentInstance: 1,
  _history: [],
  _historyIndex: -1,
  // Store console output per server instance (keyed lazily)
  _consoleLines: {},

  render() {
    return `
      <div class="page-header">
        <h2>RCON Console</h2>
        <p>Send commands to your CS2 servers</p>
      </div>

      <div class="tabs"></div>

      <div class="card">
        <div class="flex-between mb-8">
          <div class="server-status">
            <span class="status-dot" id="rcon-status-dot"></span>
            <span class="status-text" id="rcon-status-text">Disconnected</span>
          </div>
          <div class="btn-group">
            <button class="btn btn-primary btn-sm" id="rcon-connect" title="Force a fresh RCON connection">Reconnect</button>
            <button class="btn btn-secondary btn-sm" id="rcon-disconnect">Disconnect</button>
          </div>
        </div>

        <div class="rcon-console" id="rcon-output"></div>

        <div class="rcon-input-row">
          <input type="text" class="form-input" id="rcon-input" placeholder="Enter RCON command...">
          <button class="btn btn-primary" id="rcon-send">Send</button>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Quick Commands</h3>
        </div>
        <h4 style="margin:4px 0;color:var(--text-muted)">Server</h4>
        <div class="btn-group" style="flex-wrap: wrap;">
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="status">status</button>
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="tv_status">tv_status</button>
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="bot_kick">bot_kick</button>
        </div>
        <h4 style="margin:8px 0 4px;color:var(--text-muted)">MatchZy - Match Control</h4>
        <div class="btn-group" style="flex-wrap: wrap;">
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="css_settings">settings</button>
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="css_start">force start</button>
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="css_restart">end match</button>
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="css_forceready">force ready</button>
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="css_forcepause">pause</button>
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="css_forceunpause">unpause</button>
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="css_skipveto">skip veto</button>
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="css_roundknife">knife round</button>
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="css_playout">playout</button>
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="css_prac">practice</button>
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="css_exitprac">exit practice</button>
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="get5_status">get5_status</button>
        </div>
        <h4 style="margin:8px 0 4px;color:var(--text-muted)">MatchZy - Admin</h4>
        <div class="btn-group" style="flex-wrap: wrap;">
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="css_restore">restore round</button>
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="css_whitelist">whitelist</button>
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="css_readyrequired">ready required</button>
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="css_reload_admins">reload admins</button>
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="css_team1">set team1 name</button>
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="css_team2">set team2 name</button>
          <button class="btn btn-secondary btn-sm quick-cmd" data-cmd="css_asay">admin say</button>
        </div>
        <h4 style="margin:8px 0 4px;color:var(--text-muted)">Maps <span id="rcon-maps-mode" style="font-size:11px;font-weight:normal"></span></h4>
        <div class="btn-group" id="rcon-map-buttons" style="flex-wrap: wrap;"></div>
      </div>
    `;
  },

  async _renderTabs() {
    const active = await renderInstanceTabs("rcon", this._currentInstance, (inst) => {
      this._currentInstance = inst;
      this._restoreConsole();
      this.checkConnection();
    });
    if (active !== this._currentInstance) {
      // Previously selected server was removed — fall back to the first one.
      this._currentInstance = active;
      this._restoreConsole();
    }
  },

  async init() {
    await this._renderTabs();

    document.getElementById("rcon-connect").onclick = () => this.connect();
    document.getElementById("rcon-disconnect").onclick = () =>
      this.disconnect();
    document.getElementById("rcon-send").onclick = () => this.sendCommand();

    const input = document.getElementById("rcon-input");
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") this.sendCommand();
      if (e.key === "ArrowUp") {
        e.preventDefault();
        if (this._historyIndex < this._history.length - 1) {
          this._historyIndex++;
          input.value = this._history[this._historyIndex];
        }
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        if (this._historyIndex > 0) {
          this._historyIndex--;
          input.value = this._history[this._historyIndex];
        } else {
          this._historyIndex = -1;
          input.value = "";
        }
      }
    });

    // Commands that need an argument — populate input instead of sending
    const needsArg = new Set([
      "css_restore",
      "css_readyrequired",
      "css_team1",
      "css_team2",
      "css_asay",
    ]);

    document.querySelectorAll(".quick-cmd").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cmd = btn.dataset.cmd;
        const input = document.getElementById("rcon-input");
        if (needsArg.has(cmd)) {
          input.value = cmd + " ";
          input.focus();
        } else {
          input.value = cmd;
          this.sendCommand();
        }
      });
    });

    // Map buttons are re-rendered per server mode — delegate their clicks.
    document
      .getElementById("rcon-map-buttons")
      .addEventListener("click", (e) => {
        const btn = e.target.closest("[data-cmd]");
        if (!btn) return;
        document.getElementById("rcon-input").value = btn.dataset.cmd;
        this.sendCommand();
      });

    // Commands auto-connect; just probe and show the current state.
    await this.checkConnection();
  },

  // Pick up servers added/removed elsewhere when navigating back.
  onShow() {
    this._renderTabs();
    this.checkConnection(); // also re-probes the mode behind the map buttons
  },

  async connect() {
    this.addLine(`Connecting to Server ${this._currentInstance}...`, "system");
    const result = await window.api.rcon.connect(this._currentInstance);
    if (result.success) {
      this.addLine("Connected! RCON authenticated.", "system");
    } else {
      this.addLine(`Connection failed: ${result.error}`, "error");
    }
    this._connState[this._currentInstance] = result.success;
    this.setConnected(result.success);
    this._refreshMapButtons(result.success);
  },

  async disconnect() {
    await window.api.rcon.disconnect(this._currentInstance);
    this.clearConsole();
    this.addLine("Disconnected. Sending a command reconnects automatically.", "system");
    this._connState[this._currentInstance] = false;
    this.setConnected(false);
  },

  async sendCommand() {
    const input = document.getElementById("rcon-input");
    const cmd = input.value.trim();
    if (!cmd) return;

    this._history.unshift(cmd);
    this._historyIndex = -1;
    input.value = "";

    this.addLine(`> ${cmd}`, "cmd");

    const result = await window.api.rcon.exec(this._currentInstance, cmd);
    if (result.success) {
      if (result.response) {
        this.addLine(result.response, "response");
      }
    } else {
      this.addLine(`Error: ${result.error}`, "error");
    }
    // exec auto-connects, so the result reflects the connection state.
    this._connState[this._currentInstance] = result.success;
    this.setConnected(result.success);
  },

  setConnected(connected) {
    const dot = document.getElementById("rcon-status-dot");
    const text = document.getElementById("rcon-status-text");

    // Input stays enabled either way — commands auto-connect, and failures
    // are reported as console lines.
    if (connected) {
      dot.classList.add("running");
      text.textContent = `Connected (Server ${this._currentInstance})`;
      text.style.color = "var(--success)";
      document.getElementById("rcon-input").focus();
    } else {
      dot.classList.remove("running");
      text.textContent = "Disconnected";
      text.style.color = "var(--danger)";
    }
  },

  _connState: {},

  // Render the quick map buttons from the pool matching the mode the server
  // is running right now: `game_type 0` + `game_mode 2` is Wingman, anything
  // else (or an unreachable server) gets the 5v5 pool.
  async _refreshMapButtons(connected) {
    const instance = this._currentInstance;
    const container = document.getElementById("rcon-map-buttons");
    if (!container) return;
    let wingman = false;
    let live = false;
    if (connected) {
      try {
        const res = await window.api.rcon.exec(instance, "game_type; game_mode");
        const type = /"game_type"\s*=\s*"(\d+)"/.exec(res.response || "");
        const mode = /"game_mode"\s*=\s*"(\d+)"/.exec(res.response || "");
        if (res.success && type && mode) {
          live = true;
          wingman = type[1] === "0" && mode[1] === "2";
        }
      } catch { /* offline — default pool below */ }
    }
    let pool;
    try {
      pool = await window.api.mapPool.get();
    } catch {
      return; // keep whatever is rendered
    }
    if (instance !== this._currentInstance) return; // switched tabs mid-probe
    const list = wingman ? pool.effectiveWingman : pool.effective;
    // Pool maps are validated as [a-z0-9_]+ upstream — safe to inline.
    container.innerHTML = list
      .map((m) => `<button class="btn btn-secondary btn-sm" data-cmd="css_map ${m}">${m.replace(/^(de|cs|ar)_/, "")}</button>`)
      .join("");
    const modeEl = document.getElementById("rcon-maps-mode");
    if (modeEl) {
      modeEl.textContent = !live
        ? "— 5v5 pool (server mode unknown)"
        : wingman
          ? "— Wingman pool (server is running 2v2)"
          : "— 5v5 pool (server's current mode)";
      modeEl.style.color = "var(--text-muted)";
    }
  },

  async checkConnection() {
    const instance = this._currentInstance;
    const result = await window.api.rcon.exec(instance, "echo test");
    if (instance !== this._currentInstance) return;
    this.setConnected(result.success);
    this._refreshMapButtons(result.success);

    // Log only on state changes so tab switches don't spam the console.
    if (this._connState[instance] !== result.success) {
      this._connState[instance] = result.success;
      if (result.success) {
        this.addLine(`Connected to Server ${instance}.`, "system");
      } else {
        this.addLine(
          `Server ${instance} unreachable: ${result.error || "unknown error"}`,
          "error",
        );
        this.addLine(
          "Start the server on the Servers page — commands reconnect automatically.",
          "system",
        );
      }
    }
  },

  addLine(text, type) {
    const output = document.getElementById("rcon-output");
    if (!output) return;

    // Store the line for this instance
    if (!this._consoleLines[this._currentInstance]) {
      this._consoleLines[this._currentInstance] = [];
    }
    this._consoleLines[this._currentInstance].push({ text, type });

    const line = document.createElement("div");
    line.className = `line ${type}`;
    line.textContent = text;
    output.appendChild(line);
    output.scrollTop = output.scrollHeight;
  },

  _restoreConsole() {
    const output = document.getElementById("rcon-output");
    if (!output) return;
    output.innerHTML = "";

    const lines = this._consoleLines[this._currentInstance] || [];
    for (const { text, type } of lines) {
      const line = document.createElement("div");
      line.className = `line ${type}`;
      line.textContent = text;
      output.appendChild(line);
    }
    output.scrollTop = output.scrollHeight;
  },

  clearConsole() {
    const output = document.getElementById("rcon-output");
    if (output) output.innerHTML = "";
    this._consoleLines[this._currentInstance] = [];
  },
});
