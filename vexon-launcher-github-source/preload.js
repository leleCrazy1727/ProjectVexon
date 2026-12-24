const { contextBridge, ipcRenderer: ipc } = require('electron');
contextBridge.exposeInMainWorld('vexon', {
  config: () => ipc.invoke('config'),
  login: () => ipc.invoke('login'),
  restore: () => ipc.invoke('restore'),
  logout: () => ipc.invoke('logout'),
  downloadBuild: () => ipc.invoke('download-build'),
  launchBuild: () => ipc.invoke('launch-build'),
  discord: () => ipc.send('discord'),
  min: () => ipc.send('min'),
  close: () => ipc.send('close')
});
