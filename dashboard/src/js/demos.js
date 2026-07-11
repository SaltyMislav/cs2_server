// =============================================================================
// Demos Page - Browse and manage demo files
// =============================================================================

registerPage('demos', {
  _currentInstance: 1,

  render() {
    return `
      <div class="page-header">
        <h2>Demos & Round Replay</h2>
        <p>Browse recorded match demos and replay past rounds</p>
      </div>

      <div class="tabs"></div>

      <div class="card">
        <div class="card-header">
          <h3>Demo Files</h3>
          <div class="btn-group">
            <button class="btn btn-secondary btn-sm" id="refresh-demos">Refresh</button>
            <button class="btn btn-secondary btn-sm" id="open-demos-folder">Open Folder</button>
          </div>
        </div>
        <div id="demos-list">Loading...</div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Round Replay</h3>
          <div class="btn-group">
            <button class="btn btn-secondary btn-sm" id="refresh-backups">Refresh</button>
            <button class="btn btn-secondary btn-sm" id="open-backups-folder">Open Folder</button>
          </div>
        </div>
        <p class="text-muted" style="margin-bottom:12px">
          MatchZy saves a backup after every round. Pick a round and restore it on a server to
          replay the match from that point &mdash; scores, economy, and sides are rewound. The game
          pauses after the restore; both teams <code>!unpause</code> to continue.
        </p>
        <div id="backups-list">Loading...</div>
      </div>
    `;
  },

  async _renderTabs() {
    this._instances = await getInstances();
    const active = await renderInstanceTabs('demos', this._currentInstance, (inst) => {
      this._currentInstance = inst;
      this.loadDemos();
    });
    if (active !== this._currentInstance) {
      // Previously selected server was removed — fall back to the first one.
      this._currentInstance = active;
    }
  },

  async init() {
    await this._renderTabs();

    document.getElementById('refresh-demos').onclick = () => this.loadDemos();
    document.getElementById('open-demos-folder').onclick = () => {
      window.api.demos.openFolder(this._currentInstance);
    };

    document.getElementById('demos-list').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-idx]');
      if (!btn) return;
      const demo = this._demos[parseInt(btn.dataset.idx, 10)];
      if (demo) this.deleteDemo(demo.path, demo.filename);
    });

    document.getElementById('refresh-backups').onclick = () => this.loadBackups();
    document.getElementById('open-backups-folder').onclick = () => {
      window.api.backups.openFolder();
    };

    document.getElementById('backups-list').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-match-idx]');
      if (!btn) return;
      const match = this._backups[parseInt(btn.dataset.matchIdx, 10)];
      if (!match) return;
      const select = document.getElementById(`backup-round-${btn.dataset.matchIdx}`);
      const round = match.rounds[parseInt(select.value, 10)];
      if (round) this.restoreRound(parseInt(btn.dataset.instance, 10), match, round);
    });

    await Promise.all([this.loadDemos(), this.loadBackups()]);
  },

  // Pick up servers added/removed elsewhere when navigating back.
  onShow() {
    this._renderTabs().then(() => Promise.all([this.loadDemos(), this.loadBackups()]));
  },

  async loadDemos() {
    const demos = await window.api.demos.list(this._currentInstance);
    this._demos = demos;
    const container = document.getElementById('demos-list');

    if (demos.length === 0) {
      container.innerHTML = '<div class="empty-state"><p>No demo files found. Demos are recorded automatically during matches.</p></div>';
      return;
    }

    container.innerHTML = demos.map((d, i) => `
      <div class="demo-item">
        <div class="demo-info">
          <div class="demo-name">${escapeHtml(d.filename)}</div>
          <div class="demo-meta">${escapeHtml(d.sizeMB)} MB | ${formatDate(d.modified)}${d.source ? ` | in ${escapeHtml(d.source)}/` : ''}</div>
        </div>
        <button class="btn btn-danger btn-sm" data-idx="${i}">Delete</button>
      </div>
    `).join('');
  },

  async loadBackups() {
    const backups = await window.api.backups.list();
    this._backups = backups;
    const container = document.getElementById('backups-list');

    if (backups.length === 0) {
      container.innerHTML = '<div class="empty-state"><p>No round backups found. MatchZy saves one automatically after every round of a live match.</p></div>';
      return;
    }

    container.innerHTML = backups.map((m, i) => {
      const options = m.rounds.map((r, ri) => {
        const score = (r.team1Score != null && r.team2Score != null) ? ` — ${r.team1Score}:${r.team2Score}` : '';
        return `<option value="${ri}"${ri === m.rounds.length - 1 ? ' selected' : ''}>Round ${r.round}${escapeHtml(score)}</option>`;
      }).join('');
      const mapLabel = m.map ? `${m.map} (map ${m.mapNumber + 1})` : `map ${m.mapNumber + 1}`;
      return `
        <div class="demo-item">
          <div class="demo-info">
            <div class="demo-name">${escapeHtml(m.team1)} vs ${escapeHtml(m.team2)} &mdash; ${escapeHtml(mapLabel)}</div>
            <div class="demo-meta">matchid ${escapeHtml(m.matchid)} | ${m.rounds.length} round${m.rounds.length === 1 ? '' : 's'}${m.latest ? ` | last round ${escapeHtml(m.latest)}` : ''}</div>
          </div>
          <div class="btn-group">
            <select class="form-input" id="backup-round-${i}" title="Round to restore">${options}</select>
            ${(this._instances || []).map(inst =>
              `<button class="btn btn-secondary btn-sm" data-match-idx="${i}" data-instance="${inst}" title="matchzy_loadbackup on Server ${inst}">Restore on S${inst}</button>`
            ).join('')}
          </div>
        </div>
      `;
    }).join('');
  },

  async restoreRound(instance, match, round) {
    const proceed = await showConfirm(
      `Restore ${match.team1} vs ${match.team2} to round ${round.round} on Server ${instance}? ` +
      `The server will rewind to the start of that round (changing map if needed) and pause.`,
      { title: 'Replay round', confirmLabel: 'Restore', danger: true }
    );
    if (!proceed) return;
    const result = await window.api.backups.restore(instance, round.filename);
    if (result.success) {
      const detail = (result.response || '').trim().split('\n')[0];
      showToast(`Server ${instance}: restoring round ${round.round}${detail ? ` — ${detail.slice(0, 120)}` : ''}`, 'success');
    } else {
      showToast(`Failed: ${result.error}`, 'danger');
    }
  },

  async deleteDemo(filepath, filename) {
    const proceed = await showConfirm(
      `Delete ${filename}? The recording cannot be recovered.`,
      { title: 'Delete demo', confirmLabel: 'Delete', danger: true }
    );
    if (!proceed) return;
    const result = await window.api.demos.delete(filepath);
    if (result.success) {
      showToast(`Deleted: ${filename}`, 'info');
      await this.loadDemos();
    } else {
      showToast(`Failed: ${result.error}`, 'danger');
    }
  }
});
