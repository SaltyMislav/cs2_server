// =============================================================================
// Scoreboard Page - Live match scoreboard
// =============================================================================

registerPage('scoreboard', {
  _interval: null,
  _currentInstance: 1,

  render() {
    return `
      <div class="page-header">
        <h2>Live Scoreboard</h2>
        <p>Real-time match scores from your servers</p>
      </div>

      <div class="tabs"></div>

      <div class="card">
        <div id="scoreboard-content">
          <div class="empty-state">
            <p>Checking servers…</p>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Webhook Events</h3>
          <button class="btn btn-secondary btn-sm" id="clear-events">Clear</button>
        </div>
        <div id="webhook-events" style="max-height:300px;overflow-y:auto">
          <div class="empty-state"><p>No events yet</p></div>
        </div>
      </div>
    `;
  },

  async _renderTabs() {
    const active = await renderInstanceTabs('scoreboard', this._currentInstance, (inst) => {
      this._currentInstance = inst;
      this.refresh();
    });
    if (active !== this._currentInstance) {
      // Previously selected server was removed — fall back to the first one.
      this._currentInstance = active;
    }
  },

  async init() {
    await this._renderTabs();

    document.getElementById('clear-events').onclick = () => {
      document.getElementById('webhook-events').innerHTML = '<div class="empty-state"><p>No events</p></div>';
    };

    // Raw feed of every event (the list at the bottom of the page).
    window.api.webhook.onEvent((event) => this.addWebhookEvent(event));

    // Score/phase changes arrive as typed pushes carrying a folded live
    // snapshot — patch the scoreboard straight from the event instead of
    // re-probing the server over RCON on every round.
    window.api.match.onEvent(({ instance, event, live }) => {
      if (instance !== this._currentInstance) return;
      this._applyLive(event, live);
    });

    await this.refresh();
    await this.loadWebhookEvents();

    // The router only fires onShow for cached pages; start polling on the
    // first visit too.
    this.onShow();
  },

  // Called by the SPA router when this page becomes visible
  onShow() {
    if (!this._interval) {
      this._interval = setInterval(() => this.refresh(), 10000);
    }
    this._renderTabs().then(() => this.refresh());
  },

  // Called by the SPA router when navigating away from this page
  onHide() {
    if (this._interval) {
      clearInterval(this._interval);
      this._interval = null;
    }
  },

  destroy() {
    this.onHide();
  },

  _esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({
      '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
    }[c]));
  },

  async refresh() {
    const instance = this._currentInstance;
    const result = await window.api.scoreboard.getMatch(instance);
    const container = document.getElementById('scoreboard-content');
    if (!container || instance !== this._currentInstance) return;
    // Baseline for event-push patches (_applyLive) until the next probe.
    this._lastResult = { instance, result };

    if (!result.success) {
      container.innerHTML = `
        <div class="empty-state">
          <p>Server ${instance} is not reachable.</p>
          <p class="text-muted" style="font-size:12px;margin-top:8px">
            Start it on the Servers page — the scoreboard connects automatically.
          </p>
        </div>`;
      return;
    }

    const meta = result.statusRaw ? this.parseStatusMeta(result.statusRaw) : {};
    container.innerHTML = this.renderScoreboard(
      result.live, result.stored, meta, result.players || [], result.expected || null
    );
    this._maybeCheckinToast(result.stored, result.players || [], result.expected || null);
  },

  // Patch the scoreboard from a typed event's live snapshot. No RCON — the
  // last probed result is the baseline and the event supplies what changed.
  // The 10s poll (and the probes triggered on series start/end below, which
  // change the roster) keep the baseline honest.
  _applyLive(event, live) {
    const cached = this._lastResult;
    if (!cached || cached.instance !== this._currentInstance || !cached.result.success) {
      this.refresh();
      return;
    }
    const type = event && (event.type || event.event);
    if (type === 'series_start' || type === 'series_end' || type === 'going_live') {
      this.refresh(); // roster/phase structure changed — background re-sync
    }
    if (!live) return;
    const merged = { ...(cached.result.live || {}) };
    for (const k of ['matchid', 'phase', 'team1', 'team2', 'team1Score', 'team2Score', 'team1Series', 'team2Series']) {
      if (live[k] != null) merged[k] = live[k];
    }
    cached.result.live = merged;
    const container = document.getElementById('scoreboard-content');
    if (!container) return;
    const meta = cached.result.statusRaw ? this.parseStatusMeta(cached.result.statusRaw) : {};
    container.innerHTML = this.renderScoreboard(
      merged, cached.result.stored, meta, cached.result.players || [], cached.result.expected || null
    );
  },

  // hostname/map only — the player roster comes from the structured
  // scoreboard payload (status_json in main), not from parsing status text.
  parseStatusMeta(text) {
    const meta = {};
    for (const line of text.split('\n')) {
      const m = line.match(/^(\w+)\s*:\s*(.+)$/);
      if (m) meta[m[1].toLowerCase().trim()] = m[2].trim();
    }
    return meta;
  },

  // Chips comparing the loaded match config's rosters against who is
  // actually connected — kills the "is everyone on yet?" shoulder-surf.
  _checkinSection(expected, players) {
    if (!expected) return '';
    const esc = (v) => this._esc(v);
    const connected = new Set(players.map(p => p.steamid64));
    const teamHtml = (team) => {
      if (!team || !team.players || team.players.length === 0) return '';
      const here = team.players.filter(p => connected.has(p.steamid64)).length;
      const total = team.players.length;
      const chips = team.players.map(p => {
        const on = connected.has(p.steamid64);
        return `<span title="${esc(p.steamid64)}" style="display:inline-block;padding:2px 10px;margin:2px;border-radius:12px;font-size:12px;
          ${on ? 'background:color-mix(in srgb, var(--success) 18%, transparent);color:var(--success)'
               : 'background:var(--bg-hover, rgba(128,128,128,.12));color:var(--text-muted)'}">
          ${on ? '&#10003; ' : ''}${esc(p.name || p.steamid64)}</span>`;
      }).join('');
      const state = here === total
        ? `<span class="text-success">${here}/${total} ready</span>`
        : `<span style="color:var(--warning,#d29922)">${here}/${total}</span>`;
      return `<div style="margin-top:6px"><strong>${esc(team.name)}</strong> ${state}<div>${chips}</div></div>`;
    };
    const html = teamHtml(expected.team1) + teamHtml(expected.team2);
    if (!html) return '';
    return `<div class="server-players"><h4>Check-in</h4>${html}</div>`;
  },

  // One toast per match when both rosters are fully connected.
  _maybeCheckinToast(stored, players, expected) {
    if (!expected || !stored || stored.matchid == null) return;
    const teams = [expected.team1, expected.team2].filter(t => t && t.players && t.players.length);
    if (teams.length === 0) return;
    const connected = new Set(players.map(p => p.steamid64));
    const allIn = teams.every(t => t.players.every(p => connected.has(p.steamid64)));
    if (allIn && this._checkinToastedFor !== String(stored.matchid)) {
      this._checkinToastedFor = String(stored.matchid);
      showToast(`All players connected on Server ${this._currentInstance} — rosters complete`, 'success');
    }
  },

  renderScoreboard(live, stored, status, players, expected) {
    const esc = (v) => this._esc(v);
    const hostname = status.hostname || '--';
    // `status` reports the map as e.g. "de_mirage" or a workshop path
    const map = (status.map || '--').split(/[\s/\\]+/).pop();

    const playersStr = players.length > 0
      ? players.map(p => `<div class="player-item">${esc(p.name)}${p.ping != null ? ` <span class="text-muted" style="font-size:11px">${esc(p.ping)} ms</span>` : ''}</div>`).join('')
      : '<div class="empty-state"><p>No players connected</p></div>';
    const playersSection = `
      ${this._checkinSection(expected, players)}
      <div class="server-players">
        <h4>Players (${players.length})</h4>
        ${playersStr}
      </div>`;

    const matchLoaded = live && live.matchid != null && live.phase && live.phase !== 'none';
    if (!matchLoaded) {
      return `
        <div class="scoreboard-container">
          <div class="match-info">${esc(hostname)} | Map: ${esc(map)}</div>
          <div class="empty-state" style="padding:20px">
            <p>No match loaded on Server ${this._currentInstance}.</p>
            <p class="text-muted" style="font-size:12px;margin-top:8px">
              Load one from the Matches page and scores will appear here.
            </p>
          </div>
          ${playersSection}
        </div>
      `;
    }

    const team1 = live.team1 || (stored && stored.team1) || 'Team 1';
    const team2 = live.team2 || (stored && stored.team2) || 'Team 2';
    const hasScores = live.team1Score != null && live.team2Score != null;
    const s1 = hasScores ? live.team1Score : '–';
    const s2 = hasScores ? live.team2Score : '–';
    const phase = live.phase ? `<span class="text-accent">[${esc(live.phase)}]</span>` : '';

    // Series pills: current map number is derivable from series scores
    // (maps decided so far + 1); both fields are absent on older MatchZy.
    const numMaps = stored && stored.numMaps;
    const hasSeries = live.team1Series != null && live.team2Series != null;
    const pills = [];
    if (numMaps > 1 && hasSeries) {
      const mapNo = Math.min(live.team1Series + live.team2Series + 1, numMaps);
      pills.push(`<span class="map-score active">Map ${mapNo} of ${numMaps} — ${esc(map)}</span>`);
      pills.push(`<span class="map-score">Series ${esc(live.team1Series)} : ${esc(live.team2Series)}</span>`);
    } else if (numMaps > 1) {
      pills.push(`<span class="map-score active">Bo${esc(numMaps)} — ${esc(map)}</span>`);
    } else {
      pills.push(`<span class="map-score active">${esc(map)}</span>`);
    }

    return `
      <div class="scoreboard-container">
        <div class="match-info">${esc(hostname)} ${phase}</div>
        <div class="score-display">
          <div class="team-score">
            <div class="team-name">${esc(team1)}</div>
            <div class="score">${esc(s1)}</div>
          </div>
          <div class="score-separator">:</div>
          <div class="team-score">
            <div class="team-name">${esc(team2)}</div>
            <div class="score">${esc(s2)}</div>
          </div>
        </div>
        ${hasScores ? '' : '<p class="text-muted" style="font-size:12px;margin-bottom:12px">This MatchZy build does not report live scores over RCON — phase and teams shown instead.</p>'}
        <div class="map-scores">${pills.join('')}</div>
        ${playersSection}
      </div>
    `;
  },

  async loadWebhookEvents() {
    const events = await window.api.webhook.getEvents();
    if (events && events.length > 0) {
      const container = document.getElementById('webhook-events');
      container.innerHTML = events.slice(0, 50).map(e => this.renderEvent(e)).join('');
    }
  },

  addWebhookEvent(event) {
    const container = document.getElementById('webhook-events');
    if (!container) return;
    if (container.querySelector('.empty-state')) {
      container.innerHTML = '';
    }
    const div = document.createElement('div');
    div.innerHTML = this.renderEvent(event);
    container.prepend(div.firstElementChild);
  },

  renderEvent(event) {
    const type = event.event || event.type || 'unknown';
    const time = event.timestamp ? new Date(event.timestamp).toLocaleTimeString() : '--';
    return `
      <div class="event-item">
        <span class="event-type">${this._esc(type)}</span>
        <span class="event-time">${time}</span>
      </div>
    `;
  }
});
