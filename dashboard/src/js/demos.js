// =============================================================================
// Demos Page - Browse and manage demo files
// =============================================================================

registerPage('demos', {
  _currentInstance: 1,

  render() {
    return `
      <div class="page-header">
        <h2>Demo Browser</h2>
        <p>Browse and manage recorded match demos</p>
      </div>

      <div class="tabs">
        <button class="tab active" data-instance="1">Server 1</button>
        <button class="tab" data-instance="2">Server 2</button>
      </div>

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
    `;
  },

  async init() {
    const tabs = document.querySelectorAll('[data-page-name="demos"] .tab');
    tabs.forEach(tab => {
      tab.addEventListener('click', () => {
        tabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        this._currentInstance = parseInt(tab.dataset.instance);
        this.loadDemos();
      });
    });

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

    await this.loadDemos();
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
          <div class="demo-meta">${escapeHtml(d.sizeMB)} MB | ${formatDate(d.modified)}</div>
        </div>
        <button class="btn btn-danger btn-sm" data-idx="${i}">Delete</button>
      </div>
    `).join('');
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
