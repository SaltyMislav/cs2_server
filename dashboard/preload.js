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
    getLoadedAll: () => ipcRenderer.invoke('match:getLoadedAll'),
    clearLoaded: (instance) => ipcRenderer.invoke('match:clearLoaded', instance),
    endMatch: (instance) => ipcRenderer.invoke('match:endMatch', instance)
  },

  // Scoreboard
  scoreboard: {
    getStatus: (instance) => ipcRenderer.invoke('scoreboard:getStatus', instance)
  },

  // Webhooks
  webhook: {
    getEvents: () => ipcRenderer.invoke('webhook:getEvents'),
    start: () => ipcRenderer.invoke('webhook:start'),
    stop: () => ipcRenderer.invoke('webhook:stop'),
    isRunning: () => ipcRenderer.invoke('webhook:isRunning'),
    onEvent: (callback) => {
      ipcRenderer.on('webhook:event', (_, event) => callback(event));
    }
  },

  // Stats
  stats: {
    list: () => ipcRenderer.invoke('stats:list'),
    load: (filename) => ipcRenderer.invoke('stats:load', filename)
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

  // System Monitor
  monitor: {
    getUsage: () => ipcRenderer.invoke('monitor:getUsage')
  },

  // App
  app: {
    getRepoDir: () => ipcRenderer.invoke('app:getRepoDir')
  }
});
