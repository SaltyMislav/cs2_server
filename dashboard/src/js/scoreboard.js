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
      this.refresh(); // Refresh scoreboard on new event
    });

    this._interval = setInterval(() => this.refresh(), 5000);
    await this.refresh();
    await this.loadWebhookEvents();
  },

  destroy() {
    if (this._interval) {
      clearInterval(this._interval);
      this._interval = null;
    }
  },

  async refresh() {
    const result = await window.api.scoreboard.getStatus(this._currentInstance);
    const container = document.getElementById('scoreboard-content');
    if (!container) return;

    if (!result.success || !result.response) {
      container.innerHTML = '<div class="empty-state"><p>Cannot reach server. Connect RCON first.</p></div>';
      return;
    }

    const status = this.parseGet5Status(result.response);
    if (!status || !status.matchid) {
      container.innerHTML = '<div class="empty-state"><p>No active match on this server.</p></div>';
      return;
    }

    container.innerHTML = this.renderScoreboard(status);
  },

  parseGet5Status(text) {
    // get5_status returns key-value pairs or JSON depending on version
    try {
      // Try JSON parse first (newer get5 versions)
      const json = JSON.parse(text);
      return json;
    } catch {
      // Parse text format
      const status = {};
      const lines = text.split('\n');
      for (const line of lines) {
        const match = line.match(/^(\w+):\s*(.+)$/);
        if (match) {
          status[match[1].toLowerCase()] = match[2].trim();
        }
      }
      return status;
    }
  },

  renderScoreboard(status) {
    const team1Name = status.team1_name || status.team1?.name || 'Team 1';
    const team2Name = status.team2_name || status.team2?.name || 'Team 2';
    const team1Score = status.team1_series_score || status.team1?.series_score || 0;
    const team2Score = status.team2_series_score || status.team2?.series_score || 0;
    const mapName = status.map || status.gamestate?.map || '--';
    const gamePhase = status.gamestate_phase || status.gamestate?.phase || '--';
    const matchId = status.matchid || '--';
    const team1MapScore = status.team1_score || status.gamestate?.team1_score || 0;
    const team2MapScore = status.team2_score || status.gamestate?.team2_score || 0;

    return `
      <div class="scoreboard-container">
        <div class="match-info">
          Match: ${matchId} | Map: ${mapName} | Phase: ${gamePhase}
        </div>

        <div class="score-display">
          <div class="team-score ct">
            <div class="team-name">${team1Name}</div>
            <div class="score">${team1MapScore}</div>
          </div>
          <div class="score-separator">:</div>
          <div class="team-score t">
            <div class="team-name">${team2Name}</div>
            <div class="score">${team2MapScore}</div>
          </div>
        </div>

        <div class="map-scores">
          <div class="map-score">Series: ${team1Score} - ${team2Score}</div>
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
