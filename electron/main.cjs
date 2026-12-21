'use strict';

const { app, BrowserWindow, ipcMain, shell } = require('electron');
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');

const DEV_URL = process.env.ELECTRON_START_URL || 'http://localhost:3000';
const AUTO_BACKUP_DIR_NAME = 'CandyFe POS Respaldos';
const AUTO_BACKUP_PATTERN = /^respaldo-\d{4}-\d{2}-\d{2}\.json$/;
const MAX_AUTO_BACKUPS = 30;

function getAutoBackupDir() {
  const dir = path.join(app.getPath('documents'), AUTO_BACKUP_DIR_NAME);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

ipcMain.handle('candyfe:save-auto-backup', async (_event, payload) => {
  try {
    const filename =
      payload && typeof payload.filename === 'string' && AUTO_BACKUP_PATTERN.test(payload.filename)
        ? payload.filename
        : `respaldo-${new Date().toISOString().slice(0, 10)}.json`;
    const content = payload && typeof payload.content === 'string' ? payload.content : '';
    if (!content) return { ok: false, error: 'Contenido vacío.' };

    const dir = getAutoBackupDir();
    const fullPath = path.join(dir, filename);
    fs.writeFileSync(fullPath, content, 'utf8');

    // Conservar solo los últimos 30 archivos que coincidan con el patrón propio
    const files = fs
      .readdirSync(dir)
      .filter((f) => AUTO_BACKUP_PATTERN.test(f))
      .sort()
      .reverse();
    for (const old of files.slice(MAX_AUTO_BACKUPS)) {
      try {
        fs.unlinkSync(path.join(dir, old));
      } catch {
        // Ignorar si un archivo está en uso
      }
    }

    return { ok: true, path: fullPath };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'No se pudo guardar el respaldo.' };
  }
});

ipcMain.handle('candyfe:open-backup-folder', async () => {
  try {
    const dir = getAutoBackupDir();
    const errMsg = await shell.openPath(dir);
    if (errMsg) return { ok: false, error: errMsg };
    return { ok: true, path: dir };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'No se pudo abrir la carpeta.' };
  }
});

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
      preload: path.join(__dirname, 'preload.cjs'),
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
