// =============================================================================
// Matches Page - Create, edit, load match configs
// =============================================================================

registerPage("matches", {
  _configs: [],
  _editingFilename: null,
  _editingOriginal: null,

  render() {
    return `
      <div class="page-header">
        <h2>Match Management</h2>
        <p>Create and manage get5 match configurations</p>
      </div>

      <div class="tabs">
        <button class="tab active" id="tab-list">Match Configs</button>
        <button class="tab" id="tab-create">Create New</button>
      </div>

      <div id="match-list-view">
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
              <label>Match ID</label>
              <input type="text" class="form-input" id="match-id" placeholder="bo3_playoffs_001">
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

          <!-- Map Pool -->
          <div class="form-group mt-16">
            <label>Map Pool</label>
            <div class="map-pool-grid" id="map-pool">
              <label class="map-checkbox"><input type="checkbox" value="de_ancient" checked><span>de_ancient</span></label>
              <label class="map-checkbox"><input type="checkbox" value="de_anubis" checked><span>de_anubis</span></label>
              <label class="map-checkbox"><input type="checkbox" value="de_dust2" checked><span>de_dust2</span></label>
              <label class="map-checkbox"><input type="checkbox" value="de_inferno" checked><span>de_inferno</span></label>
              <label class="map-checkbox"><input type="checkbox" value="de_mirage" checked><span>de_mirage</span></label>
              <label class="map-checkbox"><input type="checkbox" value="de_nuke" checked><span>de_nuke</span></label>
              <label class="map-checkbox"><input type="checkbox" value="de_overpass" checked><span>de_overpass</span></label>
            </div>
          </div>

          <!-- Team 1 -->
          <div class="card mt-16" style="background:var(--bg-tertiary)">
            <h3 class="mb-8">Team 1</h3>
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
            <h3 class="mb-8">Team 2</h3>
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

          <div class="btn-group mt-16">
            <button class="btn btn-primary" id="save-match"><span id="save-match-label">Save Config</span></button>
            <button class="btn btn-secondary" id="save-and-load-1">Save & Load on Server 1</button>
            <button class="btn btn-secondary" id="save-and-load-2">Save & Load on Server 2</button>
          </div>
        </div>
      </div>
    `;
  },

  async init() {
    document.getElementById("tab-list").onclick = () => {
      document.getElementById("tab-list").classList.add("active");
      document.getElementById("tab-create").classList.remove("active");
      document.getElementById("match-list-view").classList.remove("hidden");
      document.getElementById("match-create-view").classList.add("hidden");
    };

    document.getElementById("tab-create").onclick = () => {
      document.getElementById("tab-create").classList.add("active");
      document.getElementById("tab-list").classList.remove("active");
      document.getElementById("match-create-view").classList.remove("hidden");
      document.getElementById("match-list-view").classList.add("hidden");
      if (this._editingFilename) this.resetForm();
    };

    document.getElementById("save-match").onclick = () => this.saveMatch();
    document.getElementById("save-and-load-1").onclick = () =>
      this.saveMatch(1);
    document.getElementById("save-and-load-2").onclick = () =>
      this.saveMatch(2);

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
      .addEventListener("change", () => this.syncFormatHint());

    this.syncFormatHint();

    await this.refreshList();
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
              <td style="font-family:var(--font-mono);font-size:12px">${c.filename}</td>
              <td>${c.matchid || "--"}</td>
              <td>${c.wingman ? "Wingman" : `Bo${c.num_maps || "?"}`}</td>
              <td>${c.team1 || "?"} vs ${c.team2 || "?"}</td>
              <td class="text-muted" style="font-size:12px">${formatDate(c.modified)}</td>
              <td>
                <div class="btn-group">
                  <button class="btn btn-primary btn-sm" onclick="pages.matches.loadOnServer(1, '${c.filename}')">Load S1</button>
                  <button class="btn btn-primary btn-sm" onclick="pages.matches.loadOnServer(2, '${c.filename}')">Load S2</button>
                  <button class="btn btn-secondary btn-sm" onclick="pages.matches.editConfig('${c.filename}')">Edit</button>
                  <button class="btn btn-danger btn-sm" onclick="pages.matches.deleteConfig('${c.filename}')">Del</button>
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

  async loadOnServer(instance, filename) {
    showToast(`Loading ${filename} on Server ${instance}…`, "info");
    const result = await window.api.match.loadOnServer(instance, filename);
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

    document.getElementById("tab-create").classList.add("active");
    document.getElementById("tab-list").classList.remove("active");
    document.getElementById("match-create-view").classList.remove("hidden");
    document.getElementById("match-list-view").classList.add("hidden");

    document.getElementById("match-form-title").textContent =
      `Edit: ${filename}`;
    document.getElementById("save-match-label").textContent = "Update Config";
    document.getElementById("cancel-edit").classList.remove("hidden");

    this.populateForm(result.data);
  },

  populateForm(data) {
    const esc = (v) => String(v == null ? "" : v).replace(/"/g, "&quot;");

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

    const knownMaps = [
      "de_ancient",
      "de_anubis",
      "de_dust2",
      "de_inferno",
      "de_mirage",
      "de_nuke",
      "de_overpass",
    ];
    // MatchZy 0.15+ uses `maplist`. Fall back to `map_pool` for legacy files.
    const pool =
      Array.isArray(data.maplist) && data.maplist.length
        ? data.maplist
        : Array.isArray(data.map_pool)
          ? data.map_pool
          : [];
    const allMaps = Array.from(new Set([...knownMaps, ...pool]));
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
    const esc = (v) => String(v == null ? "" : v).replace(/"/g, "&quot;");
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

    document.getElementById("map-pool").innerHTML = `
      <label class="map-checkbox"><input type="checkbox" value="de_ancient" checked><span>de_ancient</span></label>
      <label class="map-checkbox"><input type="checkbox" value="de_anubis" checked><span>de_anubis</span></label>
      <label class="map-checkbox"><input type="checkbox" value="de_dust2" checked><span>de_dust2</span></label>
      <label class="map-checkbox"><input type="checkbox" value="de_inferno" checked><span>de_inferno</span></label>
      <label class="map-checkbox"><input type="checkbox" value="de_mirage" checked><span>de_mirage</span></label>
      <label class="map-checkbox"><input type="checkbox" value="de_nuke" checked><span>de_nuke</span></label>
      <label class="map-checkbox"><input type="checkbox" value="de_overpass" checked><span>de_overpass</span></label>
    `;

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

  async saveMatch(loadOnInstance = null) {
    const matchId = document.getElementById("match-id").value.trim();
    if (!matchId) {
      showToast("Match ID is required", "danger");
      return;
    }

    const fmt = this.parseFormat(document.getElementById("match-format").value);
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
      const proceed = confirm(
        `Warnings:\n\n- ${warnings.join("\n- ")}\n\nSave anyway?`,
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
