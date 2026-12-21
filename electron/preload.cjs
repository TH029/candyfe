'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('candyfeElectron', {
  isElectron: true,
  saveAutoBackup: (payload) => ipcRenderer.invoke('candyfe:save-auto-backup', payload),
  openBackupFolder: () => ipcRenderer.invoke('candyfe:open-backup-folder'),
});
