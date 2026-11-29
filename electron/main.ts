import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  protocol,
  shell,
  type MenuItemConstructorOptions,
} from 'electron';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { LocalVaultService, resolveSafePath } from './vaultService';
import type { VaultInfo, WorkspaceLayout } from '../src/types/notis';

declare const __ELECTRON_PROD__: boolean;

const isDev = !__ELECTRON_PROD__ && (process.env.ELECTRON_DEV === '1' || Boolean(process.env.VITE_DEV_SERVER_URL));

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.avif': 'image/avif',
};

interface WindowState {
  width: number;
  height: number;
  x?: number;
  y?: number;
  maximized?: boolean;
}

interface AppConfig {
  vaultPath?: string;
  windowState?: WindowState;
}

let mainWindow: BrowserWindow | null = null;
let vaultService: LocalVaultService;
let appConfig: AppConfig = {};

// Register custom local asset scheme before app is ready so images in assets/ load securely
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'notis-asset',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
    },
  },
]);

function getConfigPath(): string {
  return path.join(app.getPath('userData'), 'notis-config.json');
}

function getDefaultVaultPath(): string {
  return path.join(app.getPath('documents'), 'Notis');
}

async function loadAppConfig(): Promise<AppConfig> {
  try {
    const raw = await fs.readFile(getConfigPath(), 'utf-8');
    const parsed = JSON.parse(raw) as AppConfig;
    if (parsed && typeof parsed === 'object') {
      return parsed;
    }
  } catch {
    // First launch: fall back to defaults
  }
  return {};
}

async function persistAppConfig(patch: Partial<AppConfig>): Promise<void> {
  appConfig = { ...appConfig, ...patch };
  const cfgPath = getConfigPath();
  await fs.mkdir(path.dirname(cfgPath), { recursive: true });
  await fs.writeFile(cfgPath, JSON.stringify(appConfig, null, 2), 'utf-8');
}

function buildVaultInfo(): VaultInfo {
  const vaultPath = vaultService.getVaultPath();
  return {
    vaultPath,
    vaultName: path.basename(vaultPath) || 'Notis',
    runtime: 'electron',
    platform: process.platform,
  };
}

function sendMenuAction(action: string): void {
  if (mainWindow) {
    mainWindow.webContents.send('notis:menu-action', action);
  }
}

function setupNativeMenu(): void {
  const isMac = process.platform === 'darwin';
  const template: MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: 'Notis',
            submenu: [
              { role: 'about' as const, label: 'Notis Hakkında' },
              { type: 'separator' as const },
              { role: 'hide' as const, label: 'Notis Gizle' },
              { role: 'hideOthers' as const, label: 'Diğerlerini Gizle' },
              { role: 'unhide' as const, label: 'Tümünü Göster' },
              { type: 'separator' as const },
              { role: 'quit' as const, label: 'Çıkış' },
            ],
          } satisfies MenuItemConstructorOptions,
        ]
      : []),
    {
      label: 'Dosya',
      submenu: [
        {
          label: 'Yeni Not',
          accelerator: 'CmdOrCtrl+N',
          click: () => sendMenuAction('new-note'),
        },
        {
          label: 'Yeni Klasör',
          accelerator: 'CmdOrCtrl+Shift+N',
          click: () => sendMenuAction('new-folder'),
        },
        { type: 'separator' },
        {
          label: 'Kasa Klasörü Seç…',
          accelerator: 'CmdOrCtrl+O',
          click: () => sendMenuAction('select-vault'),
        },
        {
          label: 'Klasörde Göster',
          click: () => sendMenuAction('reveal-vault'),
        },
        { type: 'separator' },
        isMac ? { role: 'close', label: 'Pencereyi Kapat' } : { role: 'quit', label: 'Çıkış' },
      ],
    },
    {
      label: 'Düzenle',
      submenu: [
        { role: 'undo', label: 'Geri Al' },
        { role: 'redo', label: 'Yinele' },
        { type: 'separator' },
        { role: 'cut', label: 'Kes' },
        { role: 'copy', label: 'Kopyala' },
        { role: 'paste', label: 'Yapıştır' },
        { role: 'selectAll', label: 'Tümünü Seç' },
      ],
    },
    {
      label: 'Görünüm',
      submenu: [
        {
          label: 'Sol Paneli Aç / Kapat',
          accelerator: 'CmdOrCtrl+\\',
          click: () => sendMenuAction('toggle-left-sidebar'),
        },
        {
          label: 'Sağ Paneli Aç / Kapat',
          accelerator: 'CmdOrCtrl+I',
          click: () => sendMenuAction('toggle-right-sidebar'),
        },
        {
          label: 'Odak Modu',
          accelerator: 'CmdOrCtrl+Shift+F',
          click: () => sendMenuAction('toggle-focus-mode'),
        },
        { type: 'separator' },
        {
          label: 'Yazma Modu',
          accelerator: 'CmdOrCtrl+1',
          click: () => sendMenuAction('mode-write'),
        },
        {
          label: 'Bölünmüş Mod',
          accelerator: 'CmdOrCtrl+2',
          click: () => sendMenuAction('mode-split'),
        },
        {
          label: 'Okuyucu Modu',
          accelerator: 'CmdOrCtrl+3',
          click: () => sendMenuAction('mode-read'),
        },
        { type: 'separator' },
        {
          label: 'Hızlı Arama / Komutlar',
          accelerator: 'CmdOrCtrl+K',
          click: () => sendMenuAction('command-palette'),
        },
        {
          label: 'Not İçinde Ara',
          accelerator: 'CmdOrCtrl+F',
          click: () => sendMenuAction('find-in-note'),
        },
        {
          label: 'Ana Ekran',
          accelerator: 'CmdOrCtrl+Shift+H',
          click: () => sendMenuAction('go-home'),
        },
      ],
    },
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

function registerIpcHandlers(): void {
  ipcMain.handle('notis:get-vault-info', async () => {
    await vaultService.ensureInitialized();
    return buildVaultInfo();
  });

  ipcMain.handle('notis:select-vault', async () => {
    const options = {
      title: 'Notis Kasa Klasörünü Seçin',
      defaultPath: vaultService.getVaultPath(),
      properties: ['openDirectory', 'createDirectory'] as Array<'openDirectory' | 'createDirectory'>,
    };
    const result = mainWindow
      ? await dialog.showOpenDialog(mainWindow, options)
      : await dialog.showOpenDialog(options);

    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }

    const chosen = result.filePaths[0];
    vaultService.setVaultPath(chosen);
    await vaultService.ensureInitialized();
    await persistAppConfig({ vaultPath: chosen });
    return buildVaultInfo();
  });

  ipcMain.handle('notis:list-tree', async () => vaultService.listTree());

  ipcMain.handle('notis:read-note', async (_event, relativePath) =>
    vaultService.readNote(String(relativePath)),
  );

  ipcMain.handle('notis:write-note', async (_event, relativePath, content) =>
    vaultService.writeNote(String(relativePath), String(content)),
  );

  ipcMain.handle('notis:create-note', async (_event, folderPath, title, initialContent) =>
    vaultService.createNote(
      String(folderPath ?? ''),
      String(title ?? 'Adsız Not'),
      typeof initialContent === 'string' ? initialContent : undefined,
    ),
  );

  ipcMain.handle('notis:create-folder', async (_event, parentPath, folderName) =>
    vaultService.createFolder(String(parentPath ?? ''), String(folderName ?? '')),
  );

  ipcMain.handle('notis:rename-entry', async (_event, oldPath, newName) =>
    vaultService.renameEntry(String(oldPath), String(newName)),
  );

  ipcMain.handle('notis:delete-entry', async (_event, relativePath) =>
    vaultService.deleteEntry(String(relativePath)),
  );

  ipcMain.handle('notis:toggle-pin', async (_event, relativePath) =>
    vaultService.togglePin(String(relativePath)),
  );

  ipcMain.handle('notis:save-layout', async (_event, layout) =>
    vaultService.saveLayout((layout ?? {}) as Partial<WorkspaceLayout>),
  );

  ipcMain.handle('notis:search-vault', async (_event, query) =>
    vaultService.searchVault(String(query ?? '')),
  );

  ipcMain.handle('notis:save-image-asset', async (_event, fileName, dataBase64) =>
    vaultService.saveImageAsset(String(fileName ?? 'gorsel.png'), String(dataBase64 ?? '')),
  );

  ipcMain.handle('notis:pick-and-save-image', async () => {
    const options = {
      title: 'Nota Eklenecek Görseli Seçin',
      properties: ['openFile'] as Array<'openFile'>,
      filters: [{ name: 'Görseller', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'avif'] }],
    };
    const result = mainWindow
      ? await dialog.showOpenDialog(mainWindow, options)
      : await dialog.showOpenDialog(options);
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    return vaultService.copyImageFileToAssets(result.filePaths[0]);
  });

  ipcMain.handle('notis:list-assets', async () => vaultService.listAssets());

  ipcMain.handle('notis:reveal-in-folder', async (_event, relativePath) => {
    const target = relativePath
      ? resolveSafePath(vaultService.getVaultPath(), String(relativePath))
      : vaultService.getVaultPath();
    shell.showItemInFolder(target);
    return { ok: true };
  });
}

function registerAssetProtocol(): void {
  protocol.handle('notis-asset', async (request) => {
    try {
      const parsed = new URL(request.url);
      const rawName = decodeURIComponent(path.basename(parsed.pathname || parsed.hostname));
      const filePath = vaultService.resolveAssetFilePath(rawName);
      const data = await fs.readFile(filePath);
      const ext = path.extname(filePath).toLowerCase();
      const mime = IMAGE_MIME_BY_EXT[ext] ?? 'application/octet-stream';
      return new Response(data, {
        status: 200,
        headers: {
          'Content-Type': mime,
          'Cache-Control': 'no-cache',
        },
      });
    } catch {
      return new Response('Görsel bulunamadı', { status: 404 });
    }
  });
}

async function createMainWindow(): Promise<void> {
  const preloadPath = path.join(__dirname, 'preload.cjs');
  const iconCandidate = path.join(__dirname, 'icon.png');
  const windowIcon = fsSync.existsSync(iconCandidate) ? iconCandidate : undefined;

  const savedWin = appConfig.windowState;
  const width = savedWin?.width && savedWin.width >= 820 ? savedWin.width : 1380;
  const height = savedWin?.height && savedWin.height >= 560 ? savedWin.height : 880;

  mainWindow = new BrowserWindow({
    width,
    height,
    x: typeof savedWin?.x === 'number' ? savedWin.x : undefined,
    y: typeof savedWin?.y === 'number' ? savedWin.y : undefined,
    minWidth: 820,
    minHeight: 560,
    title: 'Notis',
    icon: windowIcon,
    backgroundColor: '#FAF9F6',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: process.platform === 'darwin' ? { x: 14, y: 14 } : undefined,
    show: false,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: false,
      allowRunningInsecureContent: false,
      devTools: isDev,
      spellcheck: true,
    },
  });

  if (savedWin?.maximized) {
    mainWindow.maximize();
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  const saveWindowBounds = () => {
    if (!mainWindow) return;
    const maximized = mainWindow.isMaximized();
    const bounds = mainWindow.getBounds();
    void persistAppConfig({
      windowState: maximized
        ? { ...(appConfig.windowState ?? { width, height }), maximized: true }
        : { width: bounds.width, height: bounds.height, x: bounds.x, y: bounds.y, maximized: false },
    });
  };

  mainWindow.on('close', saveWindowBounds);

  // Security: block unexpected renderer navigation and open external links in OS browser
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    if (targetUrl.startsWith('https://') || targetUrl.startsWith('http://')) {
      if (!__ELECTRON_PROD__ && isDev && targetUrl.startsWith(process.env.VITE_DEV_SERVER_URL || 'http://localhost:3000')) {
        return;
      }
      event.preventDefault();
      void shell.openExternal(targetUrl);
      return;
    }
    if (!targetUrl.startsWith('file://')) {
      event.preventDefault();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  if (!__ELECTRON_PROD__ && isDev) {
    const devUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:3000';
    await mainWindow.loadURL(devUrl);
  } else {
    const rendererIndex = path.join(__dirname, 'renderer', 'index.html');
    await mainWindow.loadFile(rendererIndex);
  }
}

app.setName('Notis');
app.setAboutPanelOptions({
  applicationName: 'Notis',
  applicationVersion: app.getVersion(),
  copyright: 'Copyright © 2026 Notis',
  credits: 'Tamamen yerel, hesap gerektirmeyen Markdown not uygulaması.',
});

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app
    .whenReady()
    .then(async () => {
      appConfig = await loadAppConfig();
      const vaultPath =
        appConfig.vaultPath && typeof appConfig.vaultPath === 'string'
          ? appConfig.vaultPath
          : getDefaultVaultPath();
      vaultService = new LocalVaultService(vaultPath);
      await vaultService.ensureInitialized();

      registerAssetProtocol();
      registerIpcHandlers();
      setupNativeMenu();
      await createMainWindow();

      app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
          void createMainWindow();
        }
      });
    })
    .catch((err) => {
      const message = err instanceof Error ? err.message : String(err);
      dialog.showErrorBox('Notis Başlatma Hatası', `Yerel kasa başlatılamadı:\n${message}`);
      app.quit();
    });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
