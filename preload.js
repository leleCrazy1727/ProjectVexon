const { contextBridge, ipcRenderer: ipc } = require('electron');
contextBridge.exposeInMainWorld('vexon', {
  config: () => ipc.invoke('config'),
  login: () => ipc.invoke('login'),
  restore: () => ipc.invoke('restore'),
  logout: () => ipc.invoke('logout'),
  downloadBuild: () => ipc.invoke('download-build'),
  importBuild: () => ipc.invoke('import-build'),
  launchBuild: (userId, locale) => ipc.invoke('launch-build', { userId, locale }),
  stopBuild: () => ipc.invoke('stop-build'),
  onGameStatus: callback => ipc.on('game-status', (_, status) => callback(status)),
  onUpdateStatus: callback => ipc.on('update-status', (_, data) => callback(data)),
  discord: () => ipc.send('discord'),
  min: () => ipc.send('min'),
  close: () => ipc.send('close')
});
