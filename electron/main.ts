import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  net,
  protocol,
  screen,
  shell,
  type MenuItemConstructorOptions,
} from 'electron';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  resolvePortablePaths,
  resolveStoredVaultPath,
  serializeVaultPath,
  type PortablePaths,
} from './portable';
import {
  isSupportedImageFile,
  isSupportedPdfFile,
  LocalVaultService,
  resolveSafePath,
  sanitizeEntryName,
} from './vaultService';
import type { ExportResult, ThemeMode, VaultInfo, WorkspaceLayout } from '../src/types/notis';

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

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.jfif': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
};

let mainWindow: BrowserWindow | null = null;
let vaultService: LocalVaultService;
let portablePaths: PortablePaths;
let boundsSaveTimer: NodeJS.Timeout | null = null;

// Allow images stored in <vault>/assets/ to load safely via notis-asset://
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'notis-asset',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
  },
]);

function readAppConfigSync(): AppConfigFile {
  try {
    const raw = fsSync.readFileSync(portablePaths.configFile, 'utf-8');
    const parsed = JSON.parse(raw) as AppConfigFile;
    if (parsed && typeof parsed === 'object') return parsed;
  } catch {
    // First launch or unreadable config
  }
  return {};
}

async function loadAppConfig(): Promise<AppConfigFile> {
  try {
    const raw = await fs.readFile(portablePaths.configFile, 'utf-8');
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
  const dir = path.dirname(portablePaths.configFile);
  await fs.mkdir(dir, { recursive: true });
  const tempPath = `${portablePaths.configFile}.tmp-${process.pid}-${Date.now()}`;
  try {
    await fs.writeFile(tempPath, JSON.stringify(next, null, 2), 'utf-8');
    await fs.rename(tempPath, portablePaths.configFile);
  } catch {
    await fs.rm(tempPath, { force: true }).catch(() => {});
    await fs.writeFile(portablePaths.configFile, JSON.stringify(next, null, 2), 'utf-8');
  }
}

function saveAppConfigPatchSync(patch: Partial<AppConfigFile>): void {
  try {
    const existing = readAppConfigSync();
    const next: AppConfigFile = { ...existing, ...patch };
    const dir = path.dirname(portablePaths.configFile);
    fsSync.mkdirSync(dir, { recursive: true });
    const tempPath = `${portablePaths.configFile}.tmp-sync-${process.pid}`;
    try {
      fsSync.writeFileSync(tempPath, JSON.stringify(next, null, 2), 'utf-8');
      fsSync.renameSync(tempPath, portablePaths.configFile);
    } catch {
      try {
        fsSync.unlinkSync(tempPath);
      } catch {
        // ignore
      }
      fsSync.writeFileSync(portablePaths.configFile, JSON.stringify(next, null, 2), 'utf-8');
    }
  } catch {
    // Non-fatal config save error on shutdown
  }
}

function getValidatedWindowBounds(saved?: SavedWindowBounds): SavedWindowBounds {
  const fallback: SavedWindowBounds = { width: 1280, height: 820 };
  if (!saved || typeof saved.width !== 'number' || typeof saved.height !== 'number') {
    return fallback;
  }

  const width = Math.max(680, Math.round(saved.width));
  const height = Math.max(500, Math.round(saved.height));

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
  const usingDefaultPortableVault =
    portablePaths.isPortable &&
    path.resolve(vaultPath) === path.resolve(portablePaths.defaultVaultPath);

  return {
    vaultPath,
    vaultName: path.basename(vaultPath) || 'Notis',
    runtime: 'electron',
    platform: process.platform,
    portable: portablePaths.isPortable,
    portableRoot: portablePaths.portableRoot,
    usingDefaultPortableVault,
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function inlineLocalAssetImages(html: string): Promise<string> {
  const assetUrlRegex = /notis-asset:\/\/assets\/([^"'\s)]+)/g;
  const matches = Array.from(html.matchAll(assetUrlRegex));
  if (matches.length === 0) return html;

  const replacements = new Map<string, string>();
  await Promise.all(
    matches.map(async (match) => {
      const fullUrl = match[0];
      if (replacements.has(fullUrl)) return;
      try {
        const fileName = decodeURIComponent(match[1]);
        const filePath = vaultService.resolveAssetFilePath(fileName);
        const data = await fs.readFile(filePath);
        const ext = path.extname(filePath).toLowerCase();
        const mime = MIME_BY_EXT[ext] ?? 'application/octet-stream';
        replacements.set(fullUrl, `data:${mime};base64,${data.toString('base64')}`);
      } catch {
        // Leave unchanged if missing
      }
    }),
  );

  return html.replace(assetUrlRegex, (full) => replacements.get(full) ?? full);
}

async function buildStandaloneExportHtml(
  title: string,
  htmlBody: string,
  theme: ThemeMode,
  forPdf: boolean,
): Promise<string> {
  const inlinedBody = await inlineLocalAssetImages(htmlBody);
  const dark = !forPdf && theme === 'dark';

  const bg = dark ? '#121316' : '#FFFFFF';
  const text = dark ? '#ECEAE4' : '#1A1918';
  const heading = dark ? '#F6F4EF' : '#111110';
  const muted = dark ? '#9B978E' : '#5C5852';
  const border = dark ? '#262932' : '#E6E3DC';
  const surface = dark ? '#181A1F' : '#F6F4EF';
  const accent = dark ? '#60A5FA' : '#1D4ED8';

  return `<!doctype html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)} — Notis</title>
  <style>
    :root { color-scheme: ${dark ? 'dark' : 'light'}; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: ${forPdf ? '0' : '48px 24px'};
      background: ${bg};
      color: ${text};
      font-family: Georgia, 'Times New Roman', serif;
      font-size: ${forPdf ? '14px' : '17px'};
      line-height: 1.75;
      -webkit-font-smoothing: antialiased;
    }
    article {
      max-width: ${forPdf ? '100%' : 'min(92vw, 960px)'};
      margin: 0 auto;
    }
    h1, h2, h3, h4, h5, h6 {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      color: ${heading};
      font-weight: 700;
      letter-spacing: -0.02em;
      line-height: 1.28;
      page-break-after: avoid;
      break-after: avoid;
    }
    h1 { font-size: 1.9em; margin: 0 0 1rem; padding-bottom: 0.5rem; border-bottom: 1px solid ${border}; }
    h2 { font-size: 1.38em; margin: 1.8rem 0 0.65rem; }
    h3 { font-size: 1.14em; margin: 1.4rem 0 0.45rem; }
    p { margin: 0 0 1rem; }
    ul, ol { margin: 0.25rem 0 1rem; padding-left: 1.5rem; }
    li { margin-bottom: 0.35rem; }
    blockquote {
      margin: 1.2rem 0;
      padding: 0.85rem 1.15rem;
      border-radius: 8px;
      border: 1px solid ${border};
      border-left: 3px solid ${accent};
      background: ${surface};
      color: ${muted};
    }
    blockquote p:last-child { margin-bottom: 0; }
    .notis-callout {
      margin: 1.25rem 0;
      padding: 0.9rem 1.1rem;
      border-radius: 8px;
      border: 1px solid ${border};
      border-left: 3.5px solid ${accent};
      background: ${surface};
      font-style: normal;
      break-inside: avoid;
    }
    .notis-callout-title {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      font-weight: 700;
      font-size: 0.85em;
      margin-bottom: 0.35rem;
      color: ${accent};
    }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 0.86em;
      padding: 0.12rem 0.35rem;
      border-radius: 4px;
      background: ${surface};
    }
    pre {
      margin: 1.2rem 0;
      padding: 0.95rem 1.1rem;
      border-radius: 8px;
      border: 1px solid ${border};
      background: ${surface};
      overflow-x: auto;
      break-inside: avoid;
    }
    pre code { padding: 0; background: transparent; font-size: 0.84em; }
    .notis-code-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-family: ui-monospace, monospace;
      font-size: 0.75em;
      color: ${muted};
      margin-bottom: 0.5rem;
      padding-bottom: 0.4rem;
      border-bottom: 1px solid ${border};
    }
    .notis-code-copy { display: none; }
    .notis-table-wrap {
      width: 100%;
      overflow-x: auto;
      margin: 1.2rem 0;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      font-size: 0.88em;
      break-inside: avoid;
    }
    th, td { text-align: left; padding: 0.55rem 0.75rem; border-bottom: 1px solid ${border}; }
    th { font-weight: 600; background: ${surface}; color: ${muted}; }
    a { color: ${accent}; text-decoration: underline; text-underline-offset: 3px; }
    .notis-wikilink {
      border: none;
      background: none;
      padding: 0;
      font: inherit;
      color: ${accent};
      text-decoration: underline;
      text-decoration-style: dotted;
    }
    .notis-highlight { background: rgba(250, 204, 21, 0.32); padding: 0.05rem 0.2rem; border-radius: 3px; }
    figure.notis-figure { margin: 1.25rem 0; break-inside: avoid; }
    figure.notis-figure img { max-width: 100%; max-height: 460px; border-radius: 8px; border: 1px solid ${border}; }
    figure.notis-figure figcaption { font-family: -apple-system, sans-serif; font-size: 0.78em; color: ${muted}; margin-top: 0.35rem; }
    hr { border: none; border-top: 1px solid ${border}; margin: 1.75rem 0; }
    .notis-footnotes { margin-top: 2rem; padding-top: 1rem; border-top: 1px solid ${border}; font-size: 0.88em; color: ${muted}; }
  </style>
</head>
<body>
  <article>${inlinedBody}</article>
</body>
</html>`;
}

function setupAssetProtocol(): void {
  protocol.handle('notis-asset', async (request) => {
    try {
      const parsed = new URL(request.url);
      let filePath: string;

      if (parsed.hostname === 'vault') {
        const rawPath = parsed.pathname.replace(/^\/+/, '');
        const decodedSegments = rawPath
          .split('/')
          .filter(Boolean)
          .map((seg) => decodeURIComponent(seg));
        if (
          decodedSegments.length === 0 ||
          decodedSegments.some((seg) => seg === '..' || seg.includes('/') || seg.includes('\\'))
        ) {
          return new Response('Geçersiz dosya yolu', { status: 400 });
        }
        const relPath = decodedSegments.join('/');
        if (!isSupportedImageFile(relPath) && !isSupportedPdfFile(relPath)) {
          return new Response('Desteklenmeyen dosya türü', { status: 403 });
        }
        filePath = resolveSafePath(vaultService.getVaultPath(), relPath);
      } else {
        const rawSegment = parsed.pathname && parsed.pathname !== '/' ? parsed.pathname : parsed.hostname;
        const decoded = decodeURIComponent(rawSegment.replace(/^\/+/, ''));
        if (!decoded || decoded.includes('/') || decoded.includes('\\') || decoded.includes('..')) {
          return new Response('Geçersiz görsel yolu', { status: 400 });
        }
        filePath = vaultService.resolveAssetFilePath(decoded);
      }

      await fs.access(filePath);
      const response = await net.fetch(pathToFileURL(filePath).toString());
      const headers = new Headers(response.headers);
      headers.set('Cache-Control', 'no-store');
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    } catch {
      return new Response('Dosya bulunamadı', { status: 404 });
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
    const serialized = serializeVaultPath(res.filePaths[0], portablePaths.portableRoot);
    await saveAppConfigPatch({ vaultPath: serialized });
    return getVaultInfo();
  });

  ipcMain.handle('notis:reset-portable-vault', async () => {
    if (!portablePaths.isPortable) return null;
    vaultService.setVaultPath(portablePaths.defaultVaultPath);
    await vaultService.ensureInitialized();
    const serialized = serializeVaultPath(
      portablePaths.defaultVaultPath,
      portablePaths.portableRoot,
    );
    await saveAppConfigPatch({ vaultPath: serialized });
    return getVaultInfo();
  });

  ipcMain.handle('notis:list-tree', () => vaultService.listTree());
  ipcMain.handle('notis:read-note', (_e, relPath) => vaultService.readNote(String(relPath)));
  ipcMain.handle('notis:read-file-info', (_e, relPath) => vaultService.readFileInfo(String(relPath)));
  ipcMain.handle('notis:read-binary-file', (_e, relPath) => vaultService.readBinaryFile(String(relPath)));
  ipcMain.handle('notis:write-binary-file', (_e, relPath, data: Uint8Array) =>
    vaultService.writeBinaryFile(String(relPath), data),
  );
  ipcMain.handle(
    'notis:save-binary-file-as',
    async (_e, rawDefaultName: string, data: Uint8Array): Promise<ExportResult> => {
      const safeName = sanitizeEntryName(String(rawDefaultName || 'Belge.pdf')) || 'Belge.pdf';
      const fileName = safeName.toLowerCase().endsWith('.pdf') ? safeName : `${safeName}.pdf`;
      const parent = getDialogParent();
      const options: Electron.SaveDialogOptions = {
        title: 'PDF Farklı Kaydet',
        defaultPath: path.join(vaultService.getVaultPath(), fileName),
        filters: [{ name: 'PDF Belgesi', extensions: ['pdf'] }],
      };
      const res = parent ? await dialog.showSaveDialog(parent, options) : await dialog.showSaveDialog(options);
      if (res.canceled || !res.filePath) {
        return { exported: false, canceled: true };
      }
      const buffer = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
      await fs.writeFile(res.filePath, buffer);
      return { exported: true, filePath: res.filePath };
    },
  );
  ipcMain.handle('notis:write-note', (_e, relPath, content) =>
    vaultService.writeNote(String(relPath), String(content)),
  );
  ipcMain.on('notis:write-note-sync', (event, relPath, content) => {
    try {
      event.returnValue = vaultService.writeNoteSync(String(relPath), String(content));
    } catch {
      event.returnValue = false;
    }
  });

  ipcMain.handle('notis:create-note', (_e, folder, title, body) =>
    vaultService.createNote(
      String(folder ?? ''),
      String(title ?? 'Adsız Not'),
      typeof body === 'string' ? body : undefined,
    ),
  );
  ipcMain.handle('notis:duplicate-note', (_e, relPath) =>
    vaultService.duplicateNote(String(relPath)),
  );
  ipcMain.handle('notis:create-folder', (_e, parent, name) =>
    vaultService.createFolder(String(parent ?? ''), String(name ?? '')),
  );
  ipcMain.handle('notis:rename-entry', (_e, oldPath, newName) =>
    vaultService.renameEntry(String(oldPath), String(newName)),
  );
  ipcMain.handle('notis:move-entry', (_e, oldPath, targetFolder) =>
    vaultService.moveEntry(String(oldPath), String(targetFolder ?? '')),
  );
  ipcMain.handle('notis:delete-entry', (_e, relPath) => vaultService.deleteEntry(String(relPath)));
  ipcMain.handle('notis:toggle-pin', (_e, relPath) => vaultService.togglePin(String(relPath)));
  ipcMain.handle('notis:save-layout', (_e, layout) =>
    vaultService.saveLayout((layout ?? {}) as Partial<WorkspaceLayout>),
  );
  ipcMain.on('notis:save-layout-sync', (event, layout) => {
    try {
      event.returnValue = vaultService.saveLayoutSync((layout ?? {}) as Partial<WorkspaceLayout>);
    } catch {
      event.returnValue = false;
    }
  });

  ipcMain.handle('notis:search-vault', (_e, query) => vaultService.searchVault(String(query ?? '')));
  ipcMain.handle('notis:find-backlinks', (_e, notePath, noteTitle) =>
    vaultService.findBacklinks(String(notePath ?? ''), String(noteTitle ?? '')),
  );
  ipcMain.handle('notis:list-assets', () => vaultService.listAssets());
  ipcMain.handle('notis:save-image-asset', (_e, fileName, dataBase64) =>
    vaultService.saveImageAsset(String(fileName ?? 'gorsel.png'), String(dataBase64 ?? '')),
  );

  ipcMain.handle('notis:pick-and-save-image', async () => {
    const parent = getDialogParent();
    const options: Electron.OpenDialogOptions = {
      title: 'Nota Eklenecek Görseli Seçin',
      properties: ['openFile'],
      filters: [{ name: 'Görseller', extensions: ['png', 'jpg', 'jpeg', 'jfif', 'webp', 'gif', 'svg', 'avif', 'bmp', 'ico'] }],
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

  ipcMain.handle(
    'notis:export-html',
    async (_e, rawTitle: string, rawHtmlBody: string, theme: ThemeMode): Promise<ExportResult> => {
      const safeName = sanitizeEntryName(String(rawTitle || 'Not')) || 'Not';
      const parent = getDialogParent();
      const options: Electron.SaveDialogOptions = {
        title: 'HTML Olarak Dışa Aktar',
        defaultPath: path.join(app.getPath('documents'), `${safeName}.html`),
        filters: [{ name: 'HTML Belgesi', extensions: ['html'] }],
      };
      const res = parent ? await dialog.showSaveDialog(parent, options) : await dialog.showSaveDialog(options);
      if (res.canceled || !res.filePath) {
        return { exported: false, canceled: true };
      }
      const doc = await buildStandaloneExportHtml(safeName, String(rawHtmlBody ?? ''), theme, false);
      await fs.writeFile(res.filePath, doc, 'utf-8');
      return { exported: true, filePath: res.filePath };
    },
  );

  ipcMain.handle(
    'notis:export-pdf',
    async (_e, rawTitle: string, rawHtmlBody: string, theme: ThemeMode): Promise<ExportResult> => {
      const safeName = sanitizeEntryName(String(rawTitle || 'Not')) || 'Not';
      const parent = getDialogParent();
      const options: Electron.SaveDialogOptions = {
        title: 'PDF Olarak Dışa Aktar',
        defaultPath: path.join(app.getPath('documents'), `${safeName}.pdf`),
        filters: [{ name: 'PDF Belgesi', extensions: ['pdf'] }],
      };
      const res = parent ? await dialog.showSaveDialog(parent, options) : await dialog.showSaveDialog(options);
      if (res.canceled || !res.filePath) {
        return { exported: false, canceled: true };
      }

      const htmlDoc = await buildStandaloneExportHtml(safeName, String(rawHtmlBody ?? ''), theme, true);
      const tempHtmlPath = path.join(
        os.tmpdir(),
        `notis-export-${process.pid}-${Date.now()}.html`,
      );
      let printWin: BrowserWindow | null = null;
      try {
        await fs.writeFile(tempHtmlPath, htmlDoc, 'utf-8');
        printWin = new BrowserWindow({
          show: false,
          width: 900,
          height: 1200,
          webPreferences: {
            sandbox: true,
            contextIsolation: true,
            nodeIntegration: false,
          },
        });
        await printWin.loadFile(tempHtmlPath);
        const pdfBuffer = await printWin.webContents.printToPDF({
          printBackground: true,
          pageSize: 'A4',
          margins: {
            top: 0.65,
            bottom: 0.65,
            left: 0.65,
            right: 0.65,
          },
        });
        await fs.writeFile(res.filePath, pdfBuffer);
        return { exported: true, filePath: res.filePath };
      } finally {
        if (printWin && !printWin.isDestroyed()) {
          printWin.destroy();
        }
        await fs.rm(tempHtmlPath, { force: true }).catch(() => {});
      }
    },
  );
}

function attachNativeContextMenu(win: BrowserWindow): void {
  win.webContents.on('context-menu', (_event, params) => {
    const template: MenuItemConstructorOptions[] = [];

    if (params.misspelledWord && params.dictionarySuggestions.length > 0) {
      for (const suggestion of params.dictionarySuggestions.slice(0, 5)) {
        template.push({
          label: suggestion,
          click: () => win.webContents.replaceMisspelling(suggestion),
        });
      }
      template.push({ type: 'separator' });
    }

    if (params.isEditable) {
      template.push(
        { role: 'undo', label: 'Geri Al' },
        { role: 'redo', label: 'Yinele' },
        { type: 'separator' },
        { role: 'cut', label: 'Kes' },
        { role: 'copy', label: 'Kopyala' },
        { role: 'paste', label: 'Yapıştır' },
        { type: 'separator' },
        { role: 'selectAll', label: 'Tümünü Seç' },
      );
    } else if (params.selectionText.trim().length > 0) {
      template.push(
        { role: 'copy', label: 'Kopyala' },
        { type: 'separator' },
        { role: 'selectAll', label: 'Tümünü Seç' },
      );
    }

    if (template.length > 0) {
      const menu = Menu.buildFromTemplate(template);
      menu.popup({ window: win });
    }
  });
}

async function createWindow(savedBounds?: SavedWindowBounds): Promise<void> {
  const bounds = getValidatedWindowBounds(savedBounds);
  const meta = await vaultService
    .readMeta()
    .catch(() => ({ pinnedPaths: [], layout: {} as Partial<WorkspaceLayout> }));
  const initialTheme: ThemeMode = meta.layout?.theme === 'dark' ? 'dark' : 'light';
  const initialBg = initialTheme === 'dark' ? '#121316' : '#FAF9F6';

  const iconCandidate = path.join(__dirname, 'icon.png');
  const windowIcon = fsSync.existsSync(iconCandidate) ? iconCandidate : undefined;

  mainWindow = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    x: bounds.x,
    y: bounds.y,
    minWidth: 680,
    minHeight: 500,
    resizable: true,
    maximizable: true,
    minimizable: true,
    fullscreenable: true,
    title: 'Notis',
    icon: windowIcon,
    autoHideMenuBar: true,
    backgroundColor: initialBg,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: process.platform === 'darwin' ? { x: 14, y: 14 } : undefined,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      additionalArguments: [`--notis-initial-theme=${initialTheme}`],
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: isDev,
      spellcheck: true,
    },
  });

  attachNativeContextMenu(mainWindow);

  const captureWindowBounds = (): SavedWindowBounds | null => {
    if (!mainWindow || mainWindow.isDestroyed()) return null;
    const isMaximized = mainWindow.isMaximized();
    const rect = isMaximized ? mainWindow.getNormalBounds() : mainWindow.getBounds();
    return {
      width: rect.width,
      height: rect.height,
      x: rect.x,
      y: rect.y,
      isMaximized,
    };
  };

  const persistCurrentBounds = () => {
    const nextBounds = captureWindowBounds();
    if (!nextBounds) return;
    void saveAppConfigPatch({ windowBounds: nextBounds }).catch(() => {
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
    const nextBounds = captureWindowBounds();
    if (nextBounds) {
      saveAppConfigPatchSync({ windowBounds: nextBounds });
    }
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

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    if (details.reason === 'clean-exit') return;
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const response = dialog.showMessageBoxSync(mainWindow, {
      type: 'error',
      title: 'Notis',
      message: 'Uygulama penceresi beklenmedik şekilde sonlandı.',
      detail: 'Notlarınız yerel diskinizde güvende. Pencereyi yeniden yüklemek ister misiniz?',
      buttons: ['Yeniden Yükle', 'Kapat'],
      defaultId: 0,
      cancelId: 1,
    });
    if (response === 0) {
      mainWindow.reload();
    } else {
      app.quit();
    }
  });

  // Open external http(s) links in the OS default browser instead of inside Electron
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url).catch(() => {});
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
      void shell.openExternal(url).catch(() => {});
    }
  });

  if (isDev) {
    await mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL || 'http://localhost:3000');
  } else {
    await mainWindow.loadFile(rendererIndexPath);
  }
}

app.setName('Notis');

process.on('unhandledRejection', (reason) => {
  console.error('[Notis unhandledRejection]', reason);
});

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
    portablePaths = resolvePortablePaths({
      env: process.env,
      isPackaged: app.isPackaged,
      execPath: process.execPath,
      userDataPath: app.getPath('userData'),
      documentsPath: app.getPath('documents'),
    });

    const savedConfig = await loadAppConfig();
    const resolvedVault = resolveStoredVaultPath(
      savedConfig.vaultPath,
      portablePaths.defaultVaultPath,
      portablePaths.portableRoot,
    );

    vaultService = new LocalVaultService(resolvedVault, {
      moveToTrash: (absPath) => shell.trashItem(absPath),
    });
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
