const { app, BrowserWindow, ipcMain, dialog, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');

// ---------------------------------------------------------------------------
// Üretim / geliştirme ortamı ayarları
// ---------------------------------------------------------------------------
const isDev = process.env.VITE_DEV_SERVER_URL !== undefined;

// Uygulama görünen adı
app.setName('Notis');

// Varsayılan Electron menü çubuğu (File, Edit, View, Window, Help) kaldırılır.
Menu.setApplicationMenu(null);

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

let currentVaultDir = path.join(app.getPath('documents'), 'Notis-Vault');

// ---------------------------------------------------------------------------
// Yardımcı fonksiyonlar
// ---------------------------------------------------------------------------

/** Dosya türünü uzantı üzerinden çözümler. */
const isAllowedFile = (relPath) =>
  relPath.endsWith('.md') || relPath.endsWith('.mindmap.json');

const getFileType = (relPath) =>
  relPath.endsWith('.mindmap.json') ? 'mindmap' : 'markdown';

const getDisplayName = (relPath) => {
  const base = path.basename(relPath);
  if (base.endsWith('.mindmap.json')) return base.slice(0, -'.mindmap.json'.length);
  if (base.endsWith('.md')) return base.slice(0, -'.md'.length);
  return base;
};

/**
 * Yol atlatma (path traversal) saldırılarını engeller.
 * Verilen göreli yolun vault kökünde kalıp kalmadığını kontrol eder.
 * @param {string} relPath - Vault içindeki göreli dosya yolu
 * @returns {string|null} Güvenli mutlak yol veya null
 */
const resolveSafePath = (relPath) => {
  if (!relPath || typeof relPath !== 'string') return null;
  const cleaned = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!cleaned || cleaned.includes('\0')) return null;
  const resolved = path.resolve(currentVaultDir, cleaned);
  if (resolved !== currentVaultDir && !resolved.startsWith(currentVaultDir + path.sep)) {
    return null;
  }
  return resolved;
};

/**
 * Vault dizinini recursive olarak tarar ve dosya / klasör listesini döndürür.
 * @returns {Promise<{
 *   vaultPath: string,
 *   files: Array<{path, name, folder, type, updatedAt, size}>,
 *   folders: string[],
 *   contentsByPath: Record<string, string>
 * }>}
 */
async function scanVault() {
  await fs.mkdir(currentVaultDir, { recursive: true });
  const files = [];
  const folders = [];
  const contentsByPath = {};

  async function walk(dir, relDir) {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const fullPath = path.join(dir, entry.name);
      const relPath = relDir ? `${relDir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        folders.push(relPath);
        await walk(fullPath, relPath);
      } else if (entry.isFile() && isAllowedFile(relPath)) {
        const [stat, content] = await Promise.all([
          fs.stat(fullPath),
          fs.readFile(fullPath, 'utf8'),
        ]);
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
// Ana pencere oluşturma
// ---------------------------------------------------------------------------

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 960,
    minHeight: 620,
    title: 'Notis',
    backgroundColor: '#131416',
    show: false, // İçerik yüklenene kadar gizle -> daha akıcı ilk çizim
    autoHideMenuBar: true, // Menü çubuğu gizli (Alt ile görünür)
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: !isDev, // Üretimde renderer sandbox'ında çalışır
      devTools: isDev, // Sadece geliştirme ortamında DevTools erişimi
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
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

  ipcMain.handle(
    'vault:saveFile',
    async (_event, { relPath, content }) => {
      const target = resolveSafePath(relPath);
      if (!target || !isAllowedFile(relPath)) {
        throw new Error('Geçersiz dosya yolu');
      }
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, content, 'utf8');
      const stat = await fs.stat(target);
      return {
        path: relPath,
        name: getDisplayName(relPath),
        type: getFileType(relPath),
        updatedAt: stat.mtime.toISOString(),
        size: stat.size,
      };
    }
  );

  ipcMain.handle('vault:createFolder', async (_event, relPath) => {
    const target = resolveSafePath(relPath);
    if (!target) throw new Error('Geçersiz klasör adı');
    await fs.mkdir(target, { recursive: true });
    return { ok: true };
  });

  ipcMain.handle(
    'vault:renameFile',
    async (_event, { oldPath, newPath }) => {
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
      await fs.mkdir(path.dirname(dest), { recursive: true });
      await fs.rename(source, dest);
      return { ok: true, path: newPath, name: getDisplayName(newPath) };
    }
  );

  ipcMain.handle('vault:deleteFile', async (_event, relPath) => {
    const target = resolveSafePath(relPath);
    if (!target || !isAllowedFile(relPath)) throw new Error('Geçersiz dosya yolu');
    await fs.unlink(target);
    return { ok: true };
  });

  ipcMain.handle('vault:chooseFolder', async () => {
    const res = await dialog.showOpenDialog({
      properties: ['openDirectory', 'createDirectory'],
      title: 'Yerel Not Klasörü Seçin',
    });
    if (!res.canceled && res.filePaths[0]) {
      currentVaultDir = res.filePaths[0];
      return scanVault();
    }
    return null;
  });

  ipcMain.handle(
    'vault:exportPdf',
    async (_event, { html, defaultFileName }) => {
      const res = await dialog.showSaveDialog({
        title: 'PDF Olarak Dışa Aktar',
        defaultPath: defaultFileName || 'not.pdf',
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
        printWin.destroy();
      }
    }
  );
}

// ---------------------------------------------------------------------------
// Uygulama yaşam döngüsü
// ---------------------------------------------------------------------------

app.whenReady().then(async () => {
  await registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Kritik hata yakalama
process.on('uncaughtException', (err) => {
  console.error('[Notis] uncaughtException:', err);
});

process.on('unhandledRejection', (reason) => {
  console.error('[Notis] unhandledRejection:', reason);
});
