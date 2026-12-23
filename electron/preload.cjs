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
  onFlushBeforeClose: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = () => callback();
    ipcRenderer.on('app:flush-before-close', handler);
    return () => ipcRenderer.removeListener('app:flush-before-close', handler);
  },
  notifyFlushDone: () => {
    ipcRenderer.send('app:flush-done');
  },
});
