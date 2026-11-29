import type { VaultItem } from '../types/vault';

export interface VaultIndexResponse {
  vaultPath: string;
  files: VaultItem[];
  folders: string[];
  contentsByPath: Record<string, string>;
}

interface ElectronBridge {
  isElectron: boolean;
  getVaultIndex: () => Promise<VaultIndexResponse>;
  saveFile: (relPath: string, content: string) => Promise<VaultItem>;
  createFolder: (relPath: string) => Promise<{ ok: boolean }>;
  renameFile: (
    oldPath: string,
    newPath: string
  ) => Promise<{ ok: boolean; path: string; name: string }>;
  deleteFile: (relPath: string) => Promise<{ ok: boolean }>;
  chooseVaultFolder: () => Promise<VaultIndexResponse | null>;
  exportPdf?: (html: string, defaultFileName: string) => Promise<boolean>;
}

declare global {
  interface Window {
    electronAPI?: ElectronBridge;
  }
}

const requireElectron = (): ElectronBridge => {
  if (typeof window === 'undefined' || !window.electronAPI) {
    throw new Error(
      'Notis yalnızca Electron çalışma ortamında çalışır. window.electronAPI bulunamadı.'
    );
  }
  return window.electronAPI as ElectronBridge;
};

export const isElectronRuntime = (): boolean => {
  return typeof window !== 'undefined' && Boolean(window.electronAPI?.isElectron);
};

export const fetchVaultIndex = async (): Promise<VaultIndexResponse> => {
  return requireElectron().getVaultIndex();
};

export const saveVaultFile = async (
  relPath: string,
  content: string
): Promise<VaultItem> => {
  return requireElectron().saveFile(relPath, content);
};

export const createVaultFolder = async (relPath: string): Promise<void> => {
  await requireElectron().createFolder(relPath);
};

export const renameVaultFile = async (
  oldPath: string,
  newPath: string
): Promise<{ path: string; name: string }> => {
  return requireElectron().renameFile(oldPath, newPath);
};

export const deleteVaultFile = async (relPath: string): Promise<void> => {
  await requireElectron().deleteFile(relPath);
};

export const chooseElectronVaultFolder = async (): Promise<VaultIndexResponse | null> => {
  if (!window.electronAPI?.chooseVaultFolder) {
    return null;
  }
  return window.electronAPI.chooseVaultFolder();
};

export const downloadFileLocally = (filename: string, content: string): void => {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};
