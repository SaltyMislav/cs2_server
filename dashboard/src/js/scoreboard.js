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

      <div class="tabs">
        <button class="tab active" data-instance="1">Server 1</button>
        <button class="tab" data-instance="2">Server 2</button>
      </div>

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

  async init() {
    const tabs = document.querySelectorAll('[data-page-name="scoreboard"] .tab');
    tabs.forEach(tab => {
      tab.addEventListener('click', () => {
        tabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        this._currentInstance = parseInt(tab.dataset.instance);
        this.refresh();
      });
    });

    document.getElementById('clear-events').onclick = () => {
      document.getElementById('webhook-events').innerHTML = '<div class="empty-state"><p>No events</p></div>';
    };

    // Listen for webhook events
    window.api.webhook.onEvent((event) => {
      this.addWebhookEvent(event);
      this.refresh();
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
    this.refresh();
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

    const status = result.statusRaw ? this.parseStatus(result.statusRaw) : {};
    container.innerHTML = this.renderScoreboard(result.live, result.stored, status);
  },

  parseStatus(text) {
    const status = {};
    const lines = text.split('\n');
    for (const line of lines) {
      const m = line.match(/^(\w+)\s*:\s*(.+)$/);
      if (m) {
        status[m[1].toLowerCase().trim()] = m[2].trim();
      }
    }

    // Parse players from the status output
    const players = [];
    let inPlayers = false;
    for (const line of lines) {
      if (line.includes('#end')) { inPlayers = false; continue; }
      if (inPlayers) {
        const parts = line.trim().split(/\s+/);
        if (parts.length >= 6 && parts[0] !== '#' && !line.includes('BOT')) {
          players.push({ id: parts[0], name: parts[parts.length - 1].replace(/'/g, '') });
        }
      }
      if (line.includes('id') && line.includes('time') && line.includes('ping')) {
        inPlayers = true;
      }
    }
    status.players = players;
    return status;
  },

  renderScoreboard(live, stored, status) {
    const esc = (v) => this._esc(v);
    const hostname = status.hostname || '--';
    // `status` reports the map as e.g. "de_mirage" or a workshop path
    const map = (status.map || '--').split(/[\s/\\]+/).pop();

    const players = status.players || [];
    const playersStr = players.length > 0
      ? players.map(p => `<div class="player-item">${esc(p.name)}</div>`).join('')
      : '<div class="empty-state"><p>No players connected</p></div>';
    const playersSection = `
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
