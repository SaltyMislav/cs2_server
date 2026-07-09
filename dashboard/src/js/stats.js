// =============================================================================
// Stats Page - View player stats from past matches
// =============================================================================

registerPage('stats', {
  render() {
    return `
      <div class="page-header">
        <h2>Player Stats</h2>
        <p>View statistics from completed matches</p>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Match Stats Files</h3>
          <button class="btn btn-secondary btn-sm" id="refresh-stats">Refresh</button>
        </div>
        <div id="stats-file-list">Loading...</div>
      </div>

      <div class="card hidden" id="stats-detail-card">
        <div class="card-header">
          <h3 id="stats-detail-title">--</h3>
          <button class="btn btn-secondary btn-sm" id="close-stats">Close</button>
        </div>
        <div id="stats-detail-content"></div>
      </div>
    `;
  },

  async init() {
    document.getElementById('refresh-stats').onclick = () => this.loadFileList();
    document.getElementById('close-stats').onclick = () => {
      document.getElementById('stats-detail-card').classList.add('hidden');
    };
    document.getElementById('stats-file-list').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-filename]');
      if (btn) this.viewStats(btn.dataset.filename);
    });
    await this.loadFileList();
  },

  async loadFileList() {
    const files = await window.api.stats.list();
    const container = document.getElementById('stats-file-list');

    if (files.length === 0) {
      container.innerHTML = '<div class="empty-state"><p>No stats files found. Complete a match to generate stats.</p></div>';
      return;
    }

    container.innerHTML = `
      <table class="table">
        <thead><tr><th>File</th><th>Modified</th><th>Size</th><th></th></tr></thead>
        <tbody>
          ${files.map(f => `
            <tr>
              <td style="font-family:var(--font-mono);font-size:12px">${escapeHtml(f.filename)}</td>
              <td class="text-muted" style="font-size:12px">${formatDate(f.modified)}</td>
              <td class="text-muted" style="font-size:12px">${formatSize(f.size)}</td>
              <td><button class="btn btn-primary btn-sm" data-filename="${escapeHtml(f.filename)}">View</button></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  },

  async viewStats(filename) {
    const result = await window.api.stats.load(filename);
    if (!result.success) {
      showToast('Failed to load stats: ' + result.error, 'danger');
      return;
    }

    document.getElementById('stats-detail-title').textContent = filename;
    document.getElementById('stats-detail-card').classList.remove('hidden');

    const content = document.getElementById('stats-detail-content');
    const data = result.data;

    // get5 stats JSON has various formats - render what we find
    if (data.team1 && data.team2) {
      content.innerHTML = this.renderTeamStats(data);
    } else {
      // Fallback: pretty-print the JSON
      content.innerHTML = `<pre style="font-family:var(--font-mono);font-size:12px;color:var(--text-secondary);white-space:pre-wrap">${escapeHtml(JSON.stringify(data, null, 2))}</pre>`;
    }
  },

  renderTeamStats(data) {
    const renderPlayers = (team, teamName) => {
      const players = team.players || {};
      const rows = Object.entries(players).map(([steamid, p]) => {
        const name = p.name || steamid;
        const kills = p.kills || 0;
        const deaths = p.deaths || 0;
        const assists = p.assists || 0;
        const damage = p.damage || 0;
        const rounds = p.rounds_played || 1;
        const adr = (damage / Math.max(rounds, 1)).toFixed(1);
        const kd = deaths > 0 ? (kills / deaths).toFixed(2) : kills.toFixed(2);
        return `<tr>
          <td>${escapeHtml(name)}</td>
          <td>${kills}</td>
          <td>${deaths}</td>
          <td>${assists}</td>
          <td>${adr}</td>
          <td>${kd}</td>
        </tr>`;
      });

      return `
        <h4 class="mb-8 mt-16">${escapeHtml(teamName)}</h4>
        <table class="table">
          <thead><tr><th>Player</th><th>K</th><th>D</th><th>A</th><th>ADR</th><th>K/D</th></tr></thead>
          <tbody>${rows.join('')}</tbody>
        </table>
      `;
    };

    return renderPlayers(data.team1, data.team1.name || 'Team 1') +
           renderPlayers(data.team2, data.team2.name || 'Team 2');
  }
});
