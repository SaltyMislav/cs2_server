// =============================================================================
// Setup Page - Environment health checks with one-click fixes
// =============================================================================

registerPage('setup', {
  render() {
    return `
      <div class="page-header">
        <h2>Setup & Health</h2>
        <p>Environment checks with one-click fixes — run after installing or updating CS2</p>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Environment Health</h3>
          <div class="btn-group">
            <button class="btn btn-secondary btn-sm" id="open-wizard" title="Guided setup — writes config.json for you">Setup Wizard</button>
            <button class="btn btn-secondary btn-sm" id="run-checks">Re-run Checks</button>
          </div>
        </div>
        <div id="health-list"><div class="empty-state"><p>Running checks…</p></div></div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Install & Update</h3>
          <div class="btn-group">
            <button class="btn btn-primary btn-sm" id="install-cs2" title="steamcmd app_update 730 + gameinfo.gi re-patch + config deploy">Install / Update CS2</button>
            <button class="btn btn-primary btn-sm" id="install-plugins" title="Download and install Metamod, CounterStrikeSharp, and MatchZy at the versions pinned in config.json">Install Plugins</button>
            <button class="btn btn-secondary btn-sm" id="install-full" title="SteamCMD + CS2 + all plugins + configs, end to end">Full Install</button>
            <button class="btn btn-danger btn-sm hidden" id="install-cancel">Cancel</button>
          </div>
        </div>
        <p style="font-size:13px;color:var(--text-secondary);margin-bottom:12px">
          Runs entirely inside the dashboard — no admin PowerShell needed. First CS2 install
          downloads ~35&nbsp;GB. Plugin versions come from <code style="font-family:var(--font-mono)">config.json</code>
          (<code style="font-family:var(--font-mono)">install</code> section).
        </p>
        <div class="rcon-console hidden" id="install-console" style="height:300px"></div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Addon Versions</h3>
          <div class="btn-group">
            <button class="btn btn-secondary btn-sm" id="check-updates">Check for Updates</button>
            <button class="btn btn-primary btn-sm hidden" id="apply-updates">Update & Install Plugins</button>
          </div>
        </div>
        <p style="font-size:13px;color:var(--text-secondary);margin-bottom:12px">
          Versions are pinned in <code style="font-family:var(--font-mono)">config.json</code> so installs are
          reproducible. Checking queries GitHub (CounterStrikeSharp, MatchZy) and mms.alliedmods.net (Metamod);
          updating rewrites the pins and reinstalls the plugins. The health check above verifies that the
          installed MatchZy build is compatible with the installed CounterStrikeSharp API.
        </p>
        <div id="versions-list"><div class="empty-state"><p>Loading pinned versions…</p></div></div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Dashboard Version</h3>
          <div class="btn-group">
            <button class="btn btn-secondary btn-sm" id="check-dashboard-update">Check for Updates</button>
            <button class="btn btn-primary btn-sm hidden" id="open-release-page">Download from GitHub</button>
          </div>
        </div>
        <div id="dashboard-version-info"><div class="empty-state"><p>Loading…</p></div></div>
      </div>

      <div class="card">
        <div class="card-header"><h3>Notes</h3></div>
        <p style="font-size:13px;color:var(--text-secondary);line-height:1.6">
          <strong>CS2 updates overwrite gameinfo.gi</strong> — after every game update, re-run these
          checks. If "Metamod entry in gameinfo.gi" is red, MatchZy silently won't load; the Fix
          button re-adds the entry. "Install / Update CS2" above re-patches it automatically.<br>
          The <code style="font-family:var(--font-mono)">scripts\\install.ps1</code> /
          <code style="font-family:var(--font-mono)">update.ps1</code> scripts remain available as a
          command-line alternative.
        </p>
      </div>
    `;
  },

  _esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({
      '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
    }[c]));
  },

  async init() {
    document.getElementById('run-checks').onclick = () => this.runChecks();
    document.getElementById('open-wizard').onclick = () => navigateTo('wizard');

    document.getElementById('health-list').addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-fix]');
      if (!btn) return;
      btn.disabled = true;
      btn.textContent = 'Fixing…';
      const result = await window.api.health.fix(btn.dataset.fix);
      if (result.success) {
        showToast(result.detail || 'Fixed', 'success');
      } else {
        showToast(`Fix failed: ${result.error}`, 'danger');
      }
      await this.runChecks();
    });

    // Installer buttons + live log stream
    document.getElementById('install-cs2').onclick = () =>
      this.runInstall('cs2',
        'Install/update the CS2 dedicated server?\n\nFirst install downloads ~35 GB and can take a long time.');
    document.getElementById('install-plugins').onclick = () =>
      this.runInstall('plugins', null);
    document.getElementById('install-full').onclick = () =>
      this.runInstall('full',
        'Run the full install (SteamCMD + CS2 + plugins + configs)?\n\nFirst install downloads ~35 GB and can take a long time.');
    document.getElementById('install-cancel').onclick = async () => {
      await window.api.installer.cancel();
    };

    window.api.installer.onLog((entry) => this.appendInstallLine(entry));

    // Addon version checks
    document.getElementById('check-updates').onclick = () => this.checkUpdates();
    document.getElementById('apply-updates').onclick = () => this.applyUpdates();
    document.getElementById('versions-list').addEventListener('click', (e) => {
      if (e.target.closest('button[data-cs2-update]')) {
        this.runInstall('cs2',
          'Update the CS2 dedicated server to the latest build?\n\nThe download size depends on the update; gameinfo.gi is re-patched afterwards.');
      }
    });
    this.renderPinnedVersions();

    // Dashboard version check
    document.getElementById('check-dashboard-update').onclick = () => this.checkDashboardUpdate();
    document.getElementById('open-release-page').onclick = () => window.api.update.openReleasePage();
    this.renderDashboardVersion();

    // Reflect an install already running (page was navigated away and back)
    if (await window.api.installer.isRunning()) {
      this.setInstalling(true);
    }

    await this.runChecks();
  },

  onShow() {
    this.runChecks();
  },

  setInstalling(running) {
    for (const id of ['install-cs2', 'install-plugins', 'install-full']) {
      const btn = document.getElementById(id);
      if (btn) btn.disabled = running;
    }
    const cancel = document.getElementById('install-cancel');
    if (cancel) cancel.classList.toggle('hidden', !running);
    if (running) {
      document.getElementById('install-console').classList.remove('hidden');
    }
  },

  appendInstallLine({ line, kind }) {
    const consoleEl = document.getElementById('install-console');
    if (!consoleEl) return;
    consoleEl.classList.remove('hidden');
    const div = document.createElement('div');
    div.className = `line ${kind === 'error' ? 'error' : kind === 'success' ? 'cmd' : kind === 'system' ? 'system' : 'response'}`;
    div.textContent = line;
    consoleEl.appendChild(div);
    while (consoleEl.children.length > 2000) {
      consoleEl.removeChild(consoleEl.firstChild);
    }
    consoleEl.scrollTop = consoleEl.scrollHeight;
  },

  async renderPinnedVersions() {
    const list = document.getElementById('versions-list');
    if (!list) return;
    const v = await window.api.versions.pinned();
    const cs2 = v.cs2Installed || {};
    const cs2Detail = cs2.patchVersion
      ? `installed: ${this._esc(cs2.patchVersion)}${cs2.buildid ? ` (build ${this._esc(cs2.buildid)})` : ''}`
      : 'not installed';
    list.innerHTML = `
      <div class="health-item"><div class="health-info"><div class="health-label">CS2 Dedicated Server</div><div class="health-detail">${cs2Detail}</div></div></div>
      <div class="health-item"><div class="health-info"><div class="health-label">Metamod:Source</div><div class="health-detail">pinned: ${this._esc(v.metamodVersion)} build ${this._esc(v.metamodBuild)}</div></div></div>
      <div class="health-item"><div class="health-info"><div class="health-label">CounterStrikeSharp</div><div class="health-detail">pinned: ${this._esc(v.cssVersion)}</div></div></div>
      <div class="health-item"><div class="health-info"><div class="health-label">MatchZy</div><div class="health-detail">pinned: ${this._esc(v.matchzyVersion)}</div></div></div>
    `;
  },

  _setDashboardVersionInfo(status, label, detail) {
    const el = document.getElementById('dashboard-version-info');
    if (!el) return;
    const icon = { ok: '&#10003;', warn: '&#9650;', fail: '&#10007;' };
    el.innerHTML = `
      <div class="health-item">
        <span class="health-status ${this._esc(status)}">${icon[status] || '?'}</span>
        <div class="health-info">
          <div class="health-label">${this._esc(label)}</div>
          <div class="health-detail">${this._esc(detail)}</div>
        </div>
      </div>`;
  },

  async renderDashboardVersion() {
    const version = await window.api.app.getVersion();
    this._setDashboardVersionInfo('ok', `CS2 Tournament Dashboard v${version}`,
      'Click "Check for Updates" to compare against the latest GitHub release.');
  },

  async checkDashboardUpdate() {
    const btn = document.getElementById('check-dashboard-update');
    btn.disabled = true;
    btn.textContent = 'Checking…';
    const res = await window.api.update.check();
    btn.disabled = false;
    btn.textContent = 'Check for Updates';

    const releaseBtn = document.getElementById('open-release-page');
    releaseBtn.classList.add('hidden');

    if (!res.success) {
      this._setDashboardVersionInfo('warn', `CS2 Tournament Dashboard v${res.current}`,
        `Update check failed: ${res.error}`);
      return;
    }
    if (!res.updateAvailable) {
      this._setDashboardVersionInfo('ok', `CS2 Tournament Dashboard v${res.current}`, 'Up to date.');
      showToast('Dashboard is up to date', 'success');
      return;
    }
    if (res.mode === 'auto') {
      this._setDashboardVersionInfo('warn', `v${res.latest} available (current: v${res.current})`,
        'Downloading in the background — a "Restart to update" prompt appears when it\'s ready.');
    } else {
      this._setDashboardVersionInfo('warn', `v${res.latest} available (current: v${res.current})`,
        res.mode === 'manual'
          ? 'The portable exe cannot self-update — download the new version from the releases page.'
          : 'Running from source — pull the latest changes instead.');
      if (res.mode === 'manual') releaseBtn.classList.remove('hidden');
    }
  },

  async checkUpdates() {
    const list = document.getElementById('versions-list');
    const btn = document.getElementById('check-updates');
    btn.disabled = true;
    btn.textContent = 'Checking…';
    const res = await window.api.versions.check();
    btn.disabled = false;
    btn.textContent = 'Check for Updates';

    if (!res.success) {
      list.innerHTML = `<div class="empty-state"><p>Version check failed: ${this._esc(res.error)}</p></div>`;
      return;
    }

    this._latestValues = {};
    let anyUpdate = false;
    list.innerHTML = res.results.map((r) => {
      // CS2 has no pin — "pinned" is really the installed build, and the fix
      // is a per-row installer run rather than a pin rewrite.
      const kindLabel = r.id === 'cs2' ? 'installed' : 'pinned';
      let status, detail, action = '';
      if (r.error) {
        status = 'warn';
        detail = `${kindLabel}: ${this._esc(r.pinned)} — check failed: ${this._esc(r.error)}`;
      } else if (r.updateAvailable) {
        status = 'warn';
        detail = `${kindLabel}: ${this._esc(r.pinned)} &rarr; latest: ${this._esc(r.latest)}`;
        if (r.latestValues) {
          Object.assign(this._latestValues, r.latestValues);
          anyUpdate = true;
        }
        if (r.id === 'cs2') {
          detail = `${kindLabel}: ${this._esc(r.pinned)} — Steam reports a newer build${r.latest ? ` (${this._esc(r.latest)})` : ''}. Updating also re-patches gameinfo.gi.`;
          action = '<button class="btn btn-primary btn-sm" data-cs2-update>Update CS2</button>';
        }
      } else {
        status = 'ok';
        detail = `${this._esc(r.pinned)} — up to date`;
      }
      const icon = { ok: '&#10003;', warn: '&#9650;' };
      return `
        <div class="health-item">
          <span class="health-status ${status}">${icon[status]}</span>
          <div class="health-info">
            <div class="health-label">${this._esc(r.name)}</div>
            <div class="health-detail">${detail}</div>
          </div>
          ${action}
        </div>`;
    }).join('');

    document.getElementById('apply-updates').classList.toggle('hidden', !anyUpdate);
    const cs2Update = res.results.some(r => r.id === 'cs2' && r.updateAvailable);
    if (!anyUpdate && !cs2Update) showToast('Everything is up to date', 'success');
  },

  async applyUpdates() {
    if (!this._latestValues || Object.keys(this._latestValues).length === 0) return;
    const proceed = await showConfirm(
      'Update the pinned versions in config.json and reinstall the plugins now?\n\nThe compatibility health check runs afterwards.',
      { title: 'Update addons', confirmLabel: 'Update & Install' }
    );
    if (!proceed) return;

    const res = await window.api.versions.apply(this._latestValues);
    if (!res.success) {
      showToast(`Failed to update pins: ${res.error}`, 'danger');
      return;
    }
    showToast('Pinned versions updated in config.json', 'success');
    document.getElementById('apply-updates').classList.add('hidden');
    await this.renderPinnedVersions();
    await this.runInstall('plugins', null);
  },

  async runInstall(task, confirmMsg) {
    if (confirmMsg && !(await showConfirm(confirmMsg, { title: 'Install', confirmLabel: 'Start Install' }))) return;
    this.setInstalling(true);
    this.appendInstallLine({ line: `=== Starting: ${task} ===`, kind: 'system' });

    const result = await window.api.installer.run(task);

    this.setInstalling(false);
    if (result.success) {
      showToast('Install finished', 'success');
    } else {
      showToast(`Install failed: ${result.error}`, 'danger');
    }
    await this.runChecks();
  },

  async runChecks() {
    const list = document.getElementById('health-list');
    if (!list) return;
    const res = await window.api.health.run();
    if (!res.success) {
      list.innerHTML = `<div class="empty-state"><p>Health check failed: ${this._esc(res.error)}</p></div>`;
      return;
    }

    const icon = { ok: '&#10003;', warn: '&#9888;', fail: '&#10007;' };
    list.innerHTML = res.checks.map(c => `
      <div class="health-item">
        <span class="health-status ${this._esc(c.status)}">${icon[c.status] || '?'}</span>
        <div class="health-info">
          <div class="health-label">${this._esc(c.label)}</div>
          <div class="health-detail">${this._esc(c.detail || '')}</div>
        </div>
        ${c.fixable ? `<button class="btn btn-primary btn-sm" data-fix="${this._esc(c.id)}">${this._esc(c.fixLabel || 'Fix')}</button>` : ''}
      </div>
    `).join('');

    if (typeof refreshHealthBadge === 'function') refreshHealthBadge(res.checks);
  }
});
