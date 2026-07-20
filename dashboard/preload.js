const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  // Config / Settings
  config: {
    get: (key) => ipcRenderer.invoke('config:get', key),
    set: (key, value) => ipcRenderer.invoke('config:set', key, value),
    getAll: () => ipcRenderer.invoke('config:getAll')
  },
  dialog: {
    selectFolder: () => ipcRenderer.invoke('dialog:selectFolder')
  },

  // Server Management
  server: {
    start: (instance) => ipcRenderer.invoke('server:start', instance),
    stop: (instance) => ipcRenderer.invoke('server:stop', instance),
    status: (instance) => ipcRenderer.invoke('server:status', instance),
    statusAll: () => ipcRenderer.invoke('server:statusAll')
  },

  // Server instances (add/remove/list)
  instances: {
    list: () => ipcRenderer.invoke('instances:list'),
    add: () => ipcRenderer.invoke('instances:add'),
    remove: (instance) => ipcRenderer.invoke('instances:remove', instance)
  },

  // RCON
  rcon: {
    connect: (instance) => ipcRenderer.invoke('rcon:connect', instance),
    exec: (instance, command) => ipcRenderer.invoke('rcon:exec', instance, command),
    disconnect: (instance) => ipcRenderer.invoke('rcon:disconnect', instance)
  },

  // Match Management
  match: {
    list: () => ipcRenderer.invoke('match:list'),
    load: (filename) => ipcRenderer.invoke('match:load', filename),
    save: (filename, data) => ipcRenderer.invoke('match:save', filename, data),
    delete: (filename) => ipcRenderer.invoke('match:delete', filename),
    loadOnServer: (instance, filename) => ipcRenderer.invoke('match:loadOnServer', instance, filename),
    startServerAndLoad: (instance, filename) => ipcRenderer.invoke('match:startServerAndLoad', instance, filename),
    getLoadedAll: () => ipcRenderer.invoke('match:getLoadedAll'),
    clearLoaded: (instance) => ipcRenderer.invoke('match:clearLoaded', instance),
    endMatch: (instance) => ipcRenderer.invoke('match:endMatch', instance),
    adminCommand: (instance, action, arg) => ipcRenderer.invoke('match:adminCommand', instance, action, arg),
    // Typed match-event push: fires for every MatchZy event with a resolved
    // server instance, carrying the folded live snapshot (scores/phase).
    onEvent: (callback) => {
      ipcRenderer.on('match:event', (_, data) => callback(data));
    }
  },

  // Match history (event timelines + series summaries)
  history: {
    list: () => ipcRenderer.invoke('history:list'),
    load: (matchid) => ipcRenderer.invoke('history:load', matchid)
  },

  // Team Library
  teams: {
    list: () => ipcRenderer.invoke('teams:list'),
    save: (team) => ipcRenderer.invoke('teams:save', team),
    delete: (id) => ipcRenderer.invoke('teams:delete', id)
  },

  // Roster helpers
  roster: {
    getConnected: (instance) => ipcRenderer.invoke('roster:getConnected', instance)
  },

  // Scoreboard
  scoreboard: {
    getMatch: (instance) => ipcRenderer.invoke('scoreboard:getMatch', instance)
  },

  // Webhooks
  webhook: {
    getEvents: () => ipcRenderer.invoke('webhook:getEvents'),
    start: () => ipcRenderer.invoke('webhook:start'),
    stop: () => ipcRenderer.invoke('webhook:stop'),
    isRunning: () => ipcRenderer.invoke('webhook:isRunning'),
    sendTest: () => ipcRenderer.invoke('webhook:sendTest'),
    onEvent: (callback) => {
      ipcRenderer.on('webhook:event', (_, event) => callback(event));
    },
    onNotifierStatus: (callback) => {
      ipcRenderer.on('notifier:status', (_, status) => callback(status));
    }
  },

  // GOTV controls
  gotv: {
    command: (instance, action, arg) => ipcRenderer.invoke('gotv:command', instance, action, arg)
  },

  // Stats (computed from recorded match events)
  stats: {
    list: () => ipcRenderer.invoke('stats:list'),
    load: (matchid) => ipcRenderer.invoke('stats:load', matchid),
    player: (steamid) => ipcRenderer.invoke('stats:player', steamid)
  },

  // Logs
  logs: {
    start: (instance) => ipcRenderer.invoke('logs:start', instance),
    stop: (instance) => ipcRenderer.invoke('logs:stop', instance),
    onLine: (callback) => {
      ipcRenderer.on('logs:line', (_, data) => callback(data));
    }
  },

  // Demos
  demos: {
    list: (instance) => ipcRenderer.invoke('demos:list', instance),
    delete: (filepath) => ipcRenderer.invoke('demos:delete', filepath),
    openFolder: (instance) => ipcRenderer.invoke('demos:openFolder', instance)
  },

  // Round backups (replay any past round)
  backups: {
    list: () => ipcRenderer.invoke('backups:list'),
    restore: (instance, filename) => ipcRenderer.invoke('backups:restore', instance, filename),
    openFolder: () => ipcRenderer.invoke('backups:openFolder')
  },

  // Admins (roles)
  admins: {
    list: () => ipcRenderer.invoke('admins:list'),
    save: (admins) => ipcRenderer.invoke('admins:save', admins)
  },

  // Match rules (managed MatchZy ruleset)
  rules: {
    get: () => ipcRenderer.invoke('rules:get'),
    save: (rules) => ipcRenderer.invoke('rules:save', rules)
  },

  // Match queue + batch start
  queue: {
    get: () => ipcRenderer.invoke('queue:get'),
    add: (instance, filenames) => ipcRenderer.invoke('queue:add', instance, filenames),
    remove: (instance, index) => ipcRenderer.invoke('queue:remove', instance, index),
    move: (instance, index, delta) => ipcRenderer.invoke('queue:move', instance, index, delta),
    loadNext: (instance) => ipcRenderer.invoke('queue:loadNext', instance),
    batchStart: () => ipcRenderer.invoke('queue:batchStart'),
    onChanged: (callback) => {
      ipcRenderer.on('queue:changed', (_, queues) => callback(queues));
    },
    onEvent: (callback) => {
      ipcRenderer.on('queue:event', (_, data) => callback(data));
    },
    onBatchLog: (callback) => {
      ipcRenderer.on('batch:log', (_, entry) => callback(entry));
    }
  },

  // Round generator
  rounds: {
    generate: (opts) => ipcRenderer.invoke('rounds:generate', opts)
  },

  // Map pool (Active Duty auto-follow or custom list)
  mapPool: {
    get: () => ipcRenderer.invoke('mapPool:get'),
    save: (settings) => ipcRenderer.invoke('mapPool:save', settings)
  },

  // Supervisor (crash watchdog)
  supervisor: {
    restartAndRestore: (instance) => ipcRenderer.invoke('supervisor:restartAndRestore', instance),
    onCrash: (callback) => {
      ipcRenderer.on('supervisor:crash', (_, data) => callback(data));
    },
    onAutoRestarted: (callback) => {
      ipcRenderer.on('supervisor:autoRestarted', (_, data) => callback(data));
    }
  },

  // Health checks
  health: {
    run: () => ipcRenderer.invoke('health:run'),
    fix: (id) => ipcRenderer.invoke('health:fix', id)
  },

  // Setup Wizard
  wizard: {
    checkServerDir: (dir) => ipcRenderer.invoke('wizard:checkServerDir', dir),
    checkPort: (port) => ipcRenderer.invoke('wizard:checkPort', port),
    apply: (data) => ipcRenderer.invoke('wizard:apply', data)
  },

  // Addon versions
  versions: {
    pinned: () => ipcRenderer.invoke('versions:pinned'),
    check: () => ipcRenderer.invoke('versions:check'),
    apply: (versions) => ipcRenderer.invoke('versions:apply', versions)
  },

  // Installer
  installer: {
    run: (task) => ipcRenderer.invoke('installer:run', task),
    cancel: () => ipcRenderer.invoke('installer:cancel'),
    isRunning: () => ipcRenderer.invoke('installer:isRunning'),
    onLog: (callback) => {
      ipcRenderer.on('installer:log', (_, entry) => callback(entry));
    }
  },

  // System Monitor
  monitor: {
    getUsage: () => ipcRenderer.invoke('monitor:getUsage')
  },

  // App
  app: {
    getRepoDir: () => ipcRenderer.invoke('app:getRepoDir'),
    getVersion: () => ipcRenderer.invoke('app:getVersion'),
    getLanIp: () => ipcRenderer.invoke('app:getLanIp'),
    openDataDir: () => ipcRenderer.invoke('app:openDataDir'),
    consumeConfigResetNotice: () => ipcRenderer.invoke('app:consumeConfigResetNotice'),
    exportConfig: () => ipcRenderer.invoke('app:exportConfig'),
    importConfig: () => ipcRenderer.invoke('app:importConfig')
  },

  // Dashboard updates
  update: {
    check: () => ipcRenderer.invoke('update:check'),
    state: () => ipcRenderer.invoke('update:state'),
    install: () => ipcRenderer.invoke('update:install'),
    openReleasePage: () => ipcRenderer.invoke('update:openReleasePage'),
    onEvent: (callback) => {
      ipcRenderer.on('update:event', (_, state) => callback(state));
    }
  }
});
