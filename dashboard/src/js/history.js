// =============================================================================
// History Page - Completed and in-progress series from the match event log
// =============================================================================

registerPage('history', {
  _detail: null, // {summary, events} for the open series

  render() {
    return `
      <div class="page-header">
        <h2>Match History</h2>
        <p>Every series the dashboard has seen — scores, rounds, veto, pauses</p>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Series</h3>
          <button class="btn btn-secondary btn-sm" id="refresh-history">Refresh</button>
        </div>
        <div id="history-list">Loading…</div>
      </div>

      <div class="card hidden" id="history-detail-card">
        <div class="card-header">
          <h3 id="history-detail-title">--</h3>
          <div class="btn-group">
            <button class="btn btn-secondary btn-sm" id="export-history-csv" title="Round-by-round CSV of this series">Export CSV</button>
            <button class="btn btn-secondary btn-sm" id="close-history">Close</button>
          </div>
        </div>
        <div id="history-detail-content"></div>
      </div>
    `;
  },

  async init() {
    document.getElementById('refresh-history').onclick = () => this.loadList();
    document.getElementById('close-history').onclick = () => {
      document.getElementById('history-detail-card').classList.add('hidden');
      this._detail = null;
    };
    document.getElementById('export-history-csv').onclick = () => this.exportCsv();
    document.getElementById('history-list').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-matchid]');
      if (btn) this.viewSeries(btn.dataset.matchid);
    });
    // A finished map or series should show up without pressing Refresh.
    window.api.match.onEvent(({ event }) => {
      const type = event && (event.type || event.event);
      if (type === 'map_result' || type === 'series_end' || type === 'series_start') {
        this.loadList();
      }
    });
    await this.loadList();
  },

  onShow() {
    this.loadList();
  },

  async loadList() {
    const series = await window.api.history.list();
    const container = document.getElementById('history-list');
    if (!container) return;

    if (!series || series.length === 0) {
      container.innerHTML = `<div class="empty-state">
        <p>No matches recorded yet.</p>
        <p class="text-muted" style="font-size:12px;margin-top:8px">
          Series appear here automatically once a match with live events enabled starts.
        </p>
      </div>`;
      return;
    }

    container.innerHTML = `
      <table class="table">
        <thead><tr><th>Started</th><th>Match</th><th>Series</th><th>Maps</th><th>Status</th><th></th></tr></thead>
        <tbody>
          ${series.map(s => {
            const score = (s.team1SeriesScore != null && s.team2SeriesScore != null)
              ? `${s.team1SeriesScore} : ${s.team2SeriesScore}`
              : '–';
            const maps = (s.maps || [])
              .map(m => `${m.mapName || `map ${m.mapNumber + 1}`}${m.team1Score != null ? ` ${m.team1Score}:${m.team2Score}` : ''}`)
              .join(', ');
            const status = s.complete
              ? `<span class="text-success">final${s.winner ? ` — ${escapeHtml(s.winner)}` : ''}</span>`
              : '<span class="text-accent">in progress</span>';
            return `
              <tr>
                <td class="text-muted" style="font-size:12px;white-space:nowrap">${s.startedAt ? formatDate(s.startedAt) : '--'}</td>
                <td><strong>${escapeHtml(s.team1)}</strong> vs <strong>${escapeHtml(s.team2)}</strong>${s.numMaps ? ` <span class="text-muted">(Bo${escapeHtml(s.numMaps)})</span>` : ''}</td>
                <td style="font-variant-numeric:tabular-nums">${score}</td>
                <td class="text-muted" style="font-size:12px">${escapeHtml(maps) || '--'}</td>
                <td style="font-size:12px">${status}</td>
                <td><button class="btn btn-primary btn-sm" data-matchid="${escapeHtml(s.matchid)}">View</button></td>
              </tr>`;
          }).join('')}
        </tbody>
      </table>
    `;
  },

  async viewSeries(matchid) {
    const detail = await window.api.history.load(matchid);
    if (!detail) {
      showToast('Could not load that series — its history file may have been deleted', 'danger');
      return;
    }
    this._detail = detail;
    const s = detail.summary;

    document.getElementById('history-detail-title').textContent =
      `${s.team1} vs ${s.team2}`;
    document.getElementById('history-detail-card').classList.remove('hidden');

    const head = `
      <div class="match-info" style="margin-bottom:12px">
        match ${escapeHtml(s.matchid)}${s.instance != null ? ` · server ${escapeHtml(s.instance)}` : ''}
        ${s.startedAt ? ` · ${formatDate(s.startedAt)}` : ''}
        ${s.complete ? ' · final' : ' · in progress'}
      </div>
      <div class="score-display" style="margin-bottom:8px">
        <div class="team-score">
          <div class="team-name">${escapeHtml(s.team1)}</div>
          <div class="score">${s.team1SeriesScore != null ? escapeHtml(s.team1SeriesScore) : '–'}</div>
        </div>
        <div class="score-separator">:</div>
        <div class="team-score">
          <div class="team-name">${escapeHtml(s.team2)}</div>
          <div class="score">${s.team2SeriesScore != null ? escapeHtml(s.team2SeriesScore) : '–'}</div>
        </div>
      </div>
      ${s.winner ? `<p style="text-align:center;margin-bottom:12px" class="text-success">Winner: <strong>${escapeHtml(s.winner)}</strong></p>` : ''}
    `;

    const content = document.getElementById('history-detail-content');
    content.innerHTML = head + this._vetoHtml(s) + (s.maps || []).map(m => this._mapHtml(s, m)).join('');
    await this._appendLinks(s, content);
  },

  _vetoHtml(s) {
    if (!s.veto || s.veto.length === 0) return '';
    const steps = s.veto.map(v => {
      const who = v.team ? `${escapeHtml(v.team)} ` : '';
      if (v.action === 'ban') return `<span class="map-score" title="banned">${who}✕ ${escapeHtml(v.map || '?')}</span>`;
      if (v.action === 'pick') return `<span class="map-score active" title="picked">${who}✓ ${escapeHtml(v.map || '?')}</span>`;
      return `<span class="map-score" title="side pick">${who}side: ${escapeHtml((v.side || '?').toUpperCase())}${v.map ? ` on ${escapeHtml(v.map)}` : ''}</span>`;
    });
    return `
      <div class="server-players">
        <h4>Veto</h4>
        <div class="map-scores">${steps.join('')}</div>
      </div>`;
  },

  // One map: score line + round strip (CT blue / T yellow squares, pause
  // markers inline where they happened).
  _mapHtml(s, m) {
    const name = m.mapName || `Map ${m.mapNumber + 1}`;
    const score = (m.team1Score != null && m.team2Score != null)
      ? ` — ${escapeHtml(s.team1)} <strong style="font-variant-numeric:tabular-nums">${escapeHtml(m.team1Score)} : ${escapeHtml(m.team2Score)}</strong> ${escapeHtml(s.team2)}`
      : '';
    const winner = m.winner ? ` <span class="text-success">(${escapeHtml(m.winner)} won)</span>` : '';

    const cells = [];
    const pausesAt = new Map();
    for (const p of m.pauses || []) {
      if (p.type !== 'pause') continue;
      if (!pausesAt.has(p.afterRound)) pausesAt.set(p.afterRound, []);
      pausesAt.get(p.afterRound).push(p);
    }
    const pauseChip = (p) => `<span title="${escapeHtml(`${p.pauseType || 'pause'}${p.team ? ` — ${p.team}` : ''}${p.at ? ` at ${new Date(p.at).toLocaleTimeString()}` : ''}`)}"
      style="display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;margin:1px;border-radius:4px;font-size:11px;
             background:color-mix(in srgb, var(--warning, #d29922) 20%, transparent);color:var(--warning, #d29922)">⏸</span>`;

    (m.rounds || []).forEach((r, i) => {
      for (const p of pausesAt.get(i) || []) cells.push(pauseChip(p));
      const side = r.winnerSide ? String(r.winnerSide).toLowerCase() : null;
      const color = side === 'ct' ? 'var(--ct-color)' : side === 't' ? 'var(--t-color)' : 'var(--text-muted)';
      const label = `R${r.round + 1}${r.winnerTeam ? ` — ${r.winnerTeam}` : ''}${side ? ` (${side.toUpperCase()})` : ''}${r.team1Score != null ? ` · ${r.team1Score}:${r.team2Score}` : ''}`;
      cells.push(`<span title="${escapeHtml(label)}"
        style="display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;margin:1px;border-radius:4px;
               font-size:10px;font-variant-numeric:tabular-nums;
               background:color-mix(in srgb, ${color} 22%, transparent);color:${color}">${r.round + 1}</span>`);
    });
    for (const p of pausesAt.get((m.rounds || []).length) || []) cells.push(pauseChip(p));

    return `
      <div class="server-players">
        <h4>${escapeHtml(name)}${score}${winner}</h4>
        <div style="display:flex;flex-wrap:wrap;margin-top:4px">${cells.join('') || '<span class="text-muted" style="font-size:12px">No rounds recorded</span>'}</div>
      </div>`;
  },

  // Demo / round-backup shortcuts for this series (best effort — counts are
  // matched by matchid and both live on the Demos page).
  async _appendLinks(s, content) {
    const bits = [];
    try {
      const backups = await window.api.backups.list();
      const rounds = (backups || [])
        .filter(b => String(b.matchid) === String(s.matchid))
        .reduce((n, b) => n + b.rounds.length, 0);
      if (rounds > 0) bits.push(`${rounds} round backup${rounds === 1 ? '' : 's'}`);
    } catch { /* optional */ }
    try {
      if (s.instance != null) {
        const demos = await window.api.demos.list(s.instance);
        const n = (demos || []).filter(d => d.filename.includes(String(s.matchid))).length;
        if (n > 0) bits.push(`${n} demo${n === 1 ? '' : 's'}`);
      }
    } catch { /* optional */ }
    if (bits.length === 0 || !this._detail || this._detail.summary !== s) return;
    const div = document.createElement('div');
    div.className = 'server-players';
    div.innerHTML = `<h4>Recordings</h4>
      <p class="text-muted" style="font-size:12px;margin-bottom:6px">${escapeHtml(bits.join(' · '))} found for this match.</p>
      <button class="btn btn-secondary btn-sm" id="history-open-demos">Open Demos page</button>`;
    content.appendChild(div);
    div.querySelector('#history-open-demos').onclick = () => navigateTo('demos');
  },

  // Round-by-round CSV of the open series.
  exportCsv() {
    if (!this._detail) {
      showToast('Open a series first', 'danger');
      return;
    }
    const s = this._detail.summary;
    const esc = (v) => {
      const str = String(v == null ? '' : v);
      return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };
    const rows = [[
      'matchid', 'map_number', 'map_name', 'round', 'winner_side', 'winner_team',
      'team1', 'team1_score', 'team2', 'team2_score', 'reason', 'timestamp'
    ]];
    for (const m of s.maps || []) {
      for (const r of m.rounds || []) {
        rows.push([
          s.matchid, m.mapNumber + 1, m.mapName || '', r.round + 1,
          r.winnerSide || '', r.winnerTeam || '',
          s.team1, r.team1Score != null ? r.team1Score : '',
          s.team2, r.team2Score != null ? r.team2Score : '',
          r.reason != null ? r.reason : '', r.at || ''
        ]);
      }
    }
    if (rows.length === 1) {
      showToast('No rounds recorded for this series yet', 'danger');
      return;
    }
    const csv = rows.map(r => r.map(esc).join(',')).join('\r\n') + '\r\n';
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `match-${String(s.matchid).replace(/[^A-Za-z0-9_-]/g, '_')}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    showToast(`Exported ${rows.length - 1} rounds`, 'success');
  }
});
