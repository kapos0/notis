import { contextBridge, ipcRenderer } from 'electron';
import type { NotisElectronAPI } from '../src/types/notis';

const api: NotisElectronAPI = {
  getVaultInfo: () => ipcRenderer.invoke('notis:get-vault-info'),
  selectVaultFolder: () => ipcRenderer.invoke('notis:select-vault'),
  listTree: () => ipcRenderer.invoke('notis:list-tree'),
  readNote: (relativePath) => ipcRenderer.invoke('notis:read-note', relativePath),
  writeNote: (relativePath, content) => ipcRenderer.invoke('notis:write-note', relativePath, content),
  createNote: (folderPath, title, initialContent) =>
    ipcRenderer.invoke('notis:create-note', folderPath, title, initialContent),
  createFolder: (parentPath, folderName) =>
    ipcRenderer.invoke('notis:create-folder', parentPath, folderName),
  renameEntry: (oldPath, newName) => ipcRenderer.invoke('notis:rename-entry', oldPath, newName),
  deleteEntry: (relativePath) => ipcRenderer.invoke('notis:delete-entry', relativePath),
  togglePin: (relativePath) => ipcRenderer.invoke('notis:toggle-pin', relativePath),
  saveLayout: (layout) => ipcRenderer.invoke('notis:save-layout', layout),
  searchVault: (query) => ipcRenderer.invoke('notis:search-vault', query),
  saveImageAsset: (fileName, dataBase64) =>
    ipcRenderer.invoke('notis:save-image-asset', fileName, dataBase64),
  pickAndSaveImage: () => ipcRenderer.invoke('notis:pick-and-save-image'),
  listAssets: () => ipcRenderer.invoke('notis:list-assets'),
  revealInFolder: (relativePath) => ipcRenderer.invoke('notis:reveal-in-folder', relativePath),
};

contextBridge.exposeInMainWorld('notisAPI', api);
