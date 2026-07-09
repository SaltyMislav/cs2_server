const path = require('path');
const fs = require('fs');

// Where the app's files live, split into two roots:
//
//   dataDir()   writable state — config.json, get5/ (match configs, teams.json)
//   assetsDir() read-only bundled defaults — cfg/, addons/, config.example.json
//
// Running from the git checkout (npm start), both are the repo root, exactly
// as before. In a packaged build (electron-builder) the app lives inside the
// read-only app.asar, so writable state moves to the per-user data folder and
// the bundled defaults are shipped under resources/ via extraResources.
let roots = null;

function resolve() {
  if (roots) return roots;
  let app = null;
  try {
    app = require('electron').app;
  } catch {
    // not running under electron (unit tests) — fall through to repo root
  }
  const repoRoot = path.join(__dirname, '..', '..');
  if (app && app.isPackaged) {
    roots = {
      data: app.getPath('userData'),
      assets: process.resourcesPath,
      packaged: true
    };
  } else {
    roots = { data: repoRoot, assets: repoRoot, packaged: false };
  }
  return roots;
}

function dataDir() { return resolve().data; }
function assetsDir() { return resolve().assets; }
function isPackaged() { return resolve().packaged; }

// First-run setup for packaged builds: the data dir needs a get5/ folder for
// match configs / teams, and a config.json (seeded from the bundled example
// so the admins/install sections come along). No-op in dev, where the repo
// already has both.
function ensureSeeded() {
  const { data, assets, packaged } = resolve();
  if (!packaged) return;
  fs.mkdirSync(path.join(data, 'get5'), { recursive: true });
  const cfg = path.join(data, 'config.json');
  if (!fs.existsSync(cfg)) {
    const example = path.join(assets, 'config.example.json');
    if (fs.existsSync(example)) fs.copyFileSync(example, cfg);
  }
}

module.exports = { dataDir, assetsDir, isPackaged, ensureSeeded };
