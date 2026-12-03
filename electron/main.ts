import { app, BrowserWindow, dialog, ipcMain, Menu, net, protocol, shell } from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { LocalVaultService, resolveSafePath } from './vaultService';
import type { VaultInfo, WorkspaceLayout } from '../src/types/notis';

const isDev = !app.isPackaged && process.env.ELECTRON_DEV === '1';

let mainWindow: BrowserWindow | null = null;
let vaultService: LocalVaultService;

// Allow images stored in <vault>/assets/ to load safely via notis-asset://
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'notis-asset',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
  },
]);

const configPath = () => path.join(app.getPath('userData'), 'notis-config.json');
const defaultVaultPath = () => path.join(app.getPath('documents'), 'Notis');

async function loadSavedVaultPath(): Promise<string> {
  try {
    const raw = await fs.readFile(configPath(), 'utf-8');
    const parsed = JSON.parse(raw) as { vaultPath?: string };
    if (parsed.vaultPath) return parsed.vaultPath;
  } catch {
    // First launch: use default Documents/Notis folder
  }
  return defaultVaultPath();
}

async function saveVaultPath(vaultPath: string): Promise<void> {
  await fs.mkdir(path.dirname(configPath()), { recursive: true });
  await fs.writeFile(configPath(), JSON.stringify({ vaultPath }, null, 2), 'utf-8');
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
  protocol.handle('notis-asset', (request) => {
    try {
      const parsed = new URL(request.url);
      const fileName = decodeURIComponent(path.basename(parsed.pathname || parsed.hostname));
      const filePath = vaultService.resolveAssetFilePath(fileName);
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
    const res = await dialog.showOpenDialog(mainWindow!, {
      title: 'Notis Kasa Klasörünü Seçin',
      defaultPath: vaultService.getVaultPath(),
      properties: ['openDirectory', 'createDirectory'],
    });
    if (res.canceled || !res.filePaths[0]) return null;

    vaultService.setVaultPath(res.filePaths[0]);
    await vaultService.ensureInitialized();
    await saveVaultPath(res.filePaths[0]);
    return getVaultInfo();
  });

  ipcMain.handle('notis:list-tree', () => vaultService.listTree());
  ipcMain.handle('notis:read-note', (_e, relPath) => vaultService.readNote(String(relPath)));
  ipcMain.handle('notis:write-note', (_e, relPath, content) =>
    vaultService.writeNote(String(relPath), String(content)),
  );
  ipcMain.handle('notis:create-note', (_e, folder, title, body) =>
    vaultService.createNote(String(folder ?? ''), String(title ?? 'Adsız Not'), typeof body === 'string' ? body : undefined),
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
    const res = await dialog.showOpenDialog(mainWindow!, {
      title: 'Nota Eklenecek Görseli Seçin',
      properties: ['openFile'],
      filters: [{ name: 'Görseller', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'avif'] }],
    });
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

async function createWindow(): Promise<void> {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 820,
    minHeight: 560,
    title: 'Notis',
    autoHideMenuBar: true,
    backgroundColor: '#FAF9F6',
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

  mainWindow.once('ready-to-show', () => mainWindow?.show());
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

  mainWindow.webContents.on('will-navigate', (event, url) => {
    const devOrigin = process.env.VITE_DEV_SERVER_URL || 'http://localhost:3000';
    if (isDev && url.startsWith(devOrigin)) return;
    if (url.startsWith('https://') || url.startsWith('http://')) {
      event.preventDefault();
      void shell.openExternal(url);
    } else if (!url.startsWith('file://')) {
      event.preventDefault();
    }
  });

  if (isDev) {
    await mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL || 'http://localhost:3000');
  } else {
    await mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  }
}

app.setName('Notis');

// Keep native copy/paste menu on macOS; hide menu bar on Windows/Linux
if (process.platform === 'darwin') {
  Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }]));
} else {
  Menu.setApplicationMenu(null);
}

app.whenReady().then(async () => {
  vaultService = new LocalVaultService(await loadSavedVaultPath());
  await vaultService.ensureInitialized();

  setupAssetProtocol();
  setupIpc();
  await createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) void createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
