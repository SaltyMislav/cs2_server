// =============================================================================
// SPA Router - Page Navigation
// =============================================================================

const pages = {};
let currentPage = null;

// Register page handlers
function registerPage(name, handler) {
  pages[name] = handler;
}

// Cache for page DOM elements so they persist across navigation
const pageCache = {};

// Navigate to a page
async function navigateTo(pageName) {
  const container = document.getElementById('page-container');

  // Update nav
  document.querySelectorAll('.nav-link').forEach(link => {
    link.classList.toggle('active', link.dataset.page === pageName);
  });

  // Hide current page (don't destroy it)
  if (currentPage && pageCache[currentPage]) {
    pageCache[currentPage].style.display = 'none';
    if (pages[currentPage] && pages[currentPage].onHide) {
      pages[currentPage].onHide();
    }
  }

  currentPage = pageName;

  // Show cached page or create new one
  if (pageCache[pageName]) {
    pageCache[pageName].style.display = '';
    if (pages[pageName] && pages[pageName].onShow) {
      pages[pageName].onShow();
    }
  } else if (pages[pageName]) {
    const wrapper = document.createElement('div');
    wrapper.dataset.pageName = pageName;
    wrapper.innerHTML = pages[pageName].render();
    container.appendChild(wrapper);
    pageCache[pageName] = wrapper;
    if (pages[pageName].init) {
      await pages[pageName].init();
    }
  } else {
    const wrapper = document.createElement('div');
    wrapper.innerHTML = `<div class="empty-state"><p>Page "${pageName}" not found</p></div>`;
    container.appendChild(wrapper);
    pageCache[pageName] = wrapper;
  }
}

// Red dot on the Setup nav entry while any health check is failing
function refreshHealthBadge(checks) {
  const link = document.querySelector('.nav-link[data-page="setup"]');
  if (!link) return;
  link.classList.toggle('has-issues', checks.some(c => c.status === 'fail'));
}

async function checkHealthOnStartup() {
  try {
    const res = await window.api.health.run();
    if (res.success) refreshHealthBadge(res.checks);
  } catch { /* setup page can still run checks manually */ }
}

// Configured server instance ids (sorted). Falls back to the classic pair so
// the UI never renders empty if the main process is briefly unavailable.
async function getInstances() {
  try {
    const list = await window.api.instances.list();
    if (Array.isArray(list) && list.length > 0) return list;
  } catch { /* fall through */ }
  return [1, 2];
}

// Sidebar server status dots, visible from every page. Rows are rebuilt
// whenever the set of configured servers changes (add/remove).
let _navInstanceSig = null;
async function updateNavStatus() {
  try {
    const [instances, statuses] = await Promise.all([
      getInstances(),
      window.api.server.statusAll()
    ]);
    const container = document.getElementById('nav-status');
    if (!container) return;
    const sig = instances.join(',');
    if (sig !== _navInstanceSig) {
      _navInstanceSig = sig;
      container.innerHTML = instances.map(inst =>
        `<div class="nav-status-row"><span class="status-dot" id="nav-dot-${inst}"></span> Server ${inst}</div>`
      ).join('');
    }
    for (const inst of instances) {
      const dot = document.getElementById(`nav-dot-${inst}`);
      if (dot) dot.classList.toggle('running', !!(statuses[inst] && statuses[inst].running));
    }
  } catch { /* main process busy; try again next tick */ }
}

// Render "Server N" tabs into a page's .tabs container from the live instance
// list. Call from init() and again from onShow() so tabs pick up servers added
// or removed elsewhere. Returns the active instance (falls back to the first
// server when the previously selected one no longer exists).
async function renderInstanceTabs(pageName, currentInstance, onSelect) {
  const container = document.querySelector(`[data-page-name="${pageName}"] .tabs`);
  if (!container) return currentInstance;
  const instances = await getInstances();
  const active = instances.includes(currentInstance) ? currentInstance : instances[0];
  container.innerHTML = instances.map(inst =>
    `<button class="tab${inst === active ? ' active' : ''}" data-instance="${inst}">Server ${inst}</button>`
  ).join('');
  container.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      container.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      onSelect(parseInt(tab.dataset.instance, 10));
    });
  });
  return active;
}

// Setup navigation
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const page = link.dataset.page;
      if (page) navigateTo(page);
    });
  });

  const navStatus = document.getElementById('nav-status');
  if (navStatus) {
    navStatus.addEventListener('click', () => navigateTo('servers'));
  }
  updateNavStatus();
  setInterval(updateNavStatus, 10000);
  checkHealthOnStartup();

  // Auto-update (NSIS installs): the main process downloads new versions in
  // the background and reports here; offer a one-click restart when ready.
  window.api.update.onEvent((state) => {
    if (state.status === 'downloaded') showUpdateReadyToast(state.version);
  });
  window.api.update.state().then((state) => {
    if (state.status === 'downloaded') showUpdateReadyToast(state.version);
  }).catch(() => {});

  // Supervisor: a server that should be running has vanished. Persistent
  // toast with one-click restart (start → reload match → offer newest
  // round backup); with server.autoRestart set, main already did the work.
  window.api.supervisor.onCrash(({ instance, match }) => {
    const detail = match ? ` — match "${match.filename}" was loaded` : '';
    showActionToast(
      `Server ${instance} is no longer running${detail}.`,
      'Restart & restore',
      () => runRestartAndRestore(instance),
      'danger'
    );
  });
  window.api.supervisor.onAutoRestarted(({ instance, result }) => {
    if (result && result.success) {
      showToast(`Server ${instance} crashed — auto-restarted${result.matchReloaded ? ' and match reloaded' : ''}`, 'success', { persist: true });
      offerBackupRestore(instance, result.backup);
    } else {
      showToast(`Server ${instance} crashed and auto-restart failed: ${(result && result.error) || 'unknown error'}`, 'danger');
    }
  });

  // Match queue events (fire from any page — toasts follow the operator).
  window.api.queue.onEvent((ev) => {
    if (ev.kind === 'seriesEndNext') {
      showActionToast(
        `Series over on Server ${ev.instance}. Next in queue: ${ev.next.team1} vs ${ev.next.team2}.`,
        'Load next',
        async () => {
          const res = await window.api.queue.loadNext(ev.instance);
          if (res.success) showToast(`Loaded ${res.loaded.team1} vs ${res.loaded.team2} on Server ${ev.instance}`, 'success');
          else showToast(`Load next failed: ${res.error}`, 'danger');
        },
        'success'
      );
    } else if (ev.kind === 'autoAdvancePending') {
      showToast(`Series over on Server ${ev.instance} — loading ${ev.next.team1} vs ${ev.next.team2} in 20s (auto-advance)`, 'info', { persist: true });
    } else if (ev.kind === 'autoAdvanced') {
      if (ev.result && ev.result.success) {
        showToast(`Auto-advanced: ${ev.result.loaded.team1} vs ${ev.result.loaded.team2} loaded on Server ${ev.instance}`, 'success', { persist: true });
      } else {
        showToast(`Auto-advance failed on Server ${ev.instance}: ${(ev.result && ev.result.error) || 'unknown error'}`, 'danger');
      }
    }
  });

  // First run (no server dir or RCON password yet): open the setup wizard.
  // Otherwise start on the servers page.
  (async () => {
    // One-time notice after a release-tied config.json reset — shown exactly
    // once, stays until clicked so it can't be missed under the wizard.
    try {
      const backup = await window.api.app.consumeConfigResetNotice();
      if (backup) {
        showToast(
          `This release starts with a fresh config.json — your previous settings were backed up to ${backup}. Run the setup wizard to reconfigure.`,
          'info',
          { persist: true }
        );
      }
    } catch { /* cosmetic only */ }
    try {
      const s = await window.api.config.getAll();
      const instances = await getInstances();
      const hasRcon = instances.some(inst => s[`server${inst}Rcon`]);
      if (!s.serverDir || !hasRcon) {
        navigateTo('wizard');
        return;
      }
    } catch { /* fall through to normal start */ }
    navigateTo('servers');
  })();
});

// Helper: show toast notification. Toasts stack; errors (and toasts with
// opts.persist) stay until clicked so they can't scroll away unseen.
function showToast(message, type = 'info', opts = {}) {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  toast.onclick = () => toast.remove();
  container.appendChild(toast);

  if (type !== 'danger' && !opts.persist) {
    setTimeout(() => {
      toast.classList.add('toast-out');
      setTimeout(() => toast.remove(), 220);
    }, 3500);
  }

  while (container.children.length > 5) {
    container.removeChild(container.firstChild);
  }
}

// Helper: styled confirm dialog replacing native confirm().
// Usage: if (!(await showConfirm('Delete this?', { danger: true }))) return;
function showConfirm(message, opts = {}) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true">
        <h3 class="modal-title"></h3>
        <div class="modal-body"></div>
        <div class="modal-actions">
          <button class="btn btn-secondary" data-act="cancel">Cancel</button>
          <button class="btn ${opts.danger ? 'btn-danger' : 'btn-primary'}" data-act="ok"></button>
        </div>
      </div>`;
    overlay.querySelector('.modal-title').textContent = opts.title || 'Confirm';
    overlay.querySelector('.modal-body').textContent = message;
    overlay.querySelector('[data-act="ok"]').textContent = opts.confirmLabel || 'Confirm';

    const done = (val) => {
      document.removeEventListener('keydown', onKey);
      overlay.remove();
      resolve(val);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') done(false);
      if (e.key === 'Enter') done(true);
    };
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) { done(false); return; }
      const btn = e.target.closest('button[data-act]');
      if (btn) done(btn.dataset.act === 'ok');
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);
    overlay.querySelector('[data-act="ok"]').focus();
  });
}

// Persistent toast with an action button (supervisor prompts and similar).
// Stays until clicked; the button removes the toast and runs the action.
function showActionToast(message, buttonLabel, onClick, type = 'info') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);
  }
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  const msg = document.createElement('span');
  msg.textContent = message + ' ';
  const btn = document.createElement('button');
  btn.className = 'btn btn-primary btn-sm';
  btn.style.marginLeft = '8px';
  btn.textContent = buttonLabel;
  btn.onclick = (e) => {
    e.stopPropagation();
    toast.remove();
    onClick();
  };
  toast.appendChild(msg);
  toast.appendChild(btn);
  toast.onclick = () => toast.remove();
  container.appendChild(toast);
}

// Supervisor "Restart & restore": start the server, reload the match that
// was on it, then offer the newest round backup of the crashed match.
async function runRestartAndRestore(instance) {
  showToast(`Restarting Server ${instance}… (waiting for boot can take a minute or two)`, 'info', { persist: true });
  const result = await window.api.supervisor.restartAndRestore(instance);
  if (!result.success) {
    showToast(`Restart failed: ${result.error}`, 'danger');
    return;
  }
  showToast(`Server ${instance} is back up${result.matchReloaded ? ` — match "${result.match.filename}" reloaded` : ''}`, 'success');
  offerBackupRestore(instance, result.backup);
}

// After a crash restart the match starts fresh; MatchZy's round backups can
// rewind it to where it was. Best offer, user decides.
function offerBackupRestore(instance, backup) {
  if (!backup) return;
  showActionToast(
    `Round ${backup.round} backup found for the crashed match on Server ${instance}.`,
    `Restore round ${backup.round}`,
    async () => {
      const res = await window.api.backups.restore(instance, backup.filename);
      if (res.success) {
        showToast(`Round ${backup.round} restored — teams must !unpause to continue`, 'success', { persist: true });
      } else {
        showToast(`Restore failed: ${res.error}`, 'danger');
      }
    },
    'success'
  );
}

// Persistent toast with a restart button, shown once an update is downloaded.
function showUpdateReadyToast(version) {
  if (document.getElementById('update-ready-toast')) return;
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);
  }
  const toast = document.createElement('div');
  toast.id = 'update-ready-toast';
  toast.className = 'toast toast-success';
  const msg = document.createElement('span');
  msg.textContent = `Dashboard ${version} downloaded. `;
  const btn = document.createElement('button');
  btn.className = 'btn btn-primary btn-sm';
  btn.style.marginLeft = '8px';
  btn.textContent = 'Restart to update';
  btn.onclick = (e) => {
    e.stopPropagation();
    window.api.update.install();
  };
  toast.appendChild(msg);
  toast.appendChild(btn);
  toast.onclick = () => toast.remove(); // dismiss; installs on next quit anyway
  container.appendChild(toast);
}

// Helper: escape a string for interpolation into HTML markup or attribute
// values. Anything user-controlled (filenames, team/player names, hostnames,
// server responses) must pass through this before landing in innerHTML.
function escapeHtml(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

// Helper: format date
function formatDate(isoString) {
  const d = new Date(isoString);
  return d.toLocaleDateString() + ' ' + d.toLocaleTimeString();
}

// Helper: format file size
function formatSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}
