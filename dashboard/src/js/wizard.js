// =============================================================================
// Setup Wizard - guided first-run configuration (writes config.json)
// =============================================================================

registerPage('wizard', {
  _step: 0,
  _hasCs2: false,
  _finished: false,

  STEPS: ['Server Directory', 'Names & Passwords', 'Ports', 'Admin', 'Finish'],

  render() {
    return `
      <div class="page-header">
        <h2>Setup Wizard</h2>
        <p>From zero to match-ready — everything is written to config.json for you</p>
      </div>

      <div class="card" style="max-width:780px">
        <div class="wizard-steps" id="wizard-steps"></div>

        <div id="wstep-0">
          <h3 class="mb-8">Where is (or where should) the CS2 server (be)?</h3>
          <p class="text-muted mb-16" style="font-size:12px">
            If CS2 isn't installed yet, pick an empty folder — the wizard offers a full
            install (~35 GB) at the end.
          </p>
          <div class="flex gap-8">
            <input type="text" class="form-input" id="w-serverdir" placeholder="C:\\cs2-server" style="flex:1">
            <button class="btn btn-secondary" id="w-browse">Browse</button>
          </div>
          <div id="w-serverdir-status" class="text-muted" style="font-size:12px;margin-top:8px"></div>
        </div>

        <div id="wstep-1" class="hidden">
          <h3 class="mb-8">Server names & passwords</h3>
          <div class="form-row">
            <div class="form-group"><label>Server 1 Hostname</label><input type="text" class="form-input" id="w-host1"></div>
            <div class="form-group"><label>Server 2 Hostname</label><input type="text" class="form-input" id="w-host2"></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Server 1 Join Password (empty = open)</label><input type="text" class="form-input" id="w-pass1"></div>
            <div class="form-group"><label>Server 2 Join Password (empty = open)</label><input type="text" class="form-input" id="w-pass2"></div>
          </div>
          <div class="flex-between mb-8" style="margin-top:8px">
            <label style="font-size:12px;color:var(--text-secondary);font-weight:500">RCON Passwords (how the dashboard controls the servers)</label>
            <button class="btn btn-secondary btn-sm" id="w-genpass">Generate</button>
          </div>
          <div class="form-row">
            <div class="form-group"><input type="text" class="form-input" id="w-rcon1" placeholder="Server 1 — blank = auto-generate"></div>
            <div class="form-group"><input type="text" class="form-input" id="w-rcon2" placeholder="Server 2 — blank = auto-generate"></div>
          </div>
        </div>

        <div id="wstep-2" class="hidden">
          <h3 class="mb-8">Ports</h3>
          <p class="text-muted mb-16" style="font-size:12px">
            Defaults work for almost everyone. Each server needs a game port and a GOTV port (UDP).
          </p>
          <div class="form-row">
            <div class="form-group"><label>Server 1 Game Port</label><input type="number" class="form-input" id="w-port1"></div>
            <div class="form-group"><label>Server 1 GOTV Port</label><input type="number" class="form-input" id="w-tvport1"></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Server 2 Game Port</label><input type="number" class="form-input" id="w-port2"></div>
            <div class="form-group"><label>Server 2 GOTV Port</label><input type="number" class="form-input" id="w-tvport2"></div>
          </div>
          <button class="btn btn-secondary btn-sm" id="w-checkports">Check availability</button>
          <div id="w-ports-status" class="text-muted" style="font-size:12px;margin-top:8px"></div>
        </div>

        <div id="wstep-3" class="hidden">
          <h3 class="mb-8">Head admin</h3>
          <p class="text-muted mb-16" style="font-size:12px">
            Paste your SteamID64 or Steam profile URL. You get full in-game admin (flag z)
            and are whitelisted as a spectator on every match. Optional, but strongly recommended.
          </p>
          <div class="form-row">
            <div class="form-group"><label>SteamID64 or profile URL</label><input type="text" class="form-input" id="w-admin-id" placeholder="76561198… or https://steamcommunity.com/profiles/…"></div>
            <div class="form-group"><label>Name (optional)</label><input type="text" class="form-input" id="w-admin-name" placeholder="Head Admin"></div>
          </div>
        </div>

        <div id="wstep-4" class="hidden">
          <h3 class="mb-8">Review</h3>
          <div id="w-review"></div>
        </div>

        <div id="w-done" class="hidden"></div>

        <div class="btn-group mt-16" id="wizard-nav">
          <button class="btn btn-secondary" id="w-back">Back</button>
          <button class="btn btn-primary" id="w-next">Next</button>
        </div>
      </div>
    `;
  },

  _esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({
      '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
    }[c]));
  },

  _genPassword(len = 16) {
    // No look-alike characters — these get read out loud at LANs
    const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
    const arr = new Uint32Array(len);
    crypto.getRandomValues(arr);
    return Array.from(arr, n => chars[n % chars.length]).join('');
  },

  async init() {
    document.getElementById('w-back').onclick = () => this.showStep(this._step - 1);
    document.getElementById('w-next').onclick = () => this.next();
    document.getElementById('w-browse').onclick = async () => {
      const folder = await window.api.dialog.selectFolder();
      if (folder) {
        document.getElementById('w-serverdir').value = folder;
        this.checkServerDir();
      }
    };
    document.getElementById('w-serverdir').addEventListener('change', () => this.checkServerDir());
    document.getElementById('w-genpass').onclick = () => {
      document.getElementById('w-rcon1').value = this._genPassword();
      document.getElementById('w-rcon2').value = this._genPassword();
    };
    document.getElementById('w-checkports').onclick = () => this.checkPorts();

    await this.loadDefaults();
    this.showStep(0);
    this.checkServerDir();
  },

  onShow() {
    // Re-entering after a completed run: start fresh
    if (this._finished) {
      this._finished = false;
      document.getElementById('w-done').classList.add('hidden');
      document.getElementById('wizard-nav').classList.remove('hidden');
      document.getElementById('wizard-steps').classList.remove('hidden');
      this.loadDefaults().then(() => {
        this.showStep(0);
        this.checkServerDir();
      });
    }
  },

  async loadDefaults() {
    const s = await window.api.config.getAll();
    const setVal = (id, v) => { document.getElementById(id).value = v == null ? '' : v; };
    setVal('w-serverdir', s.serverDir || '');
    setVal('w-host1', s.server1Hostname || 'CS2 Tournament Server 1');
    setVal('w-host2', s.server2Hostname || 'CS2 Tournament Server 2');
    setVal('w-pass1', s.server1Password || '');
    setVal('w-pass2', s.server2Password || '');
    setVal('w-rcon1', s.server1Rcon || '');
    setVal('w-rcon2', s.server2Rcon || '');
    setVal('w-port1', s.server1Port || 27015);
    setVal('w-tvport1', s.server1TvPort || 27020);
    setVal('w-port2', s.server2Port || 27025);
    setVal('w-tvport2', s.server2TvPort || 27030);
  },

  showStep(i) {
    this._step = Math.max(0, Math.min(this.STEPS.length - 1, i));
    for (let n = 0; n < this.STEPS.length; n++) {
      const el = document.getElementById(`wstep-${n}`);
      if (el) el.classList.toggle('hidden', n !== this._step);
    }
    document.getElementById('wizard-steps').innerHTML = this.STEPS.map((label, n) =>
      `<span class="wizard-step-dot${n === this._step ? ' active' : ''}${n < this._step ? ' done' : ''}">${n + 1}. ${this._esc(label)}</span>`
    ).join('');
    document.getElementById('w-back').disabled = this._step === 0;
    document.getElementById('w-next').textContent =
      this._step === this.STEPS.length - 1 ? 'Save & Finish' : 'Next';

    if (this._step === 2) this.checkPorts();
    if (this._step === 4) this.buildReview();
  },

  async checkServerDir() {
    const dir = document.getElementById('w-serverdir').value.trim();
    const status = document.getElementById('w-serverdir-status');
    if (!dir) { status.textContent = ''; return; }
    const res = await window.api.wizard.checkServerDir(dir);
    this._hasCs2 = res.hasCs2;
    if (res.hasCs2) {
      status.innerHTML = '<span class="text-success">&#10003; Existing CS2 install detected — no download needed.</span>';
    } else if (res.exists) {
      status.innerHTML = '<span style="color:var(--warning)">&#9888; No CS2 install here yet — the wizard will offer a full install at the end.</span>';
    } else {
      status.innerHTML = '<span style="color:var(--warning)">&#9888; Folder doesn\'t exist yet — it will be created during install.</span>';
    }
  },

  _portFields() {
    return [
      ['Server 1 game', 'w-port1'],
      ['Server 1 GOTV', 'w-tvport1'],
      ['Server 2 game', 'w-port2'],
      ['Server 2 GOTV', 'w-tvport2']
    ].map(([label, id]) => ({ label, id, value: parseInt(document.getElementById(id).value, 10) || 0 }));
  },

  async checkPorts() {
    const status = document.getElementById('w-ports-status');
    status.textContent = 'Checking…';
    const lines = [];
    for (const { label, value } of this._portFields()) {
      if (!value) { lines.push(`${this._esc(label)}: <span class="text-danger">missing</span>`); continue; }
      const res = await window.api.wizard.checkPort(value);
      if (res.free) {
        lines.push(`${this._esc(label)} ${value}: <span class="text-success">free</span>`);
      } else if (res.cs2) {
        lines.push(`${this._esc(label)} ${value}: <span class="text-success">in use by cs2.exe (your server is running)</span>`);
      } else {
        lines.push(`${this._esc(label)} ${value}: <span class="text-danger">in use by ${this._esc(res.name || 'another process')}</span>`);
      }
    }
    status.innerHTML = lines.join('<br>');
  },

  next() {
    if (this._step === 0) {
      if (!document.getElementById('w-serverdir').value.trim()) {
        showToast('Choose a server directory first', 'danger');
        return;
      }
    }
    if (this._step === 1) {
      // Blank RCON passwords are auto-generated — zero thinking required
      for (const id of ['w-rcon1', 'w-rcon2']) {
        const el = document.getElementById(id);
        if (!el.value.trim()) el.value = this._genPassword();
      }
    }
    if (this._step === 2) {
      const ports = this._portFields();
      if (ports.some(p => !p.value)) {
        showToast('All four ports are required', 'danger');
        return;
      }
      if (new Set(ports.map(p => p.value)).size !== ports.length) {
        showToast('Ports must all be different', 'danger');
        return;
      }
    }
    if (this._step === 3) {
      const raw = document.getElementById('w-admin-id').value.trim();
      if (raw) {
        const m = raw.match(/7656119\d{10}/);
        if (!m) {
          showToast('Could not find a SteamID64 in that — paste the 17-digit ID or a /profiles/ URL', 'danger');
          return;
        }
        document.getElementById('w-admin-id').value = m[0];
      }
    }

    if (this._step === this.STEPS.length - 1) {
      this.finish();
    } else {
      this.showStep(this._step + 1);
    }
  },

  _collect() {
    const val = (id) => document.getElementById(id).value.trim();
    const num = (id) => parseInt(document.getElementById(id).value, 10) || 0;
    return {
      settings: {
        serverDir: val('w-serverdir'),
        server1Hostname: val('w-host1'),
        server2Hostname: val('w-host2'),
        server1Password: val('w-pass1'),
        server2Password: val('w-pass2'),
        server1Rcon: val('w-rcon1'),
        server2Rcon: val('w-rcon2'),
        server1Port: num('w-port1'),
        server1TvPort: num('w-tvport1'),
        server2Port: num('w-port2'),
        server2TvPort: num('w-tvport2')
      },
      adminSteamId: val('w-admin-id'),
      adminName: val('w-admin-name')
    };
  },

  buildReview() {
    const d = this._collect();
    const s = d.settings;
    const row = (k, v) => `<tr><td class="text-muted" style="width:220px">${k}</td><td style="font-family:var(--font-mono);font-size:12px">${this._esc(v)}</td></tr>`;
    document.getElementById('w-review').innerHTML = `
      <table class="table">
        <tbody>
          ${row('Server directory', s.serverDir + (this._hasCs2 ? ' (CS2 installed)' : ' (CS2 will be installed)'))}
          ${row('Server 1', `${s.server1Hostname} — port ${s.server1Port}, GOTV ${s.server1TvPort}${s.server1Password ? ', join password set' : ', open'}`)}
          ${row('Server 2', `${s.server2Hostname} — port ${s.server2Port}, GOTV ${s.server2TvPort}${s.server2Password ? ', join password set' : ', open'}`)}
          ${row('RCON passwords', s.server1Rcon && s.server2Rcon ? 'set (shown in Settings)' : 'MISSING')}
          ${row('Head admin', d.adminSteamId ? `${d.adminSteamId}${d.adminName ? ` (${d.adminName})` : ''}` : 'none — add later in config.json')}
        </tbody>
      </table>
      <p class="text-muted mt-8" style="font-size:12px">Saving writes all of this to config.json.</p>
    `;
  },

  async finish() {
    const data = this._collect();
    const result = await window.api.wizard.apply(data);
    if (!result.success) {
      showToast(`Save failed: ${result.error}`, 'danger');
      return;
    }

    this._finished = true;
    for (let n = 0; n < this.STEPS.length; n++) {
      document.getElementById(`wstep-${n}`).classList.add('hidden');
    }
    document.getElementById('wizard-nav').classList.add('hidden');
    document.getElementById('wizard-steps').classList.add('hidden');

    const done = document.getElementById('w-done');
    done.classList.remove('hidden');
    done.innerHTML = `
      <div class="alert alert-success">config.json saved — the dashboard and scripts now share this setup.</div>
      ${this._hasCs2
        ? `<p style="font-size:13px;color:var(--text-secondary);margin-bottom:12px">CS2 is already installed. You're ready to go.</p>
           <div class="btn-group">
             <button class="btn btn-primary" id="w-goto-servers">Go to Servers</button>
             <button class="btn btn-secondary" id="w-goto-setup">Run Health Checks</button>
           </div>`
        : `<p style="font-size:13px;color:var(--text-secondary);margin-bottom:12px">CS2 isn't installed at ${this._esc(data.settings.serverDir)} yet. Run the full install now (~35&nbsp;GB, can take a while) — progress streams live on the Setup page.</p>
           <div class="btn-group">
             <button class="btn btn-primary" id="w-run-install">Run Full Install</button>
             <button class="btn btn-secondary" id="w-goto-setup">Later — open Setup page</button>
           </div>`}
    `;

    const gotoServers = document.getElementById('w-goto-servers');
    if (gotoServers) gotoServers.onclick = () => navigateTo('servers');
    const gotoSetup = document.getElementById('w-goto-setup');
    if (gotoSetup) gotoSetup.onclick = () => navigateTo('setup');
    const runInstall = document.getElementById('w-run-install');
    if (runInstall) {
      runInstall.onclick = async () => {
        await navigateTo('setup');
        pages.setup.runInstall('full', null);
      };
    }

    showToast('Setup saved to config.json', 'success');
    if (typeof checkHealthOnStartup === 'function') checkHealthOnStartup();
  }
});
