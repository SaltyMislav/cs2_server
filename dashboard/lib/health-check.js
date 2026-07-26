const fs = require('fs');
const path = require('path');
const { execSync, spawnSync } = require('child_process');

const VersionCheck = require('./version-check');

const FIREWALL_RULE = 'CS2 Tournament Server';
const METAMOD_ENTRY_RE = /csgo[/\\]addons[/\\]metamod/;

// Environment health checks with one-click fixes. Pure Node — no Electron —
// so it stays unit-testable.
class HealthCheck {
  /**
   * @param {object} params
   *   repoDir      repo root (config.json lives here)
   *   serverDir    CS2 install dir ('' when unset)
   *   steamcmdDir  where steamcmd.exe is expected
   *   instances    [{ instance, port }]
   *   checkPorts   set false to skip netstat/netsh probes (tests)
   * @returns [{ id, label, status: 'ok'|'warn'|'fail', detail, fixable, fixLabel }]
   */
  static runAll(params) {
    const { repoDir, serverDir, steamcmdDir, instances = [], checkPorts = true } = params;
    const checks = [];
    const add = (id, label, status, detail, fixable = false, fixLabel = 'Fix') =>
      checks.push({ id, label, status, detail, fixable, fixLabel });

    // --- config.json
    const cfgPath = path.join(repoDir, 'config.json');
    if (!fs.existsSync(cfgPath)) {
      add('config', 'config.json', 'fail',
        'Not found — the dashboard and scripts need it',
        true, 'Create from example');
    } else {
      let cfg = null;
      try {
        cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
        add('config', 'config.json', 'ok', 'Valid JSON');
      } catch (err) {
        add('config', 'config.json', 'fail', `Invalid JSON: ${err.message} — fix it in a text editor`);
      }
      if (cfg) {
        const sidRe = /^7656119[89]\d{9}$/;
        const admins = (cfg.admins || []).filter(a => a && a.steamId && sidRe.test(a.steamId));
        if (admins.length === 0) {
          add('admins', 'Admins configured', 'warn',
            'No valid admin SteamID64 in config.json — in-game admin commands and spectator whitelisting will not work');
        } else {
          add('admins', 'Admins configured', 'ok', `${admins.length} admin(s) with valid SteamID64`);
        }
      }
    }

    // --- server dir + cs2.exe
    let cs2Exe = null;
    if (!serverDir) {
      add('serverdir', 'CS2 server directory', 'fail', 'Not set — choose it on the Settings page');
    } else {
      const exe = path.join(serverDir, 'game', 'bin', 'win64', 'cs2.exe');
      if (fs.existsSync(exe)) {
        cs2Exe = exe;
        add('serverdir', 'CS2 server directory', 'ok', exe);
      } else {
        add('serverdir', 'CS2 server directory', 'fail',
          `cs2.exe not found under ${serverDir} — wrong path, or CS2 not installed yet (scripts/install.ps1)`);
      }
    }

    // --- steamcmd (only needed for install/update)
    if (steamcmdDir && fs.existsSync(path.join(steamcmdDir, 'steamcmd.exe'))) {
      add('steamcmd', 'SteamCMD', 'ok', path.join(steamcmdDir, 'steamcmd.exe'));
    } else {
      add('steamcmd', 'SteamCMD', 'warn',
        'Not found — only needed to install or update the CS2 server (scripts/install.ps1)');
    }

    // --- plugin stack
    if (serverDir) {
      const csgoDir = path.join(serverDir, 'game', 'csgo');

      const gameinfo = path.join(csgoDir, 'gameinfo.gi');
      if (fs.existsSync(gameinfo)) {
        const content = fs.readFileSync(gameinfo, 'utf8');
        if (METAMOD_ENTRY_RE.test(content)) {
          add('gameinfo', 'Metamod entry in gameinfo.gi', 'ok', 'SearchPaths entry present');
        } else {
          add('gameinfo', 'Metamod entry in gameinfo.gi', 'fail',
            'Missing — CS2 updates overwrite gameinfo.gi; MatchZy will NOT load until the entry is re-added',
            true, 'Re-add entry');
        }
      } else if (cs2Exe) {
        add('gameinfo', 'Metamod entry in gameinfo.gi', 'fail', `gameinfo.gi not found at ${gameinfo}`);
      }

      const cssDir = path.join(csgoDir, 'addons', 'counterstrikesharp');
      const matchzyDir = path.join(cssDir, 'plugins', 'MatchZy');
      const checksDirs = [
        ['metamod', 'Metamod:Source installed', path.join(csgoDir, 'addons', 'metamod')],
        ['css', 'CounterStrikeSharp installed', cssDir],
        ['matchzy', 'MatchZy installed', matchzyDir]
      ];
      for (const [id, label, dir] of checksDirs) {
        if (fs.existsSync(dir)) add(id, label, 'ok', dir);
        else add(id, label, 'fail', `${dir} missing — run scripts/install.ps1`);
      }

      // MatchZy <-> CounterStrikeSharp compatibility: MatchZy's deps.json
      // records the CSS API version it was compiled against; the installed
      // CSS records its own. MatchZy requiring a NEWER API than installed
      // means it will fail to load.
      if (fs.existsSync(cssDir) && fs.existsSync(matchzyDir)) {
        const installed = this.cssApiVersion(path.join(cssDir, 'api', 'CounterStrikeSharp.API.deps.json'));
        const required = this.cssApiVersion(path.join(matchzyDir, 'MatchZy.deps.json'));
        if (installed && required) {
          if (VersionCheck.compareVersions(required, installed) > 0) {
            add('compat', 'MatchZy / CounterStrikeSharp compatibility', 'fail',
              `MatchZy was built against CSS API ${required} but ${installed} is installed — update CounterStrikeSharp (Check for Updates below)`);
          } else {
            add('compat', 'MatchZy / CounterStrikeSharp compatibility', 'ok',
              `MatchZy built against CSS API ${required}; installed ${installed}`);
          }
        } else {
          add('compat', 'MatchZy / CounterStrikeSharp compatibility', 'warn',
            'Could not read plugin version metadata (deps.json) — cannot verify compatibility');
        }
      }
    }

    // --- ports + firewall (Windows only; netstat/netsh)
    if (checkPorts && process.platform === 'win32') {
      for (const inst of instances) {
        if (!inst.port) continue;
        const res = this.checkPort(inst.port);
        const id = `port${inst.instance}`;
        const label = `Server ${inst.instance} port ${inst.port}`;
        if (res.free) add(id, label, 'ok', 'Free');
        else if (res.cs2) add(id, label, 'ok', `In use by cs2.exe (PID ${res.pid}) — server is running`);
        else add(id, label, 'fail',
          `In use by ${res.name || 'another process'} (PID ${res.pid}) — the server cannot start on this port`);
      }

      if (cs2Exe) {
        if (this.hasFirewallRule(FIREWALL_RULE)) {
          add('firewall', 'Windows Firewall rule', 'ok', `Inbound rule "${FIREWALL_RULE}" present`);
        } else {
          add('firewall', 'Windows Firewall rule', 'warn',
            `No inbound rule "${FIREWALL_RULE}" for cs2.exe — LAN players may be unable to connect`,
            true, 'Add rule (UAC prompt)');
        }
      }
    }

    return checks;
  }

  // Extract the CounterStrikeSharp.API version from a .NET deps.json —
  // works both for CSS itself and for plugins that reference it.
  static cssApiVersion(depsJsonPath) {
    try {
      const content = fs.readFileSync(depsJsonPath, 'utf8');
      const m = content.match(/"CounterStrikeSharp\.API\/([\d.]+)"/);
      return m ? m[1] : null;
    } catch {
      return null;
    }
  }

  static checkPort(port) {
    // Port lands inside a RegExp — anything non-numeric would be treated as
    // pattern syntax (renderer passes this value straight from a form field).
    port = parseInt(port, 10);
    if (!Number.isFinite(port) || port <= 0 || port > 65535) return { free: true };
    try {
      const out = execSync('netstat -ano', {
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'ignore'],
        maxBuffer: 10 * 1024 * 1024
      });
      const re = new RegExp(`^\\s*(TCP|UDP)\\s+\\S+:${port}\\s`);
      for (const line of out.split('\n')) {
        if (!re.test(line)) continue;
        const parts = line.trim().split(/\s+/);
        const pid = parseInt(parts[parts.length - 1], 10);
        if (!(pid > 0)) continue;
        const name = this.processName(pid);
        return { free: false, pid, name, cs2: !!(name && name.toLowerCase().includes('cs2')) };
      }
      return { free: true };
    } catch {
      return { free: true };
    }
  }

  static processName(pid) {
    try {
      const out = execSync(`tasklist /FI "PID eq ${pid}" /NH /FO CSV`, {
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'ignore']
      });
      const m = out.match(/^"([^"]+)"/m);
      return m ? m[1] : null;
    } catch {
      return null;
    }
  }

  static hasFirewallRule(name) {
    try {
      execSync(`netsh advfirewall firewall show rule name="${name}"`, {
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'ignore']
      });
      return true; // exits non-zero when no rule matches
    } catch {
      return false;
    }
  }

  // ---------------------------------------------------------------------------
  // Fixes
  // ---------------------------------------------------------------------------
  static fixGameinfo(serverDir) {
    try {
      if (!serverDir) return { success: false, error: 'Server directory not set' };
      const gameinfo = path.join(serverDir, 'game', 'csgo', 'gameinfo.gi');
      if (!fs.existsSync(gameinfo)) {
        return { success: false, error: `gameinfo.gi not found at ${gameinfo}` };
      }
      const content = fs.readFileSync(gameinfo, 'utf8');
      if (METAMOD_ENTRY_RE.test(content)) return { success: true, detail: 'Entry already present' };
      const updated = content.replace(/(SearchPaths\s*\{)/, '$1\n\t\t\tGame\tcsgo/addons/metamod');
      if (updated === content) {
        return { success: false, error: 'Could not find the SearchPaths block in gameinfo.gi' };
      }
      fs.writeFileSync(gameinfo, updated, 'utf8');
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  static fixConfig(repoDir, exampleDir = repoDir) {
    try {
      const cfgPath = path.join(repoDir, 'config.json');
      if (fs.existsSync(cfgPath)) return { success: false, error: 'config.json already exists' };
      const example = path.join(exampleDir, 'config.example.json');
      if (!fs.existsSync(example)) return { success: false, error: 'config.example.json not found' };
      fs.copyFileSync(example, cfgPath);
      return { success: true, detail: 'Created config.json from config.example.json — review it in Settings' };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  static fixFirewall(cs2Exe) {
    try {
      if (!cs2Exe || !fs.existsSync(cs2Exe)) {
        return { success: false, error: 'cs2.exe not found — set the server directory first' };
      }
      // netsh add rule needs elevation; Start-Process -Verb RunAs triggers UAC.
      const netshArgs =
        `advfirewall firewall add rule name="${FIREWALL_RULE}" dir=in action=allow program="${cs2Exe}" enable=yes`;
      const psCommand = `Start-Process netsh -ArgumentList '${netshArgs}' -Verb RunAs -Wait`;
      const res = spawnSync('powershell.exe', ['-NoProfile', '-Command', psCommand], {
        encoding: 'utf8',
        timeout: 120000
      });
      if (res.status !== 0) {
        return { success: false, error: 'Elevation was declined or netsh failed' };
      }
      if (!this.hasFirewallRule(FIREWALL_RULE)) {
        return { success: false, error: 'netsh ran but the rule was not created' };
      }
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }
}

module.exports = HealthCheck;
module.exports.FIREWALL_RULE = FIREWALL_RULE;
