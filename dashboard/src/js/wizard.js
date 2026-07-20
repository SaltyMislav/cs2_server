// =============================================================================
// Setup Wizard - guided first-run configuration (writes config.json)
// =============================================================================

registerPage('wizard', {
  _step: 0,
  _hasCs2: false,
  _finished: false,
  _instances: [],

  STEPS: ['Server Directory', 'Names & Passwords', 'Play Mode', 'Ports', 'Admin', 'Finish'],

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
          <div class="flex-between mb-8">
            <h3>Server names & passwords</h3>
            <button class="btn btn-secondary btn-sm" id="w-genpass" title="Fill blank RCON passwords with generated ones">Generate RCON</button>
          </div>
          <p class="text-muted mb-16" style="font-size:12px">
            RCON is how the dashboard controls each server. Blank RCON passwords are auto-generated.
            More servers can be added later from the Servers page.
          </p>
          <div id="w-servers-names"><!-- one row per configured server --></div>
        </div>

        <div id="wstep-2" class="hidden">
          <h3 class="mb-8">Where do players connect from?</h3>
          <p class="text-muted mb-16" style="font-size:12px">
            LAN keeps everything on your local network — no Steam registration needed.
            Internet mode registers each server with Steam so anyone can connect.
          </p>
          <div class="form-group">
            <select class="form-select" id="w-lanmode" style="width:360px">
              <option value="1">LAN only (sv_lan 1)</option>
              <option value="0">Internet (sv_lan 0 — requires a GSLT per server)</option>
            </select>
          </div>
          <div id="w-gslt-section" class="hidden">
            <p class="text-muted mb-8" style="font-size:12px">
              Each server needs its own free GSLT token: create them at
              <strong>steamcommunity.com/dev/managegameservers</strong> (App ID <strong>730</strong>).
              Also forward each server's game + GOTV UDP ports on your router.
            </p>
            <div id="w-gslt-fields"><!-- one row per configured server --></div>
          </div>
        </div>

        <div id="wstep-3" class="hidden">
          <h3 class="mb-8">Ports</h3>
          <p class="text-muted mb-16" style="font-size:12px">
            Defaults work for almost everyone. Each server needs a game port and a GOTV port (UDP).
            The webhook port feeds live match events to the dashboard (TCP, local only).
          </p>
          <div id="w-servers-ports"><!-- one row per configured server --></div>
          <div class="form-row">
            <div class="form-group"><label>Webhook Port (live match events)</label><input type="number" class="form-input" id="w-webhookport"></div>
          </div>
          <button class="btn btn-secondary btn-sm" id="w-checkports">Check availability</button>
          <div id="w-ports-status" class="text-muted" style="font-size:12px;margin-top:8px"></div>
        </div>

        <div id="wstep-4" class="hidden">
          <h3 class="mb-8">Head admin</h3>
          <p class="text-muted mb-16" style="font-size:12px">
            Paste your SteamID64 or Steam profile URL. You get full in-game admin (flag z)
            and are whitelisted as a spectator on every match. Optional, but strongly recommended.
            More roles (match admins, observers) can be added later in Settings &rarr; Admins &amp; Roles.
          </p>
          <div class="form-row">
            <div class="form-group"><label>SteamID64 or profile URL</label><input type="text" class="form-input" id="w-admin-id" placeholder="76561198… or https://steamcommunity.com/profiles/…"></div>
            <div class="form-group"><label>Name (optional)</label><input type="text" class="form-input" id="w-admin-name" placeholder="Head Admin"></div>
          </div>
        </div>

        <div id="wstep-5" class="hidden">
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
      for (const inst of this._instances) {
        document.getElementById(`w-rcon${inst}`).value = this._genPassword();
      }
    };
    document.getElementById('w-checkports').onclick = () => this.checkPorts();
    document.getElementById('w-lanmode').onchange = () => {
      document.getElementById('w-gslt-section').classList.toggle(
        'hidden', document.getElementById('w-lanmode').value === '1');
    };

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
    this._instances = await getInstances();

    // Build the per-server field rows for the names and ports steps.
    document.getElementById('w-servers-names').innerHTML = this._instances.map(inst => `
      <div class="form-row-3">
        <div class="form-group"><label>Server ${inst} Hostname</label><input type="text" class="form-input" id="w-host${inst}"></div>
        <div class="form-group"><label>Join Password (empty = open)</label><input type="text" class="form-input" id="w-pass${inst}"></div>
        <div class="form-group"><label>RCON Password</label><input type="text" class="form-input" id="w-rcon${inst}" placeholder="blank = auto-generate"></div>
      </div>
    `).join('');
    document.getElementById('w-servers-ports').innerHTML = this._instances.map(inst => `
      <div class="form-row">
        <div class="form-group"><label>Server ${inst} Game Port</label><input type="number" class="form-input" id="w-port${inst}"></div>
        <div class="form-group"><label>Server ${inst} GOTV Port</label><input type="number" class="form-input" id="w-tvport${inst}"></div>
      </div>
    `).join('');
    document.getElementById('w-gslt-fields').innerHTML = this._instances.map(inst => `
      <div class="form-group">
        <label>Server ${inst} GSLT Token</label>
        <input type="text" class="form-input" id="w-gslt${inst}" placeholder="paste token — leave blank to fill in later in Settings">
      </div>
    `).join('');

    const setVal = (id, v) => { document.getElementById(id).value = v == null ? '' : v; };
    setVal('w-serverdir', s.serverDir || '');
    for (const inst of this._instances) {
      setVal(`w-host${inst}`, s[`server${inst}Hostname`] || `CS2 Tournament Server ${inst}`);
      setVal(`w-pass${inst}`, s[`server${inst}Password`] || '');
      setVal(`w-rcon${inst}`, s[`server${inst}Rcon`] || '');
      setVal(`w-port${inst}`, s[`server${inst}Port`] || 27015 + (inst - 1) * 10);
      setVal(`w-tvport${inst}`, s[`server${inst}TvPort`] || 27020 + (inst - 1) * 10);
      setVal(`w-gslt${inst}`, s[`server${inst}Gslt`] || '');
    }
    setVal('w-webhookport', s.webhookPort || 27080);
    const lanmodeEl = document.getElementById('w-lanmode');
    lanmodeEl.value = s.lanMode === false ? '0' : '1';
    document.getElementById('w-gslt-section').classList.toggle('hidden', lanmodeEl.value === '1');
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

    if (this._step === 3) this.checkPorts();
    if (this._step === 5) this.buildReview();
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
    return this._instances.flatMap(inst => [
      [`Server ${inst} game`, `w-port${inst}`],
      [`Server ${inst} GOTV`, `w-tvport${inst}`]
    ]).concat([['Webhook', 'w-webhookport']])
      .map(([label, id]) => ({ label, id, value: parseInt(document.getElementById(id).value, 10) || 0 }));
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
      for (const inst of this._instances) {
        const el = document.getElementById(`w-rcon${inst}`);
        if (!el.value.trim()) el.value = this._genPassword();
      }
    }
    if (this._step === 3) {
      const ports = this._portFields();
      if (ports.some(p => !p.value)) {
        showToast('All ports are required', 'danger');
        return;
      }
      if (new Set(ports.map(p => p.value)).size !== ports.length) {
        showToast('Ports must all be different', 'danger');
        return;
      }
    }
    if (this._step === 4) {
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
    const settings = {
      serverDir: val('w-serverdir'),
      lanMode: document.getElementById('w-lanmode').value === '1',
      webhookPort: num('w-webhookport') || 27080,
      // Live events power the scoreboard and forwarder — on by default for
      // wizard-configured setups.
      webhookEnabled: true
    };
    for (const inst of this._instances) {
      settings[`server${inst}Hostname`] = val(`w-host${inst}`);
      settings[`server${inst}Password`] = val(`w-pass${inst}`);
      settings[`server${inst}Rcon`] = val(`w-rcon${inst}`);
      settings[`server${inst}Port`] = num(`w-port${inst}`);
      settings[`server${inst}TvPort`] = num(`w-tvport${inst}`);
      settings[`server${inst}Gslt`] = val(`w-gslt${inst}`);
    }
    return {
      settings,
      adminSteamId: val('w-admin-id'),
      adminName: val('w-admin-name')
    };
  },

  buildReview() {
    const d = this._collect();
    const s = d.settings;
    const row = (k, v) => `<tr><td class="text-muted" style="width:220px">${k}</td><td style="font-family:var(--font-mono);font-size:12px">${this._esc(v)}</td></tr>`;
    const serverRows = this._instances.map(inst =>
      row(`Server ${inst}`, `${s[`server${inst}Hostname`]} — port ${s[`server${inst}Port`]}, GOTV ${s[`server${inst}TvPort`]}${s[`server${inst}Password`] ? ', join password set' : ', open'}`)
    ).join('');
    const allRconSet = this._instances.every(inst => s[`server${inst}Rcon`]);
    const gsltMissing = this._instances.filter(inst => !s[`server${inst}Gslt`]);
    const networkRow = s.lanMode
      ? 'LAN only (sv_lan 1)'
      : `Internet (sv_lan 0)${gsltMissing.length
          ? ` — GSLT missing for server ${gsltMissing.join(', ')} (add in Settings before starting)`
          : ' — GSLT set for every server'}`;
    document.getElementById('w-review').innerHTML = `
      <table class="table">
        <tbody>
          ${row('Server directory', s.serverDir + (this._hasCs2 ? ' (CS2 installed)' : ' (CS2 will be installed)'))}
          ${serverRows}
          ${row('Network mode', networkRow)}
          ${row('RCON passwords', allRconSet ? 'set (shown in Settings)' : 'MISSING')}
          ${row('Live events', `webhook receiver on port ${s.webhookPort}, auto-started`)}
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
