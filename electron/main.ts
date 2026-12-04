import { app, BrowserWindow, dialog, ipcMain, Menu, net, protocol, screen, shell } from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { LocalVaultService, resolveSafePath } from './vaultService';
import type { VaultInfo, WorkspaceLayout } from '../src/types/notis';

const isDev = !app.isPackaged && process.env.ELECTRON_DEV === '1';

interface SavedWindowBounds {
  width: number;
  height: number;
  x?: number;
  y?: number;
  isMaximized?: boolean;
}

interface AppConfigFile {
  vaultPath?: string;
  windowBounds?: SavedWindowBounds;
}

let mainWindow: BrowserWindow | null = null;
let vaultService: LocalVaultService;
let boundsSaveTimer: NodeJS.Timeout | null = null;

// Allow images stored in <vault>/assets/ to load safely via notis-asset://
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'notis-asset',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
  },
]);

const configPath = () => path.join(app.getPath('userData'), 'notis-config.json');
const defaultVaultPath = () => path.join(app.getPath('documents'), 'Notis');

async function loadAppConfig(): Promise<AppConfigFile> {
  try {
    const raw = await fs.readFile(configPath(), 'utf-8');
    const parsed = JSON.parse(raw) as AppConfigFile;
    if (parsed && typeof parsed === 'object') return parsed;
  } catch {
    // First launch or unreadable config
  }
  return {};
}

async function saveAppConfigPatch(patch: Partial<AppConfigFile>): Promise<void> {
  const existing = await loadAppConfig();
  const next: AppConfigFile = { ...existing, ...patch };
  await fs.mkdir(path.dirname(configPath()), { recursive: true });
  await fs.writeFile(configPath(), JSON.stringify(next, null, 2), 'utf-8');
}

function getValidatedWindowBounds(saved?: SavedWindowBounds): SavedWindowBounds {
  const fallback: SavedWindowBounds = { width: 1280, height: 820 };
  if (!saved || typeof saved.width !== 'number' || typeof saved.height !== 'number') {
    return fallback;
  }

  const width = Math.max(640, Math.round(saved.width));
  const height = Math.max(480, Math.round(saved.height));

  if (typeof saved.x === 'number' && typeof saved.y === 'number') {
    const displays = screen.getAllDisplays();
    const isVisibleOnSomeDisplay = displays.some((display) => {
      const area = display.workArea;
      const overlapX = Math.max(
        0,
        Math.min(saved.x! + width, area.x + area.width) - Math.max(saved.x!, area.x),
      );
      const overlapY = Math.max(
        0,
        Math.min(saved.y! + height, area.y + area.height) - Math.max(saved.y!, area.y),
      );
      return overlapX >= 100 && overlapY >= 80;
    });

    if (isVisibleOnSomeDisplay) {
      return {
        width,
        height,
        x: Math.round(saved.x),
        y: Math.round(saved.y),
        isMaximized: Boolean(saved.isMaximized),
      };
    }
  }

  return { width, height, isMaximized: Boolean(saved.isMaximized) };
}

function getDialogParent(): BrowserWindow | undefined {
  const focused = BrowserWindow.getFocusedWindow();
  if (focused && !focused.isDestroyed()) return focused;
  if (mainWindow && !mainWindow.isDestroyed()) return mainWindow;
  return undefined;
}

function getVaultInfo(): VaultInfo {
  const vaultPath = vaultService.getVaultPath();
  return {
    vaultPath,
    vaultName: path.basename(vaultPath) || 'Notis',
    runtime: 'electron',
    platform: process.platform,
  };
}

function setupAssetProtocol(): void {
  protocol.handle('notis-asset', async (request) => {
    try {
      const parsed = new URL(request.url);
      const rawSegment = parsed.pathname && parsed.pathname !== '/' ? parsed.pathname : parsed.hostname;
      const decoded = decodeURIComponent(rawSegment.replace(/^\/+/, ''));
      if (!decoded || decoded.includes('/') || decoded.includes('\\') || decoded.includes('..')) {
        return new Response('Geçersiz görsel yolu', { status: 400 });
      }
      const filePath = vaultService.resolveAssetFilePath(decoded);
      await fs.access(filePath);
      return net.fetch(pathToFileURL(filePath).toString());
    } catch {
      return new Response('Görsel bulunamadı', { status: 404 });
    }
  });
}

function setupIpc(): void {
  ipcMain.handle('notis:get-vault-info', async () => {
    await vaultService.ensureInitialized();
    return getVaultInfo();
  });

  ipcMain.handle('notis:select-vault', async () => {
    const parent = getDialogParent();
    const options: Electron.OpenDialogOptions = {
      title: 'Notis Kasa Klasörünü Seçin',
      defaultPath: vaultService.getVaultPath(),
      properties: ['openDirectory', 'createDirectory'],
    };
    const res = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options);
    if (res.canceled || !res.filePaths[0]) return null;

    vaultService.setVaultPath(res.filePaths[0]);
    await vaultService.ensureInitialized();
    await saveAppConfigPatch({ vaultPath: res.filePaths[0] });
    return getVaultInfo();
  });

  ipcMain.handle('notis:list-tree', () => vaultService.listTree());
  ipcMain.handle('notis:read-note', (_e, relPath) => vaultService.readNote(String(relPath)));
  ipcMain.handle('notis:write-note', (_e, relPath, content) =>
    vaultService.writeNote(String(relPath), String(content)),
  );
  ipcMain.handle('notis:create-note', (_e, folder, title, body) =>
    vaultService.createNote(
      String(folder ?? ''),
      String(title ?? 'Adsız Not'),
      typeof body === 'string' ? body : undefined,
    ),
  );
  ipcMain.handle('notis:create-folder', (_e, parent, name) =>
    vaultService.createFolder(String(parent ?? ''), String(name ?? '')),
  );
  ipcMain.handle('notis:rename-entry', (_e, oldPath, newName) =>
    vaultService.renameEntry(String(oldPath), String(newName)),
  );
  ipcMain.handle('notis:delete-entry', (_e, relPath) => vaultService.deleteEntry(String(relPath)));
  ipcMain.handle('notis:toggle-pin', (_e, relPath) => vaultService.togglePin(String(relPath)));
  ipcMain.handle('notis:save-layout', (_e, layout) =>
    vaultService.saveLayout((layout ?? {}) as Partial<WorkspaceLayout>),
  );
  ipcMain.handle('notis:search-vault', (_e, query) => vaultService.searchVault(String(query ?? '')));
  ipcMain.handle('notis:list-assets', () => vaultService.listAssets());
  ipcMain.handle('notis:save-image-asset', (_e, fileName, dataBase64) =>
    vaultService.saveImageAsset(String(fileName ?? 'gorsel.png'), String(dataBase64 ?? '')),
  );

  ipcMain.handle('notis:pick-and-save-image', async () => {
    const parent = getDialogParent();
    const options: Electron.OpenDialogOptions = {
      title: 'Nota Eklenecek Görseli Seçin',
      properties: ['openFile'],
      filters: [{ name: 'Görseller', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'avif'] }],
    };
    const res = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options);
    if (res.canceled || !res.filePaths[0]) return null;
    return vaultService.copyImageFileToAssets(res.filePaths[0]);
  });

  ipcMain.handle('notis:reveal-in-folder', (_e, relPath) => {
    const target = relPath
      ? resolveSafePath(vaultService.getVaultPath(), String(relPath))
      : vaultService.getVaultPath();
    shell.showItemInFolder(target);
    return { ok: true };
  });
}

async function createWindow(savedBounds?: SavedWindowBounds): Promise<void> {
  const bounds = getValidatedWindowBounds(savedBounds);
  const meta = await vaultService.readMeta().catch(() => ({ pinnedPaths: [], layout: {} as Partial<WorkspaceLayout> }));
  const initialBg = meta.layout?.theme === 'dark' ? '#121316' : '#FAF9F6';

  mainWindow = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    x: bounds.x,
    y: bounds.y,
    minWidth: 640,
    minHeight: 480,
    resizable: true,
    maximizable: true,
    minimizable: true,
    fullscreenable: true,
    title: 'Notis',
    autoHideMenuBar: true,
    backgroundColor: initialBg,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: process.platform === 'darwin' ? { x: 14, y: 14 } : undefined,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: isDev,
    },
  });

  const persistCurrentBounds = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const isMaximized = mainWindow.isMaximized();
    const rect = isMaximized ? mainWindow.getNormalBounds() : mainWindow.getBounds();
    void saveAppConfigPatch({
      windowBounds: {
        width: rect.width,
        height: rect.height,
        x: rect.x,
        y: rect.y,
        isMaximized,
      },
    }).catch(() => {
      // Non-fatal bounds save error
    });
  };

  const scheduleBoundsSave = () => {
    if (boundsSaveTimer) clearTimeout(boundsSaveTimer);
    boundsSaveTimer = setTimeout(persistCurrentBounds, 250);
  };

  mainWindow.on('resize', scheduleBoundsSave);
  mainWindow.on('move', scheduleBoundsSave);
  mainWindow.on('maximize', scheduleBoundsSave);
  mainWindow.on('unmaximize', scheduleBoundsSave);
  mainWindow.on('close', () => {
    if (boundsSaveTimer) {
      clearTimeout(boundsSaveTimer);
      boundsSaveTimer = null;
    }
    persistCurrentBounds();
  });

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (bounds.isMaximized) {
      mainWindow.maximize();
    }
    mainWindow.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Open external http(s) links in the OS default browser instead of inside Electron
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const rendererIndexPath = path.join(__dirname, 'renderer', 'index.html');
  const allowedRendererUrl = pathToFileURL(rendererIndexPath).toString();

  mainWindow.webContents.on('will-navigate', (event, url) => {
    const devOrigin = process.env.VITE_DEV_SERVER_URL || 'http://localhost:3000';
    if (isDev && url.startsWith(devOrigin)) return;
    if (!isDev && (url === allowedRendererUrl || url.startsWith(`${allowedRendererUrl}#`))) return;

    event.preventDefault();
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url);
    }
  });

  if (isDev) {
    await mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL || 'http://localhost:3000');
  } else {
    await mainWindow.loadFile(rendererIndexPath);
  }
}

app.setName('Notis');

// Keep native copy/paste & window menus on macOS; hide menu bar on Windows/Linux
if (process.platform === 'darwin') {
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]),
  );
} else {
  Menu.setApplicationMenu(null);
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    const savedConfig = await loadAppConfig();
    vaultService = new LocalVaultService(savedConfig.vaultPath || defaultVaultPath());
    await vaultService.ensureInitialized();

    setupAssetProtocol();
    setupIpc();
    await createWindow(savedConfig.windowBounds);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        void loadAppConfig().then((cfg) => createWindow(cfg.windowBounds));
      }
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
