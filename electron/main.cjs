'use strict';

const { app, BrowserWindow, shell } = require('electron');
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');

const DEV_URL = process.env.ELECTRON_START_URL || 'http://localhost:3000';

// Evita abrir dos ventanas de caja al mismo tiempo compitiendo por los datos locales
const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
}

let mainWindow = null;

function isServerReachable(urlString, timeoutMs = 600) {
  return new Promise((resolve) => {
    try {
      const req = http.get(urlString, (res) => {
        res.resume();
        resolve(res.statusCode >= 200 && res.statusCode < 500);
      });
      req.setTimeout(timeoutMs, () => {
        req.destroy();
        resolve(false);
      });
      req.on('error', () => resolve(false));
    } catch {
      resolve(false);
    }
  });
}

function resolveIconPath() {
  const candidates = [
    path.join(__dirname, '../public/pwa-512x512.png'),
    path.join(__dirname, '../dist/pwa-512x512.png'),
  ];
  return candidates.find((p) => fs.existsSync(p));
}

async function createMainWindow() {
  const iconPath = resolveIconPath();

  mainWindow = new BrowserWindow({
    width: 1366,
    height: 768,
    minWidth: 1024,
    minHeight: 680,
    title: 'MISELANEA Y PAPELERIA CANDYFE — POS',
    backgroundColor: '#F7F9FC',
    autoHideMenuBar: true,
    show: false,
    ...(iconPath ? { icon: iconPath } : {}),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    if (mainWindow) {
      mainWindow.show();
    }
  });

  // Abre enlaces externos en el navegador del sistema y evita ventanas internas no deseadas
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url).catch(() => undefined);
    }
    return { action: 'deny' };
  });

  const distIndex = path.join(__dirname, '../dist/index.html');

  if (!app.isPackaged) {
    const devReady = await isServerReachable(DEV_URL);
    if (devReady) {
      await mainWindow.loadURL(DEV_URL);
    } else if (fs.existsSync(distIndex)) {
      await mainWindow.loadFile(distIndex);
    } else {
      await mainWindow.loadURL(
        `data:text/html;charset=utf-8,${encodeURIComponent(
          '<!doctype html><html lang="es"><body style="font-family:sans-serif;padding:32px;color:#0A2540;"><h2>CandyFe POS</h2><p>Ejecuta primero <code>npm run dev</code> o <code>npm run build</code> antes de iniciar Electron.</p></body></html>'
        )}`
      );
    }
  } else {
    await mainWindow.loadFile(distIndex);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(() => {
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
