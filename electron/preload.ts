import { contextBridge, ipcRenderer } from 'electron';
import type { NotisElectronAPI, ThemeMode } from '../src/types/notis';

function readInitialTheme(): ThemeMode {
  const arg = process.argv.find((item) => item.startsWith('--notis-initial-theme='));
  return arg === '--notis-initial-theme=dark' ? 'dark' : 'light';
}

const api: NotisElectronAPI = {
  initialTheme: readInitialTheme(),
  getVaultInfo: () => ipcRenderer.invoke('notis:get-vault-info'),
  selectVaultFolder: () => ipcRenderer.invoke('notis:select-vault'),
  resetToPortableVault: () => ipcRenderer.invoke('notis:reset-portable-vault'),
  listTree: () => ipcRenderer.invoke('notis:list-tree'),
  readNote: (relativePath) => ipcRenderer.invoke('notis:read-note', relativePath),
  readFileInfo: (relativePath) => ipcRenderer.invoke('notis:read-file-info', relativePath),
  readBinaryFile: (relativePath) => ipcRenderer.invoke('notis:read-binary-file', relativePath),
  writeBinaryFile: (relativePath, data) =>
    ipcRenderer.invoke('notis:write-binary-file', relativePath, data),
  saveBinaryFileAs: (defaultName, data) =>
    ipcRenderer.invoke('notis:save-binary-file-as', defaultName, data),
  writeNote: (relativePath, content) => ipcRenderer.invoke('notis:write-note', relativePath, content),
  writeNoteSync: (relativePath, content) =>
    Boolean(ipcRenderer.sendSync('notis:write-note-sync', relativePath, content)),
  createNote: (folderPath, title, initialContent) =>
    ipcRenderer.invoke('notis:create-note', folderPath, title, initialContent),
  duplicateNote: (relativePath) => ipcRenderer.invoke('notis:duplicate-note', relativePath),
  createFolder: (parentPath, folderName) =>
    ipcRenderer.invoke('notis:create-folder', parentPath, folderName),
  renameEntry: (oldPath, newName) => ipcRenderer.invoke('notis:rename-entry', oldPath, newName),
  moveEntry: (oldPath, targetFolder) =>
    ipcRenderer.invoke('notis:move-entry', oldPath, targetFolder),
  deleteEntry: (relativePath) => ipcRenderer.invoke('notis:delete-entry', relativePath),
  togglePin: (relativePath) => ipcRenderer.invoke('notis:toggle-pin', relativePath),
  saveLayout: (layout) => ipcRenderer.invoke('notis:save-layout', layout),
  saveLayoutSync: (layout) => Boolean(ipcRenderer.sendSync('notis:save-layout-sync', layout)),
  searchVault: (query) => ipcRenderer.invoke('notis:search-vault', query),
  findBacklinks: (notePath, noteTitle) =>
    ipcRenderer.invoke('notis:find-backlinks', notePath, noteTitle),
  saveImageAsset: (fileName, dataBase64) =>
    ipcRenderer.invoke('notis:save-image-asset', fileName, dataBase64),
  pickAndSaveImage: () => ipcRenderer.invoke('notis:pick-and-save-image'),
  listAssets: () => ipcRenderer.invoke('notis:list-assets'),
  revealInFolder: (relativePath) => ipcRenderer.invoke('notis:reveal-in-folder', relativePath),
  exportNoteHtml: (title, htmlBody, theme) =>
    ipcRenderer.invoke('notis:export-html', title, htmlBody, theme),
  exportNotePdf: (title, htmlBody, theme) =>
    ipcRenderer.invoke('notis:export-pdf', title, htmlBody, theme),
};

contextBridge.exposeInMainWorld('notisAPI', api);
