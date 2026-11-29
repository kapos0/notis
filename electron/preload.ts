import { contextBridge, ipcRenderer } from 'electron';
import type { NotisElectronAPI, WorkspaceLayout } from '../src/types/notis';

const api: NotisElectronAPI = {
  getVaultInfo: () => ipcRenderer.invoke('notis:get-vault-info') as ReturnType<NotisElectronAPI['getVaultInfo']>,
  selectVaultFolder: () =>
    ipcRenderer.invoke('notis:select-vault') as ReturnType<NotisElectronAPI['selectVaultFolder']>,
  listTree: () => ipcRenderer.invoke('notis:list-tree') as ReturnType<NotisElectronAPI['listTree']>,
  readNote: (relativePath: string) =>
    ipcRenderer.invoke('notis:read-note', relativePath) as ReturnType<NotisElectronAPI['readNote']>,
  writeNote: (relativePath: string, content: string) =>
    ipcRenderer.invoke('notis:write-note', relativePath, content) as ReturnType<NotisElectronAPI['writeNote']>,
  createNote: (folderPath: string, title: string, initialContent?: string) =>
    ipcRenderer.invoke('notis:create-note', folderPath, title, initialContent) as ReturnType<
      NotisElectronAPI['createNote']
    >,
  createFolder: (parentPath: string, folderName: string) =>
    ipcRenderer.invoke('notis:create-folder', parentPath, folderName) as ReturnType<
      NotisElectronAPI['createFolder']
    >,
  renameEntry: (oldPath: string, newName: string) =>
    ipcRenderer.invoke('notis:rename-entry', oldPath, newName) as ReturnType<NotisElectronAPI['renameEntry']>,
  deleteEntry: (relativePath: string) =>
    ipcRenderer.invoke('notis:delete-entry', relativePath) as ReturnType<NotisElectronAPI['deleteEntry']>,
  togglePin: (relativePath: string) =>
    ipcRenderer.invoke('notis:toggle-pin', relativePath) as ReturnType<NotisElectronAPI['togglePin']>,
  saveLayout: (layout: Partial<WorkspaceLayout>) =>
    ipcRenderer.invoke('notis:save-layout', layout) as ReturnType<NotisElectronAPI['saveLayout']>,
  searchVault: (query: string) =>
    ipcRenderer.invoke('notis:search-vault', query) as ReturnType<NotisElectronAPI['searchVault']>,
  saveImageAsset: (fileName: string, dataBase64: string) =>
    ipcRenderer.invoke('notis:save-image-asset', fileName, dataBase64) as ReturnType<
      NotisElectronAPI['saveImageAsset']
    >,
  pickAndSaveImage: () =>
    ipcRenderer.invoke('notis:pick-and-save-image') as ReturnType<
      NonNullable<NotisElectronAPI['pickAndSaveImage']>
    >,
  listAssets: () =>
    ipcRenderer.invoke('notis:list-assets') as ReturnType<NotisElectronAPI['listAssets']>,
  revealInFolder: (relativePath?: string) =>
    ipcRenderer.invoke('notis:reveal-in-folder', relativePath) as ReturnType<
      NotisElectronAPI['revealInFolder']
    >,
  onMenuAction: (callback: (action: string) => void) => {
    const listener = (_event: unknown, action: unknown) => {
      if (typeof action === 'string') {
        callback(action);
      }
    };
    ipcRenderer.on('notis:menu-action', listener);
    return () => {
      ipcRenderer.removeListener('notis:menu-action', listener);
    };
  },
};

contextBridge.exposeInMainWorld('notisAPI', api);
