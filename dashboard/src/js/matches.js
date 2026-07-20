// =============================================================================
// Matches Page - Create, edit, load match configs
// =============================================================================

registerPage("matches", {
  _configs: [],
  _editingFilename: null,
  _editingOriginal: null,
  _teams: [],
  _editingTeamId: null,

  render() {
    return `
      <div class="page-header">
        <h2>Match Management</h2>
        <p>Create and manage get5 match configurations</p>
      </div>

      <div class="tabs">
        <button class="tab active" id="tab-list">Match Configs</button>
        <button class="tab" id="tab-create">Create New</button>
        <button class="tab" id="tab-teams">Teams</button>
      </div>

      <div id="match-list-view">
        <div class="btn-group" style="margin-bottom:12px">
          <button class="btn btn-primary" id="generate-round" title="Pick teams from the library and generate one match config per pairing">⚡ Generate Round</button>
        </div>
        <div id="match-list-content">Loading...</div>
      </div>

      <div id="match-create-view" class="hidden">
        <div class="card">
          <div class="card-header" style="display:flex;align-items:center;justify-content:space-between">
            <h3 id="match-form-title">New Match Configuration</h3>
            <button class="btn btn-secondary btn-sm hidden" id="cancel-edit">Cancel Edit</button>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label>Match ID <span class="text-muted" style="font-size:11px">(optional — auto-generated from team names)</span></label>
              <input type="text" class="form-input" id="match-id" placeholder="auto">
            </div>
            <div class="form-group">
              <label>Format <span id="match-format-hint" class="text-muted" style="font-size:11px"></span></label>
              <select class="form-select" id="match-format">
                <option value="1">Best of 1</option>
                <option value="3" selected>Best of 3</option>
                <option value="5">Best of 5</option>
                <option value="wingman">Wingman (2v2)</option>
              </select>
            </div>
          </div>

          <div class="form-row mt-8" style="gap:16px">
            <div class="form-group">
              <label>Side Selection</label>
              <select class="form-select" id="match-side-type" style="width:200px">
                <option value="knife" selected>Knife Round</option>
                <option value="standard">Standard (Pick Sides)</option>
              </select>
            </div>
            <div class="form-group">
              <label>First to Ban</label>
              <select class="form-select" id="match-veto-first" style="width:200px">
                <option value="team1" selected>Team 1</option>
                <option value="team2">Team 2</option>
              </select>
            </div>
          </div>

          <!-- Ready-Up Rules -->
          <div class="form-row-3 mt-8">
            <div class="form-group">
              <label>Min Players to Ready</label>
              <input type="number" class="form-input" id="match-min-ready" value="5" min="1" max="5">
            </div>
            <div class="form-group">
              <label>Coaches per Team</label>
              <input type="number" class="form-input" id="match-coaches-per-team" value="0" min="0" max="2">
            </div>
            <div class="form-group">
              <label style="display:flex;align-items:center;gap:8px;margin-top:24px">
                <input type="checkbox" id="match-coaches-must-ready" disabled>
                Coaches must ready up
              </label>
            </div>
          </div>

          <!-- Map Pool (rendered from Settings → Map Pool: Active Duty or custom) -->
          <div class="form-group mt-16">
            <label>Map Pool <span id="map-pool-source" class="text-muted" style="font-size:11px"></span></label>
            <div class="map-pool-grid" id="map-pool">Loading…</div>
          </div>

          <!-- Connected players -->
          <div class="card mt-16">
            <div class="flex-between mb-8">
              <h3>Fill Rosters from Server</h3>
              <div class="btn-group" id="grab-players-buttons"></div>
            </div>
            <div id="connected-players-list" class="text-muted" style="font-size:12px">
              Have players join the server, fetch them here, then assign each one to a team — no SteamID typing.
            </div>
          </div>

          <!-- Team 1 -->
          <div class="card mt-16" style="background:var(--bg-tertiary)">
            <div class="flex-between mb-8">
              <h3>Team 1</h3>
              <div class="btn-group">
                <select class="form-select team-picker" id="team1-picker" style="width:220px">
                  <option value="">Apply saved team…</option>
                </select>
                <button class="btn btn-secondary btn-sm" id="team1-paste-toggle" title="Paste a whole roster as text">Paste Roster</button>
                <button class="btn btn-secondary btn-sm" id="team1-save-lib" title="Save this team to the library for one-click reuse">Save to Library</button>
              </div>
            </div>
            <div class="hidden mb-8" id="team1-paste-wrapper">
              <textarea class="form-textarea" id="team1-paste" rows="5" placeholder="One player per line — SteamID64 (or profile URL) and name:
76561198034202275 s1mple
https://steamcommunity.com/profiles/76561198044045107 electronic"></textarea>
              <button class="btn btn-primary btn-sm mt-8" id="team1-paste-apply">Apply Roster</button>
            </div>
            <div class="form-row-3">
              <div class="form-group"><label>Team Name</label><input type="text" class="form-input" id="team1-name" placeholder="Team Alpha"></div>
              <div class="form-group"><label>Tag</label><input type="text" class="form-input" id="team1-tag" placeholder="ALPHA"></div>
              <div class="form-group"><label>Country</label><input type="text" class="form-input" id="team1-flag" placeholder="US" maxlength="2"></div>
            </div>
            <label class="mb-8" style="font-size:12px;color:var(--text-secondary)">Players (SteamID64 | Name)</label>
            <div id="team1-players">
              <div class="player-row"><input type="text" class="form-input" placeholder="76561198000000001"><input type="text" class="form-input" placeholder="Player1"></div>
              <div class="player-row"><input type="text" class="form-input" placeholder="76561198000000002"><input type="text" class="form-input" placeholder="Player2"></div>
              <div class="player-row"><input type="text" class="form-input" placeholder="76561198000000003"><input type="text" class="form-input" placeholder="Player3"></div>
              <div class="player-row"><input type="text" class="form-input" placeholder="76561198000000004"><input type="text" class="form-input" placeholder="Player4"></div>
              <div class="player-row"><input type="text" class="form-input" placeholder="76561198000000005"><input type="text" class="form-input" placeholder="Player5"></div>
            </div>
            <button class="btn btn-secondary btn-sm mt-8 add-player-btn" data-prefix="team1">＋ Add Player</button>
            <div id="team1-coach-wrapper" class="hidden">
              <label class="mt-8 mb-8" style="font-size:12px;color:var(--text-secondary)">Coach (optional)</label>
              <div class="player-row"><input type="text" class="form-input" id="team1-coach-id" placeholder="76561198000000006"><input type="text" class="form-input" id="team1-coach-name" placeholder="Coach"></div>
            </div>
          </div>

          <!-- Team 2 -->
          <div class="card mt-16" style="background:var(--bg-tertiary)">
            <div class="flex-between mb-8">
              <h3>Team 2</h3>
              <div class="btn-group">
                <select class="form-select team-picker" id="team2-picker" style="width:220px">
                  <option value="">Apply saved team…</option>
                </select>
                <button class="btn btn-secondary btn-sm" id="team2-paste-toggle" title="Paste a whole roster as text">Paste Roster</button>
                <button class="btn btn-secondary btn-sm" id="team2-save-lib" title="Save this team to the library for one-click reuse">Save to Library</button>
              </div>
            </div>
            <div class="hidden mb-8" id="team2-paste-wrapper">
              <textarea class="form-textarea" id="team2-paste" rows="5" placeholder="One player per line — SteamID64 (or profile URL) and name:
76561198000000011 player1
https://steamcommunity.com/profiles/76561198000000012 player2"></textarea>
              <button class="btn btn-primary btn-sm mt-8" id="team2-paste-apply">Apply Roster</button>
            </div>
            <div class="form-row-3">
              <div class="form-group"><label>Team Name</label><input type="text" class="form-input" id="team2-name" placeholder="Team Bravo"></div>
              <div class="form-group"><label>Tag</label><input type="text" class="form-input" id="team2-tag" placeholder="BRAVO"></div>
              <div class="form-group"><label>Country</label><input type="text" class="form-input" id="team2-flag" placeholder="EU" maxlength="2"></div>
            </div>
            <label class="mb-8" style="font-size:12px;color:var(--text-secondary)">Players (SteamID64 | Name)</label>
            <div id="team2-players">
              <div class="player-row"><input type="text" class="form-input" placeholder="76561198000000011"><input type="text" class="form-input" placeholder="Player1"></div>
              <div class="player-row"><input type="text" class="form-input" placeholder="76561198000000012"><input type="text" class="form-input" placeholder="Player2"></div>
              <div class="player-row"><input type="text" class="form-input" placeholder="76561198000000013"><input type="text" class="form-input" placeholder="Player3"></div>
              <div class="player-row"><input type="text" class="form-input" placeholder="76561198000000014"><input type="text" class="form-input" placeholder="Player4"></div>
              <div class="player-row"><input type="text" class="form-input" placeholder="76561198000000015"><input type="text" class="form-input" placeholder="Player5"></div>
            </div>
            <button class="btn btn-secondary btn-sm mt-8 add-player-btn" data-prefix="team2">＋ Add Player</button>
            <div id="team2-coach-wrapper" class="hidden">
              <label class="mt-8 mb-8" style="font-size:12px;color:var(--text-secondary)">Coach (optional)</label>
              <div class="player-row"><input type="text" class="form-input" id="team2-coach-id" placeholder="76561198000000016"><input type="text" class="form-input" id="team2-coach-name" placeholder="Coach"></div>
            </div>
          </div>

          <div class="btn-group mt-16" id="save-match-buttons">
            <button class="btn btn-primary" id="save-match"><span id="save-match-label">Save Config</span></button>
          </div>
        </div>
      </div>

      <div id="match-teams-view" class="hidden">
        <div class="card">
          <div class="card-header">
            <h3>Team Library</h3>
            <button class="btn btn-primary btn-sm" id="new-team-btn">＋ New Team</button>
          </div>
          <p class="text-muted mb-8" style="font-size:12px">
            Saved teams can be applied to a match with one click from the Create New tab.
          </p>
          <div id="team-list-content">Loading...</div>
        </div>

        <div class="card hidden" id="team-editor-card">
          <div class="card-header">
            <h3 id="team-editor-title">New Team</h3>
            <button class="btn btn-secondary btn-sm" id="team-editor-cancel">Cancel</button>
          </div>
          <div class="form-row-3">
            <div class="form-group"><label>Team Name</label><input type="text" class="form-input" id="team-edit-name" placeholder="Team Alpha"></div>
            <div class="form-group"><label>Tag</label><input type="text" class="form-input" id="team-edit-tag" placeholder="ALPHA"></div>
            <div class="form-group"><label>Country</label><input type="text" class="form-input" id="team-edit-flag" placeholder="US" maxlength="2"></div>
          </div>
          <label class="mb-8" style="font-size:12px;color:var(--text-secondary)">Players (SteamID64 | Name)</label>
          <div id="team-edit-players"></div>
          <button class="btn btn-secondary btn-sm mt-8" id="team-edit-add-player">＋ Add Player</button>
          <label class="mt-8 mb-8" style="display:block;font-size:12px;color:var(--text-secondary)">Coach (optional)</label>
          <div class="player-row">
            <input type="text" class="form-input" id="team-edit-coach-id" placeholder="76561198000000006">
            <input type="text" class="form-input" id="team-edit-coach-name" placeholder="Coach">
          </div>
          <div class="btn-group mt-16">
            <button class="btn btn-primary" id="team-edit-save">Save Team</button>
          </div>
        </div>
      </div>
    `;
  },

  // Rebuild the per-server buttons (roster fetch, save & load) from the live
  // instance list. Called from init and again from onShow.
  async _renderInstanceButtons() {
    this._instances = await getInstances();

    document.getElementById("grab-players-buttons").innerHTML = this._instances
      .map(
        (inst) =>
          `<button class="btn btn-secondary btn-sm" data-grab-instance="${inst}">Fetch Server ${inst}</button>`,
      )
      .join("");

    const saveGroup = document.getElementById("save-match-buttons");
    saveGroup
      .querySelectorAll("button[data-load-instance]")
      .forEach((b) => b.remove());
    saveGroup.insertAdjacentHTML(
      "beforeend",
      this._instances
        .map(
          (inst) =>
            `<button class="btn btn-secondary" data-load-instance="${inst}">Save & Load on Server ${inst}</button>`,
        )
        .join(""),
    );
  },

  async init() {
    document.getElementById("tab-list").onclick = () => this.showTab("list");
    document.getElementById("tab-create").onclick = () => {
      this.showTab("create");
      if (this._editingFilename) this.resetForm();
    };
    document.getElementById("tab-teams").onclick = () => this.showTab("teams");

    document.getElementById("save-match").onclick = () => this.saveMatch();
    document
      .getElementById("save-match-buttons")
      .addEventListener("click", (e) => {
        const btn = e.target.closest("button[data-load-instance]");
        if (btn) this.saveMatch(parseInt(btn.dataset.loadInstance, 10));
      });

    await this._renderInstanceButtons();

    document.querySelectorAll(".add-player-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const prefix = btn.dataset.prefix;
        const div = document.getElementById(`${prefix}-players`);
        const row = document.createElement("div");
        row.className = "player-row";
        row.innerHTML =
          `<input type="text" class="form-input" placeholder="76561198000000000">` +
          `<input type="text" class="form-input" placeholder="Player">`;
        div.appendChild(row);
      });
    });
    document.getElementById("cancel-edit").onclick = () => {
      this.resetForm();
      document.getElementById("tab-list").click();
    };

    document
      .getElementById("match-coaches-per-team")
      .addEventListener("input", () => this.syncCoachVisibility());
    document
      .getElementById("match-format")
      .addEventListener("change", () => {
        this.syncFormatHint();
        this.refreshMapPool(); // 5v5 and wingman use different pools
      });

    // Team library
    document.getElementById("new-team-btn").onclick = () =>
      this.openTeamEditor(null);
    document
      .getElementById("team-list-content")
      .addEventListener("click", (e) => {
        const btn = e.target.closest("button[data-act]");
        if (!btn) return;
        const id = btn.closest("[data-team-id]")?.dataset.teamId;
        if (!id) return;
        if (btn.dataset.act === "edit") this.openTeamEditorById(id);
        else if (btn.dataset.act === "delete") this.deleteTeamById(id);
      });
    document.getElementById("team-editor-cancel").onclick = () =>
      document.getElementById("team-editor-card").classList.add("hidden");
    document.getElementById("team-edit-add-player").onclick = () =>
      this.addTeamEditRow();
    document.getElementById("team-edit-save").onclick = () =>
      this.saveTeamFromEditor();

    for (const prefix of ["team1", "team2"]) {
      document
        .getElementById(`${prefix}-picker`)
        .addEventListener("change", (e) =>
          this.applySavedTeam(prefix, e.target.value),
        );
      document.getElementById(`${prefix}-save-lib`).onclick = () =>
        this.saveTeamToLibrary(prefix);
      document.getElementById(`${prefix}-paste-toggle`).onclick = () =>
        document
          .getElementById(`${prefix}-paste-wrapper`)
          .classList.toggle("hidden");
      document.getElementById(`${prefix}-paste-apply`).onclick = () =>
        this.applyPastedRoster(prefix);
    }

    // Match config table actions (delegated; filenames never go in onclick)
    document
      .getElementById("match-list-content")
      .addEventListener("click", (e) => {
        const btn = e.target.closest("button[data-act]");
        if (!btn) return;
        const filename = btn.closest("[data-filename]")?.dataset.filename;
        if (!filename) return;
        if (btn.dataset.act === "load") {
          this.loadOnServer(parseInt(btn.dataset.instance, 10), filename);
          return;
        }
        if (btn.dataset.act === "queue") {
          const inst = parseInt(btn.dataset.instance, 10);
          window.api.queue.add(inst, filename).then((res) => {
            if (res.success) showToast(`Queued on Server ${inst} (#${res.length} in queue)`, "success");
            else showToast(`Queue failed: ${res.error}`, "danger");
          });
          return;
        }
        const actions = {
          edit: () => this.editConfig(filename),
          copy: () => this.duplicateConfig(filename),
          delete: () => this.deleteConfig(filename),
        };
        actions[btn.dataset.act]?.();
      });

    document.getElementById("generate-round").onclick = () =>
      this.openRoundGenerator();

    // Connected-players roster fill
    document
      .getElementById("grab-players-buttons")
      .addEventListener("click", (e) => {
        const btn = e.target.closest("button[data-grab-instance]");
        if (btn) this.grabPlayers(parseInt(btn.dataset.grabInstance, 10));
      });
    document
      .getElementById("connected-players-list")
      .addEventListener("click", (e) => {
        const btn = e.target.closest("button[data-team]");
        if (!btn) return;
        this.assignPlayer(btn.dataset.team, btn.dataset.sid, btn.dataset.name, btn);
      });

    this.syncFormatHint();

    await this.refreshMapPool();
    await this.refreshList();
    await this.refreshTeams();
  },

  // Pick up servers added/removed elsewhere when navigating back.
  onShow() {
    this._renderInstanceButtons().then(() => this.refreshList());
    this.refreshMapPool(); // pool mode/list may have changed in Settings
  },

  // Render the builder's map checkboxes from the configured pool for the
  // selected format's gamemode (Active Duty for 5v5, the Wingman rotation
  // for 2v2, or the user's custom list for both). Previously checked maps
  // stay checked across refreshes; new maps default to checked.
  async refreshMapPool() {
    const container = document.getElementById("map-pool");
    if (!container) return;
    let pool;
    try {
      pool = await window.api.mapPool.get();
    } catch {
      return; // keep whatever is rendered
    }
    this._pools = pool;
    const fmtSel = document.getElementById("match-format");
    const wingman = !!(fmtSel && this.parseFormat(fmtSel.value).wingman);
    const list = wingman ? pool.effectiveWingman : pool.effective;
    // Keep checkbox state across refreshes of the same gamemode's pool;
    // a gamemode switch renders the other pool fresh (all checked).
    const prior = {};
    if (wingman === this._poolWingman) {
      container.querySelectorAll("input[type=checkbox]").forEach((c) => {
        prior[c.value] = c.checked;
      });
    }
    this._poolWingman = wingman;
    container.innerHTML = list
      .map((m) => `
        <label class="map-checkbox">
          <input type="checkbox" value="${this._esc(m)}"${prior[m] === false ? "" : " checked"}>
          <span>${this._esc(m)}</span>
        </label>`)
      .join("");
    const sourceEl = document.getElementById("map-pool-source");
    if (sourceEl) {
      sourceEl.textContent = pool.mode === "custom"
        ? " — custom list (Settings → Map Pool)"
        : wingman
          ? ` — CS2 Wingman pool, ${pool.wingmanSource}`
          : ` — CS2 Active Duty, ${pool.source}`;
    }
  },

  showTab(name) {
    const views = {
      list: "match-list-view",
      create: "match-create-view",
      teams: "match-teams-view",
    };
    for (const [key, viewId] of Object.entries(views)) {
      document
        .getElementById(`tab-${key}`)
        .classList.toggle("active", key === name);
      document
        .getElementById(viewId)
        .classList.toggle("hidden", key !== name);
    }
  },

  _esc(v) {
    return String(v == null ? "" : v).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  },

  syncCoachVisibility() {
    const count =
      parseInt(document.getElementById("match-coaches-per-team").value, 10) ||
      0;
    const mustReady = document.getElementById("match-coaches-must-ready");
    mustReady.disabled = count === 0;
    if (count === 0) mustReady.checked = false;
    document
      .getElementById("team1-coach-wrapper")
      .classList.toggle("hidden", count === 0);
    document
      .getElementById("team2-coach-wrapper")
      .classList.toggle("hidden", count === 0);
  },

  // Parse the format-select value into {numMaps, playersPerTeam, wingman, label}
  parseFormat(value) {
    if (value === "wingman")
      return { numMaps: 1, playersPerTeam: 2, wingman: true, label: "Wingman" };
    const n = parseInt(value, 10) || 1;
    return { numMaps: n, playersPerTeam: 5, wingman: false, label: `Bo${n}` };
  },

  syncFormatHint() {
    const fmt = this.parseFormat(document.getElementById("match-format").value);
    document.getElementById("match-format-hint").textContent =
      ` — ${fmt.playersPerTeam} player${fmt.playersPerTeam === 1 ? "" : "s"} per team`;
  },

  async refreshList() {
    const configs = await window.api.match.list();
    this._configs = configs;
    const container = document.getElementById("match-list-content");

    if (configs.length === 0) {
      container.innerHTML =
        '<div class="empty-state"><p>No match configs found</p></div>';
      return;
    }

    container.innerHTML = `
      <table class="table">
        <thead>
          <tr>
            <th>File</th>
            <th>Match ID</th>
            <th>Format</th>
            <th>Teams</th>
            <th>Modified</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${configs
            .map(
              (c) => `
            <tr>
              <td style="font-family:var(--font-mono);font-size:12px">${this._esc(c.filename)}</td>
              <td>${this._esc(c.matchid || "--")}</td>
              <td>${c.wingman ? "Wingman" : `Bo${this._esc(c.num_maps || "?")}`}</td>
              <td>${this._esc(c.team1 || "?")} vs ${this._esc(c.team2 || "?")}</td>
              <td class="text-muted" style="font-size:12px">${formatDate(c.modified)}</td>
              <td>
                <div class="btn-group" data-filename="${this._esc(c.filename)}">
                  ${(this._instances || [])
                    .map(
                      (inst) =>
                        `<button class="btn btn-primary btn-sm" data-act="load" data-instance="${inst}">Load S${inst}</button>`,
                    )
                    .join("")}
                  ${(this._instances || [])
                    .map(
                      (inst) =>
                        `<button class="btn btn-secondary btn-sm" data-act="queue" data-instance="${inst}" title="Add to Server ${inst}'s match queue">＋Q${inst}</button>`,
                    )
                    .join("")}
                  <button class="btn btn-secondary btn-sm" data-act="edit">Edit</button>
                  <button class="btn btn-secondary btn-sm" data-act="copy" title="Open a copy in the match builder — same settings, saved as a new file">Copy</button>
                  <button class="btn btn-danger btn-sm" data-act="delete">Del</button>
                </div>
              </td>
            </tr>
          `,
            )
            .join("")}
        </tbody>
      </table>
    `;
  },

  // ===========================================================================
  // Round generator
  // ===========================================================================
  // Ordered team selection: clicking a team chip toggles it; the click order
  // IS the seed/pair order, shown as a number badge on each chip.
  async openRoundGenerator() {
    await this.refreshTeams();
    if (this._teams.length < 2) {
      showToast("Save at least 2 teams to the library first (Teams tab)", "danger");
      return;
    }
    const instances = await getInstances();
    const esc = (v) => this._esc(v);
    const order = []; // team ids in click order

    const overlay = document.createElement("div");
    overlay.className = "modal-overlay";
    overlay.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true" style="max-width:640px">
        <h3 class="modal-title">Generate Round</h3>
        <div class="modal-body" style="text-align:left">
          <div class="form-row" style="gap:16px">
            <div class="form-group">
              <label>Pairing</label>
              <select class="form-select" id="gen-pairing">
                <option value="manual" selected>Manual — pair in click order (1v2, 3v4, …)</option>
                <option value="seeded">Seeded — 1 vs last, 2 vs second-last, …</option>
                <option value="round-robin">Round-robin — everyone plays everyone</option>
              </select>
            </div>
            <div class="form-group">
              <label>Format</label>
              <select class="form-select" id="gen-format">
                <option value="1">Best of 1</option>
                <option value="3" selected>Best of 3</option>
                <option value="5">Best of 5</option>
                <option value="wingman">Wingman (2v2)</option>
              </select>
            </div>
          </div>
          <div class="form-group">
            <label>Teams <span class="text-muted" style="font-size:11px">(click in seed order)</span></label>
            <div id="gen-teams" style="display:flex;flex-wrap:wrap;gap:6px">
              ${this._teams.map((t) => `
                <button class="btn btn-secondary btn-sm" data-team="${esc(t.id)}" style="position:relative">
                  ${esc(t.name)}<span class="gen-badge" style="display:none;margin-left:6px;color:var(--accent)"></span>
                </button>`).join("")}
            </div>
          </div>
          <div class="form-group">
            <label>Add to server queues <span class="text-muted" style="font-size:11px">(spread across checked servers in pairing order; unchecked = just create the configs)</span></label>
            <div style="display:flex;gap:14px">
              ${instances.map((i) => `
                <label style="display:flex;align-items:center;gap:6px;font-size:13px">
                  <input type="checkbox" data-gen-inst="${i}" checked> Server ${i}
                </label>`).join("")}
            </div>
          </div>
          <p id="gen-summary" class="text-muted" style="font-size:12px;margin:0">Select teams to see the pairings.</p>
        </div>
        <div class="modal-actions">
          <button class="btn btn-secondary" data-act="cancel">Cancel</button>
          <button class="btn btn-primary" data-act="generate" disabled>Generate</button>
        </div>
      </div>`;

    const summaryEl = overlay.querySelector("#gen-summary");
    const genBtn = overlay.querySelector('[data-act="generate"]');
    const teamById = (id) => this._teams.find((t) => t.id === id);

    const updateUi = () => {
      overlay.querySelectorAll("[data-team]").forEach((btn) => {
        const idx = order.indexOf(btn.dataset.team);
        const badge = btn.querySelector(".gen-badge");
        btn.classList.toggle("btn-primary", idx >= 0);
        btn.classList.toggle("btn-secondary", idx < 0);
        badge.style.display = idx >= 0 ? "" : "none";
        badge.textContent = idx >= 0 ? `#${idx + 1}` : "";
      });
      const pairing = overlay.querySelector("#gen-pairing").value;
      let pairs = null;
      let problem = null;
      if (order.length < 2) problem = "Select at least 2 teams.";
      else if (pairing !== "round-robin" && order.length % 2 !== 0) {
        problem = `${pairing === "seeded" ? "Seeded" : "Manual"} pairing needs an even number of teams (${order.length} selected).`;
      }
      if (!problem) {
        const teams = order.map(teamById);
        if (pairing === "round-robin") {
          pairs = [];
          for (let i = 0; i < teams.length; i++)
            for (let j = i + 1; j < teams.length; j++) pairs.push([teams[i], teams[j]]);
        } else if (pairing === "seeded") {
          pairs = [];
          for (let i = 0; i < teams.length / 2; i++)
            pairs.push([teams[i], teams[teams.length - 1 - i]]);
        } else {
          pairs = [];
          for (let i = 0; i < teams.length; i += 2) pairs.push([teams[i], teams[i + 1]]);
        }
      }
      genBtn.disabled = !!problem;
      summaryEl.textContent = problem
        ? problem
        : `${pairs.length} match(es): ${pairs.map(([a, b]) => `${a.name} vs ${b.name}`).join(", ")}`;
    };

    overlay.querySelector("#gen-teams").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-team]");
      if (!btn) return;
      const id = btn.dataset.team;
      const idx = order.indexOf(id);
      if (idx >= 0) order.splice(idx, 1);
      else order.push(id);
      updateUi();
    });
    overlay.querySelector("#gen-pairing").addEventListener("change", updateUi);

    overlay.addEventListener("click", async (e) => {
      if (e.target === overlay) { overlay.remove(); return; }
      const btn = e.target.closest("button[data-act]");
      if (!btn) return;
      if (btn.dataset.act === "cancel") { overlay.remove(); return; }
      if (btn.dataset.act !== "generate") return;

      genBtn.disabled = true;
      const enqueueInstances = [...overlay.querySelectorAll("[data-gen-inst]:checked")]
        .map((c) => parseInt(c.dataset.genInst, 10));
      const result = await window.api.rounds.generate({
        teams: order.map(teamById),
        format: overlay.querySelector("#gen-format").value,
        pairing: overlay.querySelector("#gen-pairing").value,
        enqueueInstances,
      });
      if (!result.success) {
        showToast(`Generate failed: ${result.error}`, "danger");
        genBtn.disabled = false;
        return;
      }
      overlay.remove();
      const queued = enqueueInstances.length > 0;
      showToast(
        `${result.created.length} match config(s) created${queued ? " and queued" : ""}` +
        (result.errors.length ? `; ${result.errors.length} failed` : ""),
        result.errors.length ? "danger" : "success"
      );
      for (const err of result.errors) showToast(err, "danger");
      await this.refreshList();
    });

    document.body.appendChild(overlay);
    updateUi();
  },

  // ===========================================================================
  // Team Library
  // ===========================================================================
  async refreshTeams() {
    this._teams = await window.api.teams.list();
    this.renderTeamList();
    this.renderTeamPickers();
  },

  renderTeamPickers() {
    for (const prefix of ["team1", "team2"]) {
      const sel = document.getElementById(`${prefix}-picker`);
      if (!sel) continue;
      sel.innerHTML =
        `<option value="">Apply saved team…</option>` +
        this._teams
          .map(
            (t) =>
              `<option value="${this._esc(t.id)}">${this._esc(t.name)}${t.tag ? ` [${this._esc(t.tag)}]` : ""}</option>`,
          )
          .join("");
      sel.value = "";
    }
  },

  renderTeamList() {
    const container = document.getElementById("team-list-content");
    if (!container) return;

    if (this._teams.length === 0) {
      container.innerHTML =
        '<div class="empty-state"><p>No saved teams yet. Create one here, or fill in a team on the Create New tab and click "Save to Library".</p></div>';
      return;
    }

    container.innerHTML = `
      <table class="table">
        <thead>
          <tr>
            <th>Team</th>
            <th>Tag</th>
            <th>Flag</th>
            <th>Players</th>
            <th>Coach</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${this._teams
            .map((t) => {
              const players = Object.values(t.players || {});
              const coach = Object.values(t.coaches || {})[0] || "--";
              return `
            <tr>
              <td>${this._esc(t.name)}</td>
              <td>${this._esc(t.tag || "--")}</td>
              <td>${this._esc(t.flag || "--")}</td>
              <td title="${this._esc(players.join(", "))}">${players.length}</td>
              <td>${this._esc(coach)}</td>
              <td>
                <div class="btn-group" data-team-id="${this._esc(t.id)}">
                  <button class="btn btn-secondary btn-sm" data-act="edit">Edit</button>
                  <button class="btn btn-danger btn-sm" data-act="delete">Del</button>
                </div>
              </td>
            </tr>`;
            })
            .join("")}
        </tbody>
      </table>
    `;
  },

  applySavedTeam(prefix, id) {
    const sel = document.getElementById(`${prefix}-picker`);
    if (sel) sel.value = "";
    if (!id) return;
    const team = this._teams.find((t) => t.id === id);
    if (!team) return;

    // Applying a team with a coach implies coaching is in play.
    if (team.coaches && Object.keys(team.coaches).length > 0) {
      const cpt = document.getElementById("match-coaches-per-team");
      if ((parseInt(cpt.value, 10) || 0) === 0) {
        cpt.value = "1";
        this.syncCoachVisibility();
      }
    }

    this.populateTeam(prefix, team);
    showToast(
      `Applied "${team.name}" to ${prefix === "team1" ? "Team 1" : "Team 2"}`,
      "success",
    );
  },

  // Read the current team card as a library entry (no placeholder defaults).
  captureTeam(prefix) {
    const name = document.getElementById(`${prefix}-name`).value.trim();
    const tag = document.getElementById(`${prefix}-tag`).value.trim();
    const flag = document
      .getElementById(`${prefix}-flag`)
      .value.trim()
      .toUpperCase();

    const players = {};
    document
      .querySelectorAll(`#${prefix}-players .player-row`)
      .forEach((row) => {
        const inputs = row.querySelectorAll("input");
        const steamid = inputs[0].value.trim();
        if (steamid) players[steamid] = inputs[1].value.trim();
      });

    const coachId = document.getElementById(`${prefix}-coach-id`).value.trim();
    const coachName = document
      .getElementById(`${prefix}-coach-name`)
      .value.trim();
    const coaches = coachId ? { [coachId]: coachName || "Coach" } : {};

    return { name, tag, flag, players, coaches };
  },

  async saveTeamToLibrary(prefix) {
    const team = this.captureTeam(prefix);
    if (!team.name) {
      showToast("Enter a team name first", "danger");
      return;
    }
    if (Object.keys(team.players).length === 0) {
      showToast("Add at least one player before saving to the library", "danger");
      return;
    }
    const result = await window.api.teams.save(team);
    if (result.success) {
      showToast(`Team "${team.name}" saved to library`, "success");
      await this.refreshTeams();
    } else {
      showToast(`Save failed: ${result.error}`, "danger");
    }
  },

  openTeamEditorById(id) {
    const team = this._teams.find((t) => t.id === id);
    if (team) this.openTeamEditor(team);
  },

  async deleteTeamById(id) {
    const team = this._teams.find((t) => t.id === id);
    if (!team) return;
    const proceed = await showConfirm(
      `Delete team "${team.name}" from the library?`,
      { title: "Delete team", confirmLabel: "Delete", danger: true },
    );
    if (!proceed) return;
    const result = await window.api.teams.delete(id);
    if (result.success) {
      showToast(`Team "${team.name}" deleted`, "info");
      if (this._editingTeamId === id) {
        document.getElementById("team-editor-card").classList.add("hidden");
        this._editingTeamId = null;
      }
      await this.refreshTeams();
    } else {
      showToast(`Failed: ${result.error}`, "danger");
    }
  },

  openTeamEditor(team) {
    this._editingTeamId = team ? team.id : null;
    document.getElementById("team-editor-title").textContent = team
      ? `Edit: ${team.name}`
      : "New Team";
    document.getElementById("team-edit-name").value = team?.name || "";
    document.getElementById("team-edit-tag").value = team?.tag || "";
    document.getElementById("team-edit-flag").value = team?.flag || "";

    const entries = Object.entries(team?.players || {});
    const rowCount = Math.max(5, entries.length);
    let html = "";
    for (let i = 0; i < rowCount; i++) {
      const [sid, name] = entries[i] || ["", ""];
      html +=
        `<div class="player-row">` +
        `<input type="text" class="form-input" value="${this._esc(sid)}" placeholder="76561198000000001">` +
        `<input type="text" class="form-input" value="${this._esc(name)}" placeholder="Player${i + 1}">` +
        `</div>`;
    }
    document.getElementById("team-edit-players").innerHTML = html;

    const coachEntry = Object.entries(team?.coaches || {})[0] || ["", ""];
    document.getElementById("team-edit-coach-id").value = coachEntry[0] || "";
    document.getElementById("team-edit-coach-name").value = coachEntry[1] || "";

    const card = document.getElementById("team-editor-card");
    card.classList.remove("hidden");
    card.scrollIntoView({ behavior: "smooth", block: "nearest" });
  },

  addTeamEditRow() {
    const div = document.getElementById("team-edit-players");
    const row = document.createElement("div");
    row.className = "player-row";
    row.innerHTML =
      `<input type="text" class="form-input" placeholder="76561198000000000">` +
      `<input type="text" class="form-input" placeholder="Player">`;
    div.appendChild(row);
  },

  async saveTeamFromEditor() {
    const name = document.getElementById("team-edit-name").value.trim();
    if (!name) {
      showToast("Team name is required", "danger");
      return;
    }

    const players = {};
    document
      .querySelectorAll("#team-edit-players .player-row")
      .forEach((row) => {
        const inputs = row.querySelectorAll("input");
        const steamid = inputs[0].value.trim();
        if (steamid) players[steamid] = inputs[1].value.trim();
      });

    const coachId = document.getElementById("team-edit-coach-id").value.trim();
    const coachName = document
      .getElementById("team-edit-coach-name")
      .value.trim();

    const team = {
      name,
      tag: document.getElementById("team-edit-tag").value.trim(),
      flag: document
        .getElementById("team-edit-flag")
        .value.trim()
        .toUpperCase(),
      players,
      coaches: coachId ? { [coachId]: coachName || "Coach" } : {},
    };
    if (this._editingTeamId) team.id = this._editingTeamId;

    const result = await window.api.teams.save(team);
    if (result.success) {
      showToast(`Team "${name}" saved`, "success");
      document.getElementById("team-editor-card").classList.add("hidden");
      this._editingTeamId = null;
      await this.refreshTeams();
    } else {
      showToast(`Save failed: ${result.error}`, "danger");
    }
  },

  // ===========================================================================
  // Roster helpers: grab connected players, paste rosters, duplicate configs
  // ===========================================================================
  async grabPlayers(instance) {
    const list = document.getElementById("connected-players-list");
    list.innerHTML = `<span class="text-muted">Fetching players from Server ${instance}…</span>`;
    const result = await window.api.roster.getConnected(instance);
    if (!result.success) {
      list.innerHTML = `<span class="text-danger">Server ${instance} unreachable: ${this._esc(result.error)}</span>`;
      return;
    }
    if (result.players.length === 0) {
      list.innerHTML = `<span class="text-muted">No players connected to Server ${instance}. Have them join, then fetch again.</span>`;
      return;
    }
    list.innerHTML = result.players
      .map(
        (p) => `
      <div class="connected-player">
        <span class="cp-name">${this._esc(p.name || "(unnamed)")}</span>
        <span class="cp-id">${this._esc(p.steamid64)}</span>
        <button class="btn btn-secondary btn-sm" data-team="team1" data-sid="${this._esc(p.steamid64)}" data-name="${this._esc(p.name)}">+ Team 1</button>
        <button class="btn btn-secondary btn-sm" data-team="team2" data-sid="${this._esc(p.steamid64)}" data-name="${this._esc(p.name)}">+ Team 2</button>
      </div>`,
      )
      .join("");
  },

  assignPlayer(prefix, steamid, name, btn) {
    // Refuse duplicates across both rosters
    for (const pf of ["team1", "team2"]) {
      const rows = document.querySelectorAll(`#${pf}-players .player-row`);
      for (const row of rows) {
        if (row.querySelectorAll("input")[0].value.trim() === steamid) {
          showToast(`${name || steamid} is already on ${pf === "team1" ? "Team 1" : "Team 2"}`, "danger");
          return;
        }
      }
    }

    // Fill the first empty row; add one if the roster is full
    const container = document.getElementById(`${prefix}-players`);
    let target = null;
    for (const row of container.querySelectorAll(".player-row")) {
      if (!row.querySelectorAll("input")[0].value.trim()) {
        target = row;
        break;
      }
    }
    if (!target) {
      target = document.createElement("div");
      target.className = "player-row";
      target.innerHTML =
        `<input type="text" class="form-input" placeholder="76561198000000000">` +
        `<input type="text" class="form-input" placeholder="Player">`;
      container.appendChild(target);
    }
    const inputs = target.querySelectorAll("input");
    inputs[0].value = steamid;
    inputs[1].value = name || "";

    // Grey out the chip so it's visibly assigned
    const chip = btn.closest(".connected-player");
    if (chip) {
      chip.classList.add("assigned");
      chip.querySelectorAll("button").forEach((b) => (b.disabled = true));
    }
    showToast(`${name || steamid} → ${prefix === "team1" ? "Team 1" : "Team 2"}`, "success");
  },

  // Parse pasted roster text: one player per line, a SteamID64 (bare or in a
  // profile URL) plus everything else as the name.
  parseRoster(text) {
    const players = [];
    for (const rawLine of String(text || "").split("\n")) {
      const line = rawLine.trim();
      if (!line) continue;
      const idMatch = line.match(/7656119\d{10}/);
      if (!idMatch) continue;
      const name = line
        .replace(/https?:\/\/\S+/g, "")
        .replace(idMatch[0], "")
        .replace(/[|,;\t]+/g, " ")
        .trim();
      players.push({ steamid64: idMatch[0], name });
    }
    return players;
  },

  applyPastedRoster(prefix) {
    const text = document.getElementById(`${prefix}-paste`).value;
    const players = this.parseRoster(text);
    if (players.length === 0) {
      showToast("No SteamID64s found — one player per line, e.g. \"76561198034202275 s1mple\"", "danger");
      return;
    }

    const container = document.getElementById(`${prefix}-players`);
    const rowCount = Math.max(5, players.length);
    let html = "";
    for (let i = 0; i < rowCount; i++) {
      const p = players[i] || { steamid64: "", name: "" };
      html +=
        `<div class="player-row">` +
        `<input type="text" class="form-input" value="${this._esc(p.steamid64)}" placeholder="76561198000000001">` +
        `<input type="text" class="form-input" value="${this._esc(p.name)}" placeholder="Player${i + 1}">` +
        `</div>`;
    }
    container.innerHTML = html;

    document.getElementById(`${prefix}-paste`).value = "";
    document.getElementById(`${prefix}-paste-wrapper`).classList.add("hidden");
    showToast(`${players.length} player(s) applied to ${prefix === "team1" ? "Team 1" : "Team 2"}`, "success");
  },

  async duplicateConfig(filename) {
    const result = await window.api.match.load(filename);
    if (!result.success) {
      showToast(`Failed to load: ${result.error}`, "danger");
      return;
    }
    // Populate the builder as a NEW config: no editing state, blank match id
    // (auto-generated on save, so same-teams copies get a _2 suffix).
    this.resetForm();
    this.showTab("create");
    this.populateForm(result.data);
    document.getElementById("match-id").value = "";
    document.getElementById("match-form-title").textContent =
      `New Match (copy of ${filename})`;
    showToast(`Loaded a copy of ${filename} — adjust and save`, "info");
  },

  async loadOnServer(instance, filename) {
    const status = await window.api.server.status(instance);

    let result;
    if (!status.running) {
      const proceed = await showConfirm(
        `Server ${instance} is not running.\n\nStart it and load ${filename}? This can take a minute or two while the server boots.`,
        { title: `Start Server ${instance}?`, confirmLabel: "Start & Load" },
      );
      if (!proceed) return;
      showToast(
        `Starting Server ${instance}, will load ${filename} once it's up…`,
        "info",
      );
      result = await window.api.match.startServerAndLoad(instance, filename);
    } else {
      showToast(`Loading ${filename} on Server ${instance}…`, "info");
      result = await window.api.match.loadOnServer(instance, filename);
    }

    if (result.success) {
      showToast(
        result.message ||
          `Match loaded on Server ${instance} (phase: ${result.phase || "warmup"})`,
        "success",
      );
    } else {
      showToast(`Failed: ${result.error}`, "danger");
    }
  },

  async deleteConfig(filename) {
    const protectedNames = new Set([
      "bo1.json",
      "bo3.json",
      "bo5.json",
      "wingman.json",
    ]);
    if (
      filename.startsWith("example_") ||
      filename.startsWith("match_bo") ||
      protectedNames.has(filename)
    ) {
      showToast("Cannot delete template configs", "danger");
      return;
    }
    const result = await window.api.match.delete(filename);
    if (result.success) {
      showToast("Config deleted", "info");
      await this.refreshList();
    } else {
      showToast(`Failed: ${result.error}`, "danger");
    }
  },

  async editConfig(filename) {
    const result = await window.api.match.load(filename);
    if (!result.success) {
      showToast(`Failed to load: ${result.error}`, "danger");
      return;
    }

    this._editingFilename = filename;
    this._editingOriginal = result.data;

    this.showTab("create");

    document.getElementById("match-form-title").textContent =
      `Edit: ${filename}`;
    document.getElementById("save-match-label").textContent = "Update Config";
    document.getElementById("cancel-edit").classList.remove("hidden");

    this.populateForm(result.data);
  },

  populateForm(data) {
    const esc = (v) => this._esc(v);

    document.getElementById("match-id").value =
      data.matchid != null ? String(data.matchid) : "";
    document.getElementById("match-format").value = data.wingman
      ? "wingman"
      : String(data.num_maps || 3);
    // Side type is either 'knife' or 'standard'; map any legacy value
    // (never_knife, always_knife, etc.) to the closest of those two.
    const rawSide = data.side_type || "knife";
    document.getElementById("match-side-type").value =
      rawSide === "always_knife"
        ? "knife"
        : rawSide === "knife"
          ? "knife"
          : "standard";
    document.getElementById("match-veto-first").value =
      data.veto_first === "team2" ? "team2" : "team1";

    document.getElementById("match-min-ready").value = String(
      data.min_players_to_ready != null ? data.min_players_to_ready : 5,
    );
    document.getElementById("match-coaches-per-team").value = String(
      data.coaches_per_team != null ? data.coaches_per_team : 0,
    );
    document.getElementById("match-coaches-must-ready").checked =
      !!data.coaches_must_ready;
    this.syncCoachVisibility();
    this.syncFormatHint();

    const knownMaps = this._pools
      ? (data.wingman ? this._pools.effectiveWingman : this._pools.effective)
      : [];
    // MatchZy 0.15+ uses `maplist`. Fall back to `map_pool` for legacy files.
    const pool =
      Array.isArray(data.maplist) && data.maplist.length
        ? data.maplist
        : Array.isArray(data.map_pool)
          ? data.map_pool
          : [];
    const allMaps = Array.from(new Set([...knownMaps, ...pool]));
    this._poolWingman = !!data.wingman; // grid now shows this gamemode's pool
    document.getElementById("map-pool").innerHTML = allMaps
      .map(
        (m) => `
      <label class="map-checkbox"><input type="checkbox" value="${esc(m)}" ${pool.includes(m) ? "checked" : ""}><span>${esc(m)}</span></label>
    `,
      )
      .join("");

    this.populateTeam("team1", data.team1);
    this.populateTeam("team2", data.team2);
  },

  populateTeam(prefix, team) {
    const esc = (v) => this._esc(v);
    team = team || {};

    document.getElementById(`${prefix}-name`).value = team.name || "";
    document.getElementById(`${prefix}-tag`).value = team.tag || "";
    document.getElementById(`${prefix}-flag`).value = team.flag || "";

    const entries = Object.entries(team.players || {});
    const rowCount = Math.max(5, entries.length);
    const playersDiv = document.getElementById(`${prefix}-players`);
    let html = "";
    for (let i = 0; i < rowCount; i++) {
      const [sid, name] = entries[i] || ["", ""];
      html +=
        `<div class="player-row">` +
        `<input type="text" class="form-input" value="${esc(sid)}" placeholder="76561198000000001">` +
        `<input type="text" class="form-input" value="${esc(name)}" placeholder="Player${i + 1}">` +
        `</div>`;
    }
    playersDiv.innerHTML = html;

    const coachEntry = Object.entries(team.coaches || {})[0] || ["", ""];
    document.getElementById(`${prefix}-coach-id`).value = coachEntry[0] || "";
    document.getElementById(`${prefix}-coach-name`).value = coachEntry[1] || "";
  },

  resetForm() {
    this._editingFilename = null;
    this._editingOriginal = null;

    document.getElementById("match-form-title").textContent =
      "New Match Configuration";
    document.getElementById("save-match-label").textContent = "Save Config";
    document.getElementById("cancel-edit").classList.add("hidden");

    document.getElementById("match-id").value = "";
    document.getElementById("match-format").value = "3";
    document.getElementById("match-side-type").value = "knife";
    document.getElementById("match-veto-first").value = "team1";

    document.getElementById("match-min-ready").value = "5";
    document.getElementById("match-coaches-per-team").value = "0";
    document.getElementById("match-coaches-must-ready").checked = false;
    this.syncCoachVisibility();
    this.syncFormatHint();

    // Clear so refreshMapPool re-renders the configured pool with every
    // map back in its default checked state.
    document.getElementById("map-pool").innerHTML = "";
    this.refreshMapPool();

    ["team1", "team2"].forEach((prefix) => {
      document.getElementById(`${prefix}-name`).value = "";
      document.getElementById(`${prefix}-tag`).value = "";
      document.getElementById(`${prefix}-flag`).value = "";
      document.getElementById(`${prefix}-coach-id`).value = "";
      document.getElementById(`${prefix}-coach-name`).value = "";
      const playersDiv = document.getElementById(`${prefix}-players`);
      let html = "";
      for (let i = 1; i <= 5; i++) {
        html +=
          `<div class="player-row">` +
          `<input type="text" class="form-input" placeholder="7656119800000000${i}">` +
          `<input type="text" class="form-input" placeholder="Player${i}">` +
          `</div>`;
      }
      playersDiv.innerHTML = html;
    });
  },

  buildTeam(prefix, coachesEnabled = false) {
    const name =
      document.getElementById(`${prefix}-name`).value ||
      `Team ${prefix === "team1" ? "Alpha" : "Bravo"}`;
    const tag =
      document.getElementById(`${prefix}-tag`).value ||
      name.substring(0, 5).toUpperCase();
    const flag = document.getElementById(`${prefix}-flag`).value || "US";

    const playerRows = document.querySelectorAll(
      `#${prefix}-players .player-row`,
    );
    const players = {};
    playerRows.forEach((row) => {
      const inputs = row.querySelectorAll("input");
      const steamid = inputs[0].value.trim();
      const playerName = inputs[1].value.trim();
      if (steamid) {
        players[steamid] = playerName;
      }
    });

    const team = { name, tag, flag, players };

    if (coachesEnabled) {
      const coachId = document
        .getElementById(`${prefix}-coach-id`)
        .value.trim();
      const coachName = document
        .getElementById(`${prefix}-coach-name`)
        .value.trim();
      if (coachId) {
        team.coaches = { [coachId]: coachName || "Coach" };
      }
    }

    return team;
  },

  // Collect warnings (not errors) about the form before saving.
  // Returns an array of human-readable strings.
  validateForm({ minReady, fmt }) {
    const warnings = [];
    const sidRe = /^7656119\d{10}$/;
    const allIds = [];

    for (const prefix of ["team1", "team2"]) {
      const rows = document.querySelectorAll(`#${prefix}-players .player-row`);
      const teamIds = [];
      rows.forEach((row) => {
        const sid = row.querySelectorAll("input")[0].value.trim();
        if (sid) {
          teamIds.push(sid);
          allIds.push(sid);
          if (!sidRe.test(sid))
            warnings.push(`${prefix}: "${sid}" is not a valid SteamID64`);
        }
      });
      if (teamIds.length === 0) {
        // MatchZy 0.8.15 treats an empty roster as a strict whitelist of zero
        // players, kicking anyone who tries to connect. Loudly warn — this is
        // the #1 cause of "config loaded but nobody can play".
        warnings.push(
          `${prefix} has NO players — MatchZy 0.8.15 will kick everyone who tries to connect (NOT ALLOWED kick). Add at least one SteamID64.`,
        );
      } else if (teamIds.length < minReady) {
        warnings.push(
          `${prefix} has ${teamIds.length} player(s) but min_players_to_ready is ${minReady}`,
        );
      }
      if (teamIds.length > 0 && teamIds.length < fmt.playersPerTeam) {
        warnings.push(
          `${prefix} has ${teamIds.length} player(s); ${fmt.label} expects ${fmt.playersPerTeam} per team`,
        );
      }
    }

    const seen = new Set();
    for (const id of allIds) {
      if (seen.has(id))
        warnings.push(`Duplicate SteamID64 across roster: ${id}`);
      seen.add(id);
    }

    return warnings;
  },

  // Default Match ID: "<team1>_vs_<team2>_<format>", made unique against
  // existing config filenames. The numeric matchid MatchZy sees is assigned
  // at load time anyway — this only names the file and the dashboard entry.
  generateMatchId(fmt) {
    const slug = (v) =>
      String(v || "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "")
        .slice(0, 12);
    const t1 = slug(document.getElementById("team1-name").value) || "team1";
    const t2 = slug(document.getElementById("team2-name").value) || "team2";
    const base = `${t1}_vs_${t2}_${fmt.label.toLowerCase()}`;

    const existing = new Set(this._configs.map((c) => c.filename));
    let candidate = base;
    for (let i = 2; existing.has(`${candidate}.json`); i++) {
      candidate = `${base}_${i}`;
    }
    return candidate;
  },

  async saveMatch(loadOnInstance = null) {
    const fmt = this.parseFormat(document.getElementById("match-format").value);

    const matchId =
      document.getElementById("match-id").value.trim() ||
      this.generateMatchId(fmt);
    const sideType = document.getElementById("match-side-type").value;
    const vetoFirst =
      document.getElementById("match-veto-first").value === "team2"
        ? "team2"
        : "team1";

    const mapChecks = document.querySelectorAll(
      "#map-pool input[type=checkbox]:checked",
    );
    const mapPool = Array.from(mapChecks).map((c) => c.value);

    if (mapPool.length < fmt.numMaps) {
      showToast(
        `Need at least ${fmt.numMaps} map(s) in pool for ${fmt.label}`,
        "danger",
      );
      return;
    }

    const minReady = Math.max(
      1,
      Math.min(
        fmt.playersPerTeam,
        parseInt(document.getElementById("match-min-ready").value, 10) ||
          fmt.playersPerTeam,
      ),
    );
    const coachesPerTeam = Math.max(
      0,
      Math.min(
        2,
        parseInt(document.getElementById("match-coaches-per-team").value, 10) ||
          0,
      ),
    );
    const coachesMustReady =
      coachesPerTeam > 0 &&
      document.getElementById("match-coaches-must-ready").checked;

    const warnings = this.validateForm({ minReady, fmt });
    if (warnings.length > 0) {
      const proceed = await showConfirm(
        `- ${warnings.join("\n- ")}`,
        { title: "Save with warnings?", confirmLabel: "Save anyway" },
      );
      if (!proceed) return;
    }

    const isEditing = !!this._editingFilename;
    const base = isEditing
      ? { ...this._editingOriginal }
      : {
          clinch_series: true,
          min_spectators_to_ready: 0,
          skip_veto: false,
          veto_first: "team1",
          maplist: [],
          cvars: { hostname: `Tournament Server - ${fmt.label}` },
        };

    // MatchZy 0.8.15 validates map_sides length >= num_maps, so omit
    // the field entirely when empty (it will be populated during veto).
    // Only include it when explicitly filled in by the user.
    const mapSides = [];
    const mapSidesNonEmpty = mapSides.length > 0;

    const matchConfig = {
      ...base,
      matchid: matchId,
      num_maps: fmt.numMaps,
      players_per_team: fmt.playersPerTeam,
      wingman: fmt.wingman,
      side_type: sideType,
      veto_first: vetoFirst,
      ...(mapSidesNonEmpty ? { map_sides: mapSides } : {}),
      maplist: mapPool,
      coaches_per_team: coachesPerTeam,
      coaches_must_ready: coachesMustReady,
      min_players_to_ready: minReady,
      team1: this.buildTeam("team1", coachesPerTeam > 0),
      team2: this.buildTeam("team2", coachesPerTeam > 0),
    };
    // Drop legacy `map_pool` carried over from older configs - MatchZy 0.15+
    // ignores it but it bloats the file and is misleading next to `maplist`.
    delete matchConfig.map_pool;

    const filename = this._editingFilename || `${matchId}.json`;
    const result = await window.api.match.save(filename, matchConfig);

    if (result.success) {
      showToast(`Config saved: ${filename}`, "success");
      if (isEditing) {
        this.resetForm();
        document.getElementById("tab-list").click();
      }
      await this.refreshList();

      if (loadOnInstance) {
        await this.loadOnServer(loadOnInstance, filename);
      }
    } else {
      showToast(`Save failed: ${result.error}`, "danger");
    }
  },
});
