// =============================================================================
// Stats Page - Full player stats computed from recorded match events
// (kills through KAST, multi-kills, clutches, first duels, HLTV-1.0 rating)
// =============================================================================

registerPage('stats', {
  _stats: null, // loaded series stats

  render() {
    return `
      <div class="page-header">
        <h2>Player Stats</h2>
        <p>Per-map and series stats from recorded matches — click a player for their cross-match record</p>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Recorded Series</h3>
          <button class="btn btn-secondary btn-sm" id="refresh-stats">Refresh</button>
        </div>
        <div id="stats-series-list">Loading…</div>
      </div>

      <div class="card hidden" id="stats-detail-card">
        <div class="card-header">
          <h3 id="stats-detail-title">--</h3>
          <div class="btn-group">
            <button class="btn btn-secondary btn-sm" id="export-stats-csv" title="Series stats table as CSV">Export CSV</button>
            <button class="btn btn-secondary btn-sm" id="close-stats">Close</button>
          </div>
        </div>
        <div id="stats-detail-content"></div>
      </div>

      <div class="card hidden" id="stats-player-card">
        <div class="card-header">
          <h3 id="stats-player-title">--</h3>
          <button class="btn btn-secondary btn-sm" id="close-player">Close</button>
        </div>
        <div id="stats-player-content"></div>
      </div>
    `;
  },

  async init() {
    document.getElementById('refresh-stats').onclick = () => this.loadList();
    document.getElementById('close-stats').onclick = () => {
      document.getElementById('stats-detail-card').classList.add('hidden');
      this._stats = null;
    };
    document.getElementById('close-player').onclick = () =>
      document.getElementById('stats-player-card').classList.add('hidden');
    document.getElementById('export-stats-csv').onclick = () => this.exportCsv();
    document.getElementById('stats-series-list').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-matchid]');
      if (btn) this.viewSeries(btn.dataset.matchid);
    });
    // Player names in any stats table open the cross-match view.
    document.querySelector('[data-page-name="stats"]').addEventListener('click', (e) => {
      const link = e.target.closest('[data-player-sid]');
      if (link) this.viewPlayer(link.dataset.playerSid);
    });
    await this.loadList();
  },

  onShow() {
    this.loadList();
  },

  async loadList() {
    const res = await window.api.stats.list();
    const container = document.getElementById('stats-series-list');
    if (!container) return;
    if (!res.success) {
      container.innerHTML = `<div class="empty-state"><p>Stats unavailable: ${escapeHtml(res.error)}</p></div>`;
      return;
    }
    if (res.series.length === 0) {
      container.innerHTML = `<div class="empty-state">
        <p>No matches with stats yet.</p>
        <p class="text-muted" style="font-size:12px;margin-top:8px">
          Stats are captured automatically from match events while a match with live events plays out.
        </p>
      </div>`;
      return;
    }
    container.innerHTML = `
      <table class="table">
        <thead><tr><th>Started</th><th>Match</th><th>Series</th><th>Maps</th><th></th></tr></thead>
        <tbody>
          ${res.series.map(s => `
            <tr>
              <td class="text-muted" style="font-size:12px;white-space:nowrap">${s.startedAt ? formatDate(s.startedAt) : '--'}</td>
              <td><strong>${escapeHtml(s.team1)}</strong> vs <strong>${escapeHtml(s.team2)}</strong></td>
              <td style="font-variant-numeric:tabular-nums">${s.team1SeriesScore != null ? `${s.team1SeriesScore} : ${s.team2SeriesScore}` : (s.complete ? '?' : 'live')}</td>
              <td class="text-muted" style="font-size:12px">${s.mapsWithStats}</td>
              <td><button class="btn btn-primary btn-sm" data-matchid="${escapeHtml(s.matchid)}">View</button></td>
            </tr>`).join('')}
        </tbody>
      </table>`;
  },

  // One stats table (used for the series rollup and each map).
  _table(teamName, players) {
    const cols = [
      ['kills', 'K', 'Kills'], ['deaths', 'D', 'Deaths'], ['assists', 'A', 'Assists'],
      ['diff', '+/-', 'Kill–death difference'], ['kd', 'K/D', 'Kills per death'],
      ['adr', 'ADR', 'Average damage per round'], ['hsPct', 'HS%', 'Headshot kill percentage'],
      ['kastPct', 'KAST', '% of rounds with a kill, assist, survival, or trade'],
      ['firstKills', 'FK', 'First kills (opening duels won)'], ['firstDeaths', 'FD', 'First deaths'],
      ['tradeKills', 'TK', 'Trade kills'], ['multiKills', 'MK', 'Multi-kill rounds (2k+)'],
      ['clutches', '1vX', 'Clutch rounds won (1v1–1v5)'],
      ['utilityDamage', 'UD', 'Utility damage'], ['enemiesFlashed', 'EF', 'Enemies flashed'],
      ['mvp', 'MVP', 'Round MVPs'], ['rating', 'Rating', 'HLTV 1.0 rating']
    ];
    const rows = players.map(p => `
      <tr>
        <td><a href="#" data-player-sid="${escapeHtml(p.steamid)}" title="${escapeHtml(p.steamid)} — cross-match record" style="color:var(--accent);text-decoration:none">${escapeHtml(p.name)}</a></td>
        ${cols.map(([key]) => {
          const v = p[key];
          const str = key === 'hsPct' || key === 'kastPct' ? `${v}%` : key === 'diff' && v > 0 ? `+${v}` : String(v);
          const strong = key === 'rating' ? (v >= 1.1 ? 'var(--success)' : v < 0.9 ? 'var(--danger)' : 'inherit') : null;
          return `<td style="font-variant-numeric:tabular-nums${strong ? `;color:${strong};font-weight:600` : ''}">${escapeHtml(str)}</td>`;
        }).join('')}
      </tr>`).join('');
    return `
      <h4 class="mb-8 mt-16">${escapeHtml(teamName)}</h4>
      <div style="overflow-x:auto">
        <table class="table" style="font-size:12px">
          <thead><tr><th>Player</th>${cols.map(([, label, tip]) => `<th title="${escapeHtml(tip)}">${label}</th>`).join('')}</tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>`;
  },

  async viewSeries(matchid) {
    const res = await window.api.stats.load(matchid);
    if (!res.success) {
      showToast(`Could not load stats: ${res.error}`, 'danger');
      return;
    }
    const s = this._stats = res.stats;
    document.getElementById('stats-player-card').classList.add('hidden');
    document.getElementById('stats-detail-title').textContent =
      `${s.team1} vs ${s.team2}${s.team1SeriesScore != null ? ` — ${s.team1SeriesScore} : ${s.team2SeriesScore}` : ''}`;
    document.getElementById('stats-detail-card').classList.remove('hidden');

    const seriesSection = s.maps.length > 1
      ? `<h3 class="mt-16">Series (all maps)</h3>
         ${this._table(s.series.team1.name, s.series.team1.players)}
         ${this._table(s.series.team2.name, s.series.team2.players)}`
      : '';
    const mapSections = s.maps.map(m => {
      const score = m.team1.score != null ? ` — ${m.team1.score} : ${m.team2.score}` : '';
      const note = m.source === 'round_end'
        ? ' <span class="text-muted" style="font-size:11px">(map unfinished — stats as of the last completed round)</span>' : '';
      return `
        <h3 class="mt-16">${escapeHtml(m.mapName || `Map ${m.mapNumber + 1}`)}${escapeHtml(score)}${note}</h3>
        ${this._table(s.team1, m.team1.players)}
        ${this._table(s.team2, m.team2.players)}`;
    }).join('');

    document.getElementById('stats-detail-content').innerHTML = `
      <div class="match-info">match ${escapeHtml(s.matchid)}${s.startedAt ? ` · ${formatDate(s.startedAt)}` : ''}${s.complete ? ' · final' : ' · in progress'}</div>
      ${seriesSection}${mapSections}`;
  },

  async viewPlayer(steamid) {
    const res = await window.api.stats.player(steamid);
    if (!res.success) {
      showToast(`No cross-match record: ${res.error}`, 'danger');
      return;
    }
    const p = res.player;
    document.getElementById('stats-player-title').textContent = `${p.name} — ${p.matches} recorded match${p.matches === 1 ? '' : 'es'}`;
    document.getElementById('stats-player-card').classList.remove('hidden');
    const t = p.total;
    document.getElementById('stats-player-content').innerHTML = `
      <div class="match-info">${escapeHtml(p.steamid)} · ${t.rounds} rounds total</div>
      ${this._table('All matches combined', [t])}
      <h4 class="mb-8 mt-16">Per series</h4>
      <div style="overflow-x:auto">
        <table class="table" style="font-size:12px">
          <thead><tr><th>Date</th><th>Playing for</th><th>vs</th><th>Maps</th><th>K</th><th>D</th><th>A</th><th>ADR</th><th>KAST</th><th>Rating</th></tr></thead>
          <tbody>
            ${p.appearances.map(a => `
              <tr>
                <td class="text-muted" style="font-size:12px;white-space:nowrap">${a.startedAt ? formatDate(a.startedAt) : '--'}</td>
                <td>${escapeHtml(a.team || '?')}</td>
                <td>${escapeHtml(a.vs || '?')}</td>
                <td>${a.maps}</td>
                <td>${a.kills}</td><td>${a.deaths}</td><td>${a.assists}</td>
                <td>${a.adr}</td><td>${a.kastPct}%</td>
                <td style="font-weight:600">${a.rating}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
    document.getElementById('stats-player-card').scrollIntoView({ behavior: 'smooth' });
  },

  exportCsv() {
    if (!this._stats) {
      showToast('Open a series first', 'danger');
      return;
    }
    const s = this._stats;
    const esc = (v) => {
      const str = String(v == null ? '' : v);
      return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };
    const fields = ['steamid', 'name', 'rounds', 'kills', 'deaths', 'assists', 'kd', 'adr', 'hsPct',
      'kastPct', 'firstKills', 'firstDeaths', 'tradeKills', 'k2', 'k3', 'k4', 'k5',
      'v1', 'v2', 'v3', 'v4', 'v5', 'utilityDamage', 'enemiesFlashed', 'flashAssists',
      'bombPlants', 'bombDefuses', 'mvp', 'rating'];
    const rows = [['matchid', 'scope', 'team', ...fields]];
    const push = (scope, teamName, players) => {
      for (const p of players) rows.push([s.matchid, scope, teamName, ...fields.map(f => p[f])]);
    };
    push('series', s.series.team1.name, s.series.team1.players);
    push('series', s.series.team2.name, s.series.team2.players);
    for (const m of s.maps) {
      const scope = m.mapName || `map${m.mapNumber + 1}`;
      push(scope, s.team1, m.team1.players);
      push(scope, s.team2, m.team2.players);
    }
    const csv = rows.map(r => r.map(esc).join(',')).join('\r\n') + '\r\n';
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `stats-${String(s.matchid).replace(/[^A-Za-z0-9_-]/g, '_')}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    showToast(`Exported ${rows.length - 1} stat lines`, 'success');
  }
});
