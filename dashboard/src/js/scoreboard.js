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
            <p>No active match. Load a match and connect RCON to see live scores.</p>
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
    const tabs = document.querySelectorAll('.tab');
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
  },

  // Called by the SPA router when this page becomes visible
  onShow() {
    if (!this._interval) {
      this._interval = setInterval(() => this.refresh(), 15000);
    }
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

  async refresh() {
    const result = await window.api.scoreboard.getStatus(this._currentInstance);
    const container = document.getElementById('scoreboard-content');
    if (!container) return;

    if (!result.success || !result.response) {
      container.innerHTML = '<div class="empty-state"><p>Cannot reach server. Connect RCON first.</p></div>';
      return;
    }

    const status = this.parseStatus(result.response);
    if (!status || !status.hostname) {
      container.innerHTML = '<div class="empty-state"><p>Could not parse server status.</p></div>';
      return;
    }

    container.innerHTML = this.renderScoreboard(status);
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

  renderScoreboard(status) {
    const hostname = status.hostname || '--';
    const map = status.map || '--';
    const playersStr = status.players?.length > 0
      ? status.players.map(p => `<div class="player-item">${p.name}</div>`).join('')
      : '<div class="empty-state"><p>No players connected</p></div>';

    // Extract player count from status
    const playersLine = status.players_count || status.players?.length || 0;

    return `
      <div class="scoreboard-container">
        <div class="match-info">
          ${hostname} | Map: ${map}
        </div>
        <div class="server-players">
          <h4>Players (${status.players?.length || 0})</h4>
          ${playersStr}
        </div>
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
        <span class="event-type">${type}</span>
        <span class="event-time">${time}</span>
      </div>
    `;
  }
});
