// =============================================================================
// Servers Page - Start/Stop/Monitor server instances
// =============================================================================

registerPage('servers', {
  _interval: null,
  _instances: [],

  render() {
    return `
      <div class="page-header">
        <h2>Server Management</h2>
        <p>Control and monitor your CS2 server instances</p>
      </div>
      <div class="card-grid" id="server-cards"></div>

      <div class="card">
        <div class="card-header">
          <h3>Quick Actions</h3>
        </div>
        <div class="btn-group">
          <button class="btn btn-secondary" id="refresh-status">Refresh Status</button>
          <button class="btn btn-secondary" id="start-all">Start All</button>
          <button class="btn btn-secondary" id="stop-all">Stop All</button>
          <button class="btn btn-primary" id="add-server">＋ Add Server</button>
          <button class="btn btn-success" id="batch-start" title="Start every server that has a queue and no match loaded, and load its first queued match">▶ Start Round</button>
        </div>
        <div id="batch-log" class="hidden mt-8" style="max-height:220px;overflow-y:auto;font-family:var(--font-mono);font-size:12px;background:var(--bg-tertiary);border-radius:6px;padding:8px 10px"></div>
      </div>

      <div id="server-alert"></div>
    `;
  },

  _cardHtml(inst) {
    return `
      <div class="card server-card" id="server${inst}-card">
        <div class="card-header">
          <h3>Server ${inst}</h3>
          <div class="btn-group">
            <button class="btn btn-success btn-sm" data-act="start" data-instance="${inst}">Start</button>
            <button class="btn btn-secondary btn-sm" data-act="restart" data-instance="${inst}">Restart</button>
            <button class="btn btn-danger btn-sm" data-act="stop" data-instance="${inst}">Stop</button>
            <button class="btn btn-secondary btn-sm" data-act="remove" data-instance="${inst}" title="Remove this server from the dashboard">✕</button>
          </div>
        </div>
        <div class="server-status">
          <span class="status-dot" id="status-dot-${inst}"></span>
          <span class="status-text" id="status-text-${inst}">Checking...</span>
        </div>
        <div class="server-info" id="server${inst}-info">
          <span>Port: -- | GOTV: --</span>
          <span>PID: --</span>
        </div>
        <div class="server-monitor" id="server${inst}-monitor">
          <span>Memory: -- | CPU Time: --</span>
        </div>
        <div class="server-match" id="server${inst}-match">
          <span>Match: <em>none loaded</em></span>
        </div>
        <div class="server-queue" id="server${inst}-queue"></div>
        <div class="server-connect" id="server${inst}-connect"></div>
      </div>
    `;
  },

  // Ordered list of queued matches with reorder/skip controls. Queue on a
  // config from the Matches page or the round generator.
  _queueHtml(inst) {
    const esc = (v) => this._esc(v);
    const list = (this._queues && this._queues[inst]) || [];
    if (list.length === 0) return '';
    const rows = list.map((q, i) => `
      <div style="display:flex;align-items:center;gap:6px;font-size:12px;padding:2px 0">
        <span class="text-muted" style="width:16px;text-align:right">${i + 1}.</span>
        <span style="flex:1" title="${esc(q.filename)}">${esc(q.team1)} vs ${esc(q.team2)}${q.numMaps ? ` <span class="text-muted">(Bo${esc(q.numMaps)})</span>` : ''}</span>
        <button class="btn btn-secondary btn-sm" data-queue-move="-1" data-instance="${inst}" data-index="${i}" title="Move up"${i === 0 ? ' disabled' : ''}>▲</button>
        <button class="btn btn-secondary btn-sm" data-queue-move="1" data-instance="${inst}" data-index="${i}" title="Move down"${i === list.length - 1 ? ' disabled' : ''}>▼</button>
        <button class="btn btn-danger btn-sm" data-queue-remove data-instance="${inst}" data-index="${i}" title="Remove from queue">✕</button>
      </div>`).join('');
    return `
      <div class="server-players">
        <h4>Queue (${list.length})</h4>
        ${rows}
        <button class="btn btn-secondary btn-sm mt-8" data-queue-next="${inst}" title="Start the server if needed and load the first queued match">Load next</button>
      </div>`;
  },

  async refreshQueues(queues) {
    this._queues = queues || await window.api.queue.get();
    for (const inst of this._instances) {
      const el = document.getElementById(`server${inst}-queue`);
      if (el) el.innerHTML = this._queueHtml(inst);
    }
  },

  _esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({
      '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
    }[c]));
  },

  // Production panel: copy-paste connect strings for players and casters,
  // plus GOTV delay/status without opening the RCON console.
  _connectHtml(inst) {
    const p = this._ports[inst] || {};
    const host = this._lanIp || '127.0.0.1';
    const player = `connect ${host}:${p.game}${p.pass ? `; password ${p.pass}` : ''}`;
    const gotv = `connect ${host}:${p.tv}`;
    return `
      <div class="match-controls" style="align-items:center">
        <button class="btn btn-secondary btn-sm" data-copy="${encodeURIComponent(player)}"
                title="${this._esc(player)}">Copy Connect</button>
        <button class="btn btn-secondary btn-sm" data-copy="${encodeURIComponent(gotv)}"
                title="${this._esc(gotv)} — GOTV spectator connect">Copy GOTV</button>
        <input type="number" class="form-input restore-input" id="tv-delay-${inst}"
               placeholder="delay s" min="0" max="600" title="GOTV broadcast delay in seconds (105 = competitive standard)">
        <button class="btn btn-secondary btn-sm" data-gotv="delay" data-instance="${inst}"
                title="tv_delay — apply the broadcast delay">Set Delay</button>
        <button class="btn btn-secondary btn-sm" data-gotv="status" data-instance="${inst}"
                title="tv_status — GOTV state and spectator count">GOTV Status</button>
      </div>
    `;
  },

  // Rebuild the card grid from the configured instance list and reload the
  // per-server port display. Safe to re-run any time (add/remove/settings).
  async renderCards() {
    this._instances = await getInstances();
    this._ports = {};
    for (const inst of this._instances) {
      this._ports[inst] = {
        game: await window.api.config.get(`server${inst}Port`),
        tv: await window.api.config.get(`server${inst}TvPort`),
        pass: await window.api.config.get(`server${inst}Password`) || ''
      };
    }
    this._lanIp = await window.api.app.getLanIp();
    const grid = document.getElementById('server-cards');
    if (grid) grid.innerHTML = this._instances.map(inst => this._cardHtml(inst)).join('');
    for (const inst of this._instances) {
      const el = document.getElementById(`server${inst}-connect`);
      if (el) el.innerHTML = this._connectHtml(inst);
    }
    this._matchSig = {}; // DOM was rebuilt — force match panels to re-render
  },

  async init() {
    document.getElementById('refresh-status').onclick = () => this.refreshAll();
    document.getElementById('start-all').onclick = async () => {
      for (const inst of this._instances) await this.startServer(inst);
    };
    document.getElementById('stop-all').onclick = async () => {
      for (const inst of this._instances) await this.stopServer(inst);
    };
    document.getElementById('add-server').onclick = () => this.addServer();

    document.getElementById('batch-start').onclick = () => this.batchStart();

    document.getElementById('server-cards').addEventListener('click', async (e) => {
      const moveBtn = e.target.closest('button[data-queue-move]');
      if (moveBtn) {
        await window.api.queue.move(
          parseInt(moveBtn.dataset.instance, 10),
          parseInt(moveBtn.dataset.index, 10),
          parseInt(moveBtn.dataset.queueMove, 10)
        );
        return; // queue:changed push re-renders
      }
      const removeBtn = e.target.closest('button[data-queue-remove]');
      if (removeBtn) {
        await window.api.queue.remove(
          parseInt(removeBtn.dataset.instance, 10),
          parseInt(removeBtn.dataset.index, 10)
        );
        return;
      }
      const nextBtn = e.target.closest('button[data-queue-next]');
      if (nextBtn) {
        const inst = parseInt(nextBtn.dataset.queueNext, 10);
        nextBtn.disabled = true;
        showToast(`Loading next queued match on Server ${inst}…`, 'info');
        const res = await window.api.queue.loadNext(inst);
        if (res.success) showToast(`Loaded ${res.loaded.team1} vs ${res.loaded.team2} on Server ${inst}`, 'success');
        else showToast(`Failed: ${res.error}`, 'danger');
        this.refreshAll();
        return;
      }
      const copyBtn = e.target.closest('button[data-copy]');
      if (copyBtn) {
        const text = decodeURIComponent(copyBtn.dataset.copy);
        navigator.clipboard.writeText(text).then(
          () => showToast(`Copied: ${text}`, 'success'),
          () => showToast('Copy failed', 'danger')
        );
        return;
      }
      const gotvBtn = e.target.closest('button[data-gotv]');
      if (gotvBtn) {
        this.gotvCmd(parseInt(gotvBtn.dataset.instance, 10), gotvBtn.dataset.gotv);
        return;
      }
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const inst = parseInt(btn.dataset.instance, 10);
      if (!Number.isFinite(inst)) return;
      const actions = {
        start: () => this.startServer(inst),
        stop: () => this.stopServer(inst),
        restart: () => this.restartServer(inst),
        remove: () => this.removeServer(inst)
      };
      actions[btn.dataset.act]?.();
    });

    // Queue panels re-render on every queue change; batch progress streams
    // into the console under Quick Actions.
    window.api.queue.onChanged((queues) => this.refreshQueues(queues));
    window.api.queue.onBatchLog(({ instance, message }) => {
      const log = document.getElementById('batch-log');
      if (!log) return;
      log.classList.remove('hidden');
      const line = document.createElement('div');
      line.textContent = `[Server ${instance}] ${message}`;
      log.appendChild(line);
      log.scrollTop = log.scrollHeight;
    });

    // Live score/phase pushes update the match line the moment an event
    // arrives — the 5s poll below only reconciles process status.
    window.api.match.onEvent(({ instance, live }) => {
      const info = this._loaded && this._loaded[instance];
      if (!info || !live || String(live.matchid) !== String(info.matchid)) return;
      const merged = { ...info };
      if (live.phase) merged.phase = live.phase;
      if (live.team1Score != null) merged.team1Score = live.team1Score;
      if (live.team2Score != null) merged.team2Score = live.team2Score;
      this._loaded[instance] = merged;
      this.updateMatchUI(instance, merged);
    });

    await this.renderCards();
    await this.refreshAll();
    this._interval = setInterval(() => this.refreshAll(), 5000);
  },

  // Pick up servers added/removed elsewhere (Settings) when navigating back,
  // and resume the status poll stopped by onHide.
  async onShow() {
    if (!this._interval) {
      this._interval = setInterval(() => this.refreshAll(), 5000);
    }
    await this.renderCards();
    await this.refreshAll();
  },

  // The SPA router hides pages rather than destroying them — without this,
  // the 5s status poll (netstat + tasklist per server) ran forever from
  // every page.
  onHide() {
    if (this._interval) {
      clearInterval(this._interval);
      this._interval = null;
    }
  },

  destroy() {
    this.onHide();
  },

  async addServer() {
    const result = await window.api.instances.add();
    if (result.success) {
      showToast(`Server ${result.instance} added — set its ports and passwords in Settings`, 'success');
      await this.renderCards();
      await this.refreshAll();
      updateNavStatus();
    } else {
      showToast(`Failed: ${result.error}`, 'danger');
    }
  },

  async removeServer(instance) {
    if (this._instances.length <= 1) {
      showToast('At least one server must remain', 'danger');
      return;
    }
    const proceed = await showConfirm(
      `Remove Server ${instance} from the dashboard? Its entry (ports, passwords) is deleted from config.json. Demos and logs on disk are kept.`,
      { title: 'Remove server', confirmLabel: 'Remove', danger: true }
    );
    if (!proceed) return;
    const result = await window.api.instances.remove(instance);
    if (result.success) {
      showToast(`Server ${instance} removed`, 'info');
      await this.renderCards();
      await this.refreshAll();
      updateNavStatus();
    } else {
      showToast(`Failed: ${result.error}`, 'danger');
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

  async restartServer(instance) {
    const proceed = await showConfirm(
      `Restart Server ${instance}? Anyone connected will be dropped.`,
      { title: 'Restart server', confirmLabel: 'Restart', danger: true }
    );
    if (!proceed) return;
    showToast(`Restarting Server ${instance}…`, 'info');
    const stopResult = await window.api.server.stop(instance);
    if (!stopResult.success) {
      showToast(`Stop failed: ${stopResult.error}`, 'danger');
      return;
    }
    // Give the OS a moment to release the port before starting again
    await new Promise(r => setTimeout(r, 2000));
    const result = await window.api.server.start(instance);
    if (result.success) {
      showToast(`Server ${instance} restarted (PID: ${result.pid})`, 'success');
    } else {
      showToast(`Restart failed on start: ${result.error}`, 'danger');
    }
    this.refreshAll();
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
    this._statuses = statuses;
    for (const inst of this._instances) {
      this.updateUI(inst, statuses[inst]);
    }

    // System monitoring
    const usage = await window.api.monitor.getUsage();
    for (const inst of this._instances) {
      const monEl = document.getElementById(`server${inst}-monitor`);
      if (monEl && usage[inst]) {
        monEl.innerHTML = `<span>Memory: ${usage[inst].memoryMB} MB | CPU Time: ${usage[inst].cpuTime}s</span>`;
      } else if (monEl) {
        monEl.innerHTML = `<span>Memory: -- | CPU Time: --</span>`;
      }
    }

    // Loaded-match display (per instance); kept as the baseline that
    // match-event pushes patch between polls.
    const loaded = await window.api.match.getLoadedAll();
    this._loaded = loaded;
    for (const inst of this._instances) {
      this.updateMatchUI(inst, loaded[inst]);
    }

    await this.refreshQueues();
  },

  // Batch start: fire the IPC and let batch:log lines narrate progress.
  async batchStart() {
    const proceed = await showConfirm(
      'Start every server that has a queued match and nothing loaded, and load its first queued match?',
      { title: 'Start round', confirmLabel: 'Start Round' }
    );
    if (!proceed) return;
    const log = document.getElementById('batch-log');
    if (log) { log.innerHTML = ''; log.classList.remove('hidden'); }
    const res = await window.api.queue.batchStart();
    if (!res.success) {
      showToast(res.error, 'danger');
      return;
    }
    const ok = res.results.filter(r => r.success).length;
    const failed = res.results.filter(r => !r.success);
    showToast(`Round started: ${ok}/${res.results.length} server(s) loaded`, failed.length ? 'danger' : 'success');
    for (const f of failed) showToast(`Server ${f.instance}: ${f.error}`, 'danger');
    this.refreshAll();
  },

  updateMatchUI(instance, info) {
    const el = document.getElementById(`server${instance}-match`);
    if (!el) return;

    const running = !!(this._statuses && this._statuses[instance] && this._statuses[instance].running);

    // Re-rendering wipes user input (restore round) and button focus, so skip
    // when nothing visible changed. Score/phase changes still re-render.
    const sig = JSON.stringify([
      info && info.filename, info && info.matchid, info && info.phase,
      info && info.team1Score, info && info.team2Score,
      info && info.mismatch, running
    ]);
    if (this._matchSig && this._matchSig[instance] === sig) return;
    this._matchSig = this._matchSig || {};
    this._matchSig[instance] = sig;

    // Preserve a half-typed restore round across re-renders
    const restoreEl = document.getElementById(`restore-round-${instance}`);
    const restoreVal = restoreEl ? restoreEl.value : '';

    if (!info) {
      el.innerHTML = running
        ? `<span>Match: <em>none loaded</em></span>
           <div class="match-controls">
             <button class="btn btn-secondary btn-sm" onclick="pages.servers.adminCmd(${instance}, 'prac')" title="css_prac — enable practice mode (grenades, infinite ammo, respawn)">Practice Mode</button>
             <button class="btn btn-secondary btn-sm" onclick="pages.servers.adminCmd(${instance}, 'exitprac')" title="css_exitprac — leave practice mode">Exit Practice</button>
           </div>`
        : `<span>Match: <em>none loaded</em></span>`;
      return;
    }

    const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({
      '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
    }[c]));
    const format = info.numMaps ? `Bo${esc(info.numMaps)}` : (info.external ? 'external' : '?');
    const when = info.loadedAt ? new Date(info.loadedAt).toLocaleTimeString() : '';
    const phase = info.phase ? `<span class="text-muted">[${esc(info.phase)}]</span>` : '';
    const score = (info.team1Score != null && info.team2Score != null)
      ? ` <strong class="text-accent">${esc(info.team1Score)}&nbsp;:&nbsp;${esc(info.team2Score)}</strong>`
      : '';
    const mismatch = info.mismatch
      ? ` <span style="color:var(--warning,#f0ad4e)" title="Live matchid ${esc(info.liveMatchid)} differs from dashboard's ${esc(info.matchid)}">&#9888; drift</span>`
      : '';
    const tooltip = info.external
      ? `external matchid ${esc(info.matchid)}`
      : `${esc(info.filename)} (matchid ${esc(info.matchid)}, loaded ${esc(when)})`;
    el.innerHTML = `
      <span title="${tooltip}">
        Match: <strong>${esc(info.filename)}</strong> &mdash; ${esc(info.team1)} vs ${esc(info.team2)}${score} (${format}) ${phase}${mismatch}
      </span>
      <div class="match-controls">
        <button class="btn btn-secondary btn-sm" onclick="pages.servers.adminCmd(${instance}, 'forceready')" title="css_forceready — mark all teams ready">Force Ready</button>
        <button class="btn btn-secondary btn-sm" onclick="pages.servers.adminCmd(${instance}, 'start')" title="css_start — force start the match">Force Start</button>
        <button class="btn btn-secondary btn-sm" onclick="pages.servers.adminCmd(${instance}, 'skipveto')" title="css_skipveto — skip the map veto">Skip Veto</button>
        <button class="btn btn-secondary btn-sm" onclick="pages.servers.adminCmd(${instance}, 'knife')" title="css_roundknife — toggle knife round">Knife</button>
        <button class="btn btn-secondary btn-sm" onclick="pages.servers.adminCmd(${instance}, 'playout')" title="css_playout — play all rounds, no clinch">Playout</button>
        <button class="btn btn-secondary btn-sm" onclick="pages.servers.adminCmd(${instance}, 'pause')" title="css_forcepause — admin technical pause">Pause</button>
        <button class="btn btn-secondary btn-sm" onclick="pages.servers.adminCmd(${instance}, 'unpause')" title="css_forceunpause — lift the pause">Unpause</button>
      </div>
      <div class="match-controls">
        <input type="number" class="form-input restore-input" id="restore-round-${instance}" placeholder="rnd #" min="0" title="Round number to restore">
        <button class="btn btn-secondary btn-sm" onclick="pages.servers.adminCmd(${instance}, 'restore')" title="css_restore — restore the round backup">Restore Round</button>
        <button class="btn btn-danger btn-sm" onclick="pages.servers.endMatch(${instance})" title="Send matchzy_endmatch to the server">End Match</button>
        <button class="btn btn-secondary btn-sm" onclick="pages.servers.clearMatch(${instance})" title="Clear the dashboard marker only">Clear</button>
      </div>
    `;

    const newRestoreEl = document.getElementById(`restore-round-${instance}`);
    if (newRestoreEl && restoreVal) newRestoreEl.value = restoreVal;
  },

  async adminCmd(instance, action) {
    let arg;
    if (action === 'restore') {
      const input = document.getElementById(`restore-round-${instance}`);
      arg = input ? input.value.trim() : '';
      if (!arg) {
        showToast('Enter a round number to restore', 'danger');
        return;
      }
    }
    const result = await window.api.match.adminCommand(instance, action, arg);
    if (result.success) {
      const detail = (result.response || '').trim().split('\n')[0];
      showToast(`Server ${instance}: ${result.command}${detail ? ` — ${detail.slice(0, 120)}` : ''}`, 'success');
      if (action === 'restore') {
        const input = document.getElementById(`restore-round-${instance}`);
        if (input) input.value = '';
      }
    } else {
      showToast(`Failed: ${result.error}`, 'danger');
    }
  },

  async gotvCmd(instance, action) {
    let arg;
    if (action === 'delay') {
      const input = document.getElementById(`tv-delay-${instance}`);
      arg = input ? input.value.trim() : '';
      if (!arg) {
        showToast('Enter a GOTV delay in seconds first', 'danger');
        return;
      }
    }
    const result = await window.api.gotv.command(instance, action, arg);
    if (result.success) {
      const detail = (result.response || '').trim().split('\n').slice(0, 3).join(' · ');
      showToast(`Server ${instance}: ${result.command}${detail ? ` — ${detail.slice(0, 160)}` : ''}`, 'success');
    } else {
      showToast(`Failed: ${result.error}`, 'danger');
    }
  },

  async clearMatch(instance) {
    await window.api.match.clearLoaded(instance);
    this.updateMatchUI(instance, null);
  },

  async endMatch(instance) {
    const proceed = await showConfirm(
      `End the current match on Server ${instance}? This sends matchzy_endmatch over RCON.`,
      { title: 'End match', confirmLabel: 'End Match', danger: true }
    );
    if (!proceed) return;
    const result = await window.api.match.endMatch(instance);
    if (result.success) {
      showToast(`Match ended on Server ${instance}`, 'info');
      this.updateMatchUI(instance, null);
    } else {
      showToast(`Failed: ${result.error}`, 'danger');
    }
  },

  updateUI(instance, status) {
    const dot = document.getElementById(`status-dot-${instance}`);
    const text = document.getElementById(`status-text-${instance}`);
    const info = document.getElementById(`server${instance}-info`);

    if (!dot || !status) return;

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
