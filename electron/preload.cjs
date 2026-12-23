'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('candyfeElectron', {
  isElectron: true,
  saveAutoBackup: (payload) => ipcRenderer.invoke('candyfe:save-auto-backup', payload),
  openBackupFolder: () => ipcRenderer.invoke('candyfe:open-backup-folder'),
  syncInventory: (payload) => ipcRenderer.invoke('inventory:sync', payload),
  onInventoryUpdated: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, detail) => callback(detail);
    ipcRenderer.on('inventory:updated', handler);
    return () => ipcRenderer.removeListener('inventory:updated', handler);
  },
});
