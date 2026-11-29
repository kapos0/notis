const { app, BrowserWindow, ipcMain, dialog, Menu, shell, screen, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');

// ---------------------------------------------------------------------------
// Üretim / geliştirme ortamı ayarları
// ---------------------------------------------------------------------------
const isDev = process.env.VITE_DEV_SERVER_URL !== undefined;
const MAX_FILE_BYTES = 20 * 1024 * 1024; // 20 MB güvenlik sınırı

app.setName('Notis');

// Tekrarlı örnek kilidi: aynı anda birden fazla Notis penceresi açılmasını engeller.
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

/** @type {BrowserWindow | null} */
let mainWindow = null;

const getConfigPath = () => path.join(app.getPath('userData'), 'notis-config.json');
const getDefaultVaultDir = () => path.join(app.getPath('documents'), 'Notis-Vault');

/** @type {{ vaultDir?: string, seededDefault?: boolean, windowBounds?: { x?: number, y?: number, width: number, height: number, isMaximized?: boolean } }} */
let appConfig = {};
let currentVaultDir = getDefaultVaultDir();

// ---------------------------------------------------------------------------
// Yapılandırma kalıcılığı (Vault klasörü & pencere boyutları)
// ---------------------------------------------------------------------------

async function loadConfig() {
  try {
    const raw = await fs.readFile(getConfigPath(), 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      appConfig = parsed;
    }
  } catch {
    appConfig = {};
  }

  if (typeof appConfig.vaultDir === 'string' && appConfig.vaultDir.trim()) {
    try {
      const stat = await fs.stat(appConfig.vaultDir);
      if (stat.isDirectory()) {
        currentVaultDir = path.resolve(appConfig.vaultDir);
        return;
      }
    } catch {
      // Kayıtlı klasör silindiyse varsayılana dön
    }
  }
  currentVaultDir = getDefaultVaultDir();
}

async function saveConfig() {
  try {
    await fs.mkdir(path.dirname(getConfigPath()), { recursive: true });
    await fs.writeFile(getConfigPath(), JSON.stringify(appConfig, null, 2), 'utf8');
  } catch (err) {
    console.error('[Notis] Config kaydedilemedi:', err);
  }
}

/**
 * İlk açılışta varsayılan kasa boşsa paket içindeki başlangıç notlarını kopyalar.
 */
async function seedStarterVaultIfNeeded() {
  if (appConfig.seededDefault || currentVaultDir !== getDefaultVaultDir()) {
    return;
  }

  await fs.mkdir(currentVaultDir, { recursive: true });
  const existing = await fs.readdir(currentVaultDir);
  if (existing.filter((name) => !name.startsWith('.')).length > 0) {
    appConfig.seededDefault = true;
    await saveConfig();
    return;
  }

  const candidateDirs = [
    path.join(process.resourcesPath || '', 'vault'),
    path.join(__dirname, '..', 'vault'),
  ];
  const sourceDir = candidateDirs.find((dir) => dir && fsSync.existsSync(dir));
  if (sourceDir) {
    await fs.cp(sourceDir, currentVaultDir, { recursive: true, force: false });
  }

  appConfig.seededDefault = true;
  await saveConfig();
}

// ---------------------------------------------------------------------------
// Güvenlik yardımcıları
// ---------------------------------------------------------------------------

const isAllowedFile = (relPath) =>
  typeof relPath === 'string' &&
  (relPath.endsWith('.md') || relPath.endsWith('.mindmap.json'));

const getFileType = (relPath) =>
  relPath.endsWith('.mindmap.json') ? 'mindmap' : 'markdown';

const getDisplayName = (relPath) => {
  const base = path.basename(relPath);
  if (base.endsWith('.mindmap.json')) return base.slice(0, -'.mindmap.json'.length);
  if (base.endsWith('.md')) return base.slice(0, -'.md'.length);
  return base;
};

const isSafeExternalUrl = (rawUrl) => {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'mailto:'
    );
  } catch {
    return false;
  }
};

/**
 * Yol atlatma (path traversal) saldırılarını engeller.
 * @param {string} relPath
 * @returns {string | null}
 */
const resolveSafePath = (relPath) => {
  if (!relPath || typeof relPath !== 'string') return null;
  const cleaned = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!cleaned || cleaned.includes('\0')) return null;
  const baseDir = path.resolve(currentVaultDir);
  const resolved = path.resolve(baseDir, cleaned);
  if (!resolved.startsWith(baseDir + path.sep)) {
    return null;
  }
  return resolved;
};

/**
 * Symlink üzerinden kasa dışına kaçışı engeller.
 * @param {string} targetPath
 */
async function assertInsideVaultRealpath(targetPath) {
  const realBase = await fs.realpath(currentVaultDir);
  let probe = targetPath;
  while (true) {
    try {
      const realProbe = await fs.realpath(probe);
      if (realProbe !== realBase && !realProbe.startsWith(realBase + path.sep)) {
        throw new Error('Geçersiz dosya yolu');
      }
      return;
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        const parent = path.dirname(probe);
        if (parent === probe) throw new Error('Geçersiz dosya yolu');
        probe = parent;
        continue;
      }
      throw err;
    }
  }
}

/**
 * Vault dizinini özyinelemeli olarak tarar.
 */
async function scanVault() {
  await fs.mkdir(currentVaultDir, { recursive: true });
  const files = [];
  const folders = [];
  const contentsByPath = {};

  async function walk(dir, relDir) {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue;
      const fullPath = path.join(dir, entry.name);
      const relPath = relDir ? `${relDir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        folders.push(relPath);
        await walk(fullPath, relPath);
      } else if (entry.isFile() && isAllowedFile(relPath)) {
        const stat = await fs.stat(fullPath);
        if (stat.size > MAX_FILE_BYTES) continue;
        const content = await fs.readFile(fullPath, 'utf8');
        files.push({
          path: relPath,
          name: getDisplayName(relPath),
          folder: relDir,
          type: getFileType(relPath),
          updatedAt: stat.mtime.toISOString(),
          size: stat.size,
        });
        contentsByPath[relPath] = content;
      }
    }
  }

  await walk(currentVaultDir, '');
  files.sort((a, b) => a.path.localeCompare(b.path, 'tr'));
  folders.sort((a, b) => a.localeCompare(b, 'tr'));
  return { vaultPath: currentVaultDir, files, folders, contentsByPath };
}

// ---------------------------------------------------------------------------
// Uygulama menüsü (macOS kısayollarını korur, Win/Linux'ta temiz tutar)
// ---------------------------------------------------------------------------

function configureApplicationMenu() {
  if (process.platform === 'darwin') {
    const template = [
      {
        label: app.name,
        submenu: [
          { role: 'about' },
          { type: 'separator' },
          { role: 'services' },
          { type: 'separator' },
          { role: 'hide' },
          { role: 'hideOthers' },
          { role: 'unhide' },
          { type: 'separator' },
          { role: 'quit' },
        ],
      },
      {
        label: 'Düzenle',
        submenu: [
          { role: 'undo' },
          { role: 'redo' },
          { type: 'separator' },
          { role: 'cut' },
          { role: 'copy' },
          { role: 'paste' },
          { role: 'selectAll' },
        ],
      },
      {
        label: 'Pencere',
        submenu: [{ role: 'minimize' }, { role: 'zoom' }, { role: 'close' }],
      },
    ];
    Menu.setApplicationMenu(Menu.buildFromTemplate(template));
  } else {
    Menu.setApplicationMenu(null);
  }
}

function configureSessionSecurity() {
  session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => {
    callback(false);
  });

  if (!isDev) {
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      const csp = [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' https: http: data: blob:",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "frame-ancestors 'none'",
      ].join('; ');

      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': [csp],
        },
      });
    });
  }
}

// ---------------------------------------------------------------------------
// Pencere boyutlarını doğrulama & oluşturma
// ---------------------------------------------------------------------------

function getValidatedWindowBounds() {
  const saved = appConfig.windowBounds;
  const fallback = { width: 1380, height: 880 };
  if (!saved || typeof saved.width !== 'number' || typeof saved.height !== 'number') {
    return fallback;
  }

  const width = Math.max(960, Math.round(saved.width));
  const height = Math.max(620, Math.round(saved.height));

  if (typeof saved.x === 'number' && typeof saved.y === 'number') {
    const isVisibleOnAnyDisplay = screen.getAllDisplays().some((display) => {
      const area = display.workArea;
      return (
        saved.x >= area.x - 100 &&
        saved.x < area.x + area.width - 100 &&
        saved.y >= area.y - 50 &&
        saved.y < area.y + area.height - 100
      );
    });
    if (isVisibleOnAnyDisplay) {
      return { x: Math.round(saved.x), y: Math.round(saved.y), width, height };
    }
  }

  return { width, height };
}

function createWindow() {
  const bounds = getValidatedWindowBounds();
  const iconCandidate = path.join(__dirname, '..', 'public', 'favicon.svg');

  mainWindow = new BrowserWindow({
    ...bounds,
    minWidth: 960,
    minHeight: 620,
    title: 'Notis',
    icon: fsSync.existsSync(iconCandidate) ? iconCandidate : undefined,
    backgroundColor: '#131416',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: !isDev,
      devTools: isDev,
      spellcheck: false,
    },
  });

  if (appConfig.windowBounds?.isMaximized) {
    mainWindow.maximize();
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  // Harici bağlantıları tarayıcıda güvenli aç; beklenmedik navigasyonu engelle
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) {
      shell.openExternal(url).catch(() => {});
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (isDev && process.env.VITE_DEV_SERVER_URL && url.startsWith(process.env.VITE_DEV_SERVER_URL)) {
      return;
    }
    event.preventDefault();
    if (isSafeExternalUrl(url)) {
      shell.openExternal(url).catch(() => {});
    }
  });

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    console.error('[Notis] Renderer sonlandı:', details);
    if (details.reason !== 'clean-exit') {
      dialog
        .showMessageBox({
          type: 'error',
          title: 'Notis Yeniden Başlatılıyor',
          message: 'Arayüz beklenmedik şekilde sonlandı. Pencere yeniden yüklenecek.',
          buttons: ['Yeniden Yükle', 'Kapat'],
        })
        .then(({ response }) => {
          if (response === 0 && mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.reload();
          } else {
            app.quit();
          }
        })
        .catch(() => {});
    }
  });

  const persistWindowState = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const isMaximized = mainWindow.isMaximized();
    const currentBounds = isMaximized
      ? mainWindow.getNormalBounds()
      : mainWindow.getBounds();
    appConfig.windowBounds = {
      x: currentBounds.x,
      y: currentBounds.y,
      width: currentBounds.width,
      height: currentBounds.height,
      isMaximized,
    };
    saveConfig();
  };

  mainWindow.on('close', persistWindowState);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

// ---------------------------------------------------------------------------
// IPC işleyicileri
// ---------------------------------------------------------------------------

async function registerIpcHandlers() {
  ipcMain.handle('vault:index', async () => scanVault());

  ipcMain.handle('vault:saveFile', async (_event, payload) => {
    const relPath = payload?.relPath;
    const content = payload?.content;
    if (typeof relPath !== 'string' || typeof content !== 'string') {
      throw new Error('Geçersiz dosya verisi');
    }
    if (Buffer.byteLength(content, 'utf8') > MAX_FILE_BYTES) {
      throw new Error('Dosya boyutu 20 MB sınırını aşıyor');
    }
    const target = resolveSafePath(relPath);
    if (!target || !isAllowedFile(relPath)) {
      throw new Error('Geçersiz dosya yolu');
    }
    await assertInsideVaultRealpath(target);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, content, 'utf8');
    const stat = await fs.stat(target);
    return {
      path: relPath,
      name: getDisplayName(relPath),
      folder: path.dirname(relPath) === '.' ? '' : path.dirname(relPath).replace(/\\/g, '/'),
      type: getFileType(relPath),
      updatedAt: stat.mtime.toISOString(),
      size: stat.size,
    };
  });

  ipcMain.handle('vault:createFolder', async (_event, relPath) => {
    const target = resolveSafePath(relPath);
    if (!target) throw new Error('Geçersiz klasör adı');
    await assertInsideVaultRealpath(target);
    await fs.mkdir(target, { recursive: true });
    return { ok: true };
  });

  ipcMain.handle('vault:renameFile', async (_event, payload) => {
    const oldPath = payload?.oldPath;
    const newPath = payload?.newPath;
    const source = resolveSafePath(oldPath);
    const dest = resolveSafePath(newPath);
    if (
      !source ||
      !dest ||
      !isAllowedFile(oldPath) ||
      !isAllowedFile(newPath)
    ) {
      throw new Error('Geçersiz dosya yolu');
    }
    await assertInsideVaultRealpath(source);
    await assertInsideVaultRealpath(dest);

    if (source.toLowerCase() !== dest.toLowerCase()) {
      try {
        await fs.access(dest);
        throw new Error('Bu isimde bir dosya zaten mevcut');
      } catch (err) {
        if (err && err.code !== 'ENOENT') throw err;
      }
    }

    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.rename(source, dest);
    return { ok: true, path: newPath, name: getDisplayName(newPath) };
  });

  ipcMain.handle('vault:deleteFile', async (_event, relPath) => {
    const target = resolveSafePath(relPath);
    if (!target || !isAllowedFile(relPath)) throw new Error('Geçersiz dosya yolu');
    await assertInsideVaultRealpath(target);
    await fs.unlink(target);
    return { ok: true };
  });

  ipcMain.handle('vault:chooseFolder', async () => {
    const res = await dialog.showOpenDialog(mainWindow || undefined, {
      properties: ['openDirectory', 'createDirectory'],
      title: 'Yerel Not Klasörü Seçin',
    });
    if (!res.canceled && res.filePaths[0]) {
      currentVaultDir = path.resolve(res.filePaths[0]);
      appConfig.vaultDir = currentVaultDir;
      await saveConfig();
      return scanVault();
    }
    return null;
  });

  ipcMain.handle('vault:openInExplorer', async () => {
    await fs.mkdir(currentVaultDir, { recursive: true });
    const errMsg = await shell.openPath(currentVaultDir);
    return !errMsg;
  });

  ipcMain.handle('app:info', async () => ({
    version: app.getVersion(),
    platform: process.platform,
    isPackaged: app.isPackaged,
  }));

  ipcMain.handle('vault:exportPdf', async (_event, payload) => {
    const html = payload?.html;
    const defaultFileName = payload?.defaultFileName;
    if (typeof html !== 'string' || Buffer.byteLength(html, 'utf8') > MAX_FILE_BYTES) {
      throw new Error('Geçersiz PDF içeriği');
    }

    const safeDefault =
      typeof defaultFileName === 'string' && defaultFileName.trim()
        ? path.basename(defaultFileName.trim())
        : 'not.pdf';

    const res = await dialog.showSaveDialog(mainWindow || undefined, {
      title: 'PDF Olarak Dışa Aktar',
      defaultPath: safeDefault.endsWith('.pdf') ? safeDefault : `${safeDefault}.pdf`,
      filters: [{ name: 'PDF Belgesi', extensions: ['pdf'] }],
    });
    if (res.canceled || !res.filePath) {
      return false;
    }

    const printWin = new BrowserWindow({
      show: false,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        javascript: false,
      },
    });

    try {
      await printWin.loadURL(
        `data:text/html;charset=utf-8,${encodeURIComponent(html)}`
      );
      const pdfBuffer = await printWin.webContents.printToPDF({
        printBackground: true,
        margins: { top: 0.6, bottom: 0.6, left: 0.6, right: 0.6 },
      });
      await fs.writeFile(res.filePath, pdfBuffer);
      return true;
    } finally {
      if (!printWin.isDestroyed()) {
        printWin.destroy();
      }
    }
  });
}

// ---------------------------------------------------------------------------
// Uygulama yaşam döngüsü
// ---------------------------------------------------------------------------

app.whenReady().then(async () => {
  configureApplicationMenu();
  configureSessionSecurity();
  await loadConfig();
  await seedStarterVaultIfNeeded();
  await registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

process.on('uncaughtException', (err) => {
  console.error('[Notis] uncaughtException:', err);
});

process.on('unhandledRejection', (reason) => {
  console.error('[Notis] unhandledRejection:', reason);
});
