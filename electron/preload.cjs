const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  getVaultIndex: () => ipcRenderer.invoke('vault:index'),
  saveFile: (relPath, content) =>
    ipcRenderer.invoke('vault:saveFile', { relPath, content }),
  createFolder: (relPath) => ipcRenderer.invoke('vault:createFolder', relPath),
  renameFile: (oldPath, newPath) =>
    ipcRenderer.invoke('vault:renameFile', { oldPath, newPath }),
  deleteFile: (relPath) => ipcRenderer.invoke('vault:deleteFile', relPath),
  chooseVaultFolder: () => ipcRenderer.invoke('vault:chooseFolder'),
  openVaultInExplorer: () => ipcRenderer.invoke('vault:openInExplorer'),
  getAppInfo: () => ipcRenderer.invoke('app:info'),
  exportPdf: (html, defaultFileName) =>
    ipcRenderer.invoke('vault:exportPdf', { html, defaultFileName }),
});
