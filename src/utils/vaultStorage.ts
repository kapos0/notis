import type { VaultFileType, VaultItem } from '../types/vault';
import { STARTER_VAULT_SEED } from '../data/starterVault';

export interface VaultIndexResponse {
  vaultPath: string;
  files: VaultItem[];
  folders: string[];
  contentsByPath: Record<string, string>;
}

export interface AppRuntimeInfo {
  version: string;
  platform: string;
  isPackaged: boolean;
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
  openVaultInExplorer?: () => Promise<boolean>;
  getAppInfo?: () => Promise<AppRuntimeInfo>;
  exportPdf?: (html: string, defaultFileName: string) => Promise<boolean>;
}

declare global {
  interface Window {
    electronAPI?: ElectronBridge;
  }
}

interface StoredBrowserVault {
  version: 1;
  folders: string[];
  contentsByPath: Record<string, string>;
  updatedAtByPath: Record<string, string>;
}

const BROWSER_VAULT_STORAGE_KEY = 'notis-local-vault-v1';

const normalizeRelPath = (rawPath: string): string => {
  const cleaned = rawPath.replace(/\\/g, '/').replace(/^\/+/, '').trim();
  if (
    !cleaned ||
    cleaned.includes('\0') ||
    cleaned.split('/').some((seg) => seg === '..' || seg === '.')
  ) {
    throw new Error('Geçersiz dosya yolu');
  }
  return cleaned;
};

const isAllowedVaultFile = (relPath: string): boolean =>
  relPath.endsWith('.md') || relPath.endsWith('.mindmap.json');

const getFileType = (relPath: string): VaultFileType =>
  relPath.endsWith('.mindmap.json') ? 'mindmap' : 'markdown';

const getDisplayName = (relPath: string): string => {
  const base = relPath.split('/').pop() || relPath;
  if (base.endsWith('.mindmap.json')) return base.slice(0, -'.mindmap.json'.length);
  if (base.endsWith('.md')) return base.slice(0, -'.md'.length);
  return base;
};

const getParentFolder = (relPath: string): string => {
  const idx = relPath.lastIndexOf('/');
  return idx === -1 ? '' : relPath.slice(0, idx);
};

const utf8ByteLength = (str: string): number => {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).length;
  }
  return str.length;
};

const buildSeedBrowserVault = (): StoredBrowserVault => {
  const nowIso = new Date().toISOString();
  const updatedAtByPath: Record<string, string> = {};
  Object.keys(STARTER_VAULT_SEED.contentsByPath).forEach((p) => {
    updatedAtByPath[p] = nowIso;
  });
  return {
    version: 1,
    folders: [...STARTER_VAULT_SEED.folders],
    contentsByPath: { ...STARTER_VAULT_SEED.contentsByPath },
    updatedAtByPath,
  };
};

const readBrowserVault = (): StoredBrowserVault => {
  if (typeof window === 'undefined') return buildSeedBrowserVault();
  try {
    const raw = window.localStorage.getItem(BROWSER_VAULT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredBrowserVault>;
      if (
        parsed &&
        parsed.contentsByPath &&
        typeof parsed.contentsByPath === 'object'
      ) {
        return {
          version: 1,
          folders: Array.isArray(parsed.folders) ? parsed.folders : [],
          contentsByPath: parsed.contentsByPath,
          updatedAtByPath:
            parsed.updatedAtByPath && typeof parsed.updatedAtByPath === 'object'
              ? parsed.updatedAtByPath
              : {},
        };
      }
    }
  } catch {
    // Fall back to fresh seed below
  }
  const seeded = buildSeedBrowserVault();
  writeBrowserVault(seeded);
  return seeded;
};

const writeBrowserVault = (vault: StoredBrowserVault): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BROWSER_VAULT_STORAGE_KEY, JSON.stringify(vault));
  } catch {
    throw new Error('Tarayıcı yerel depolama alanı dolu veya erişilemiyor.');
  }
};

const collectParentFolders = (relPath: string, existing: string[]): string[] => {
  const set = new Set(existing);
  const parts = relPath.split('/').slice(0, -1);
  let acc = '';
  for (const part of parts) {
    acc = acc ? `${acc}/${part}` : part;
    set.add(acc);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'tr'));
};

const toVaultIndexResponse = (vault: StoredBrowserVault): VaultIndexResponse => {
  const nowIso = new Date().toISOString();
  const files: VaultItem[] = Object.entries(vault.contentsByPath)
    .filter(([relPath]) => isAllowedVaultFile(relPath))
    .map(([relPath, content]) => ({
      path: relPath,
      name: getDisplayName(relPath),
      folder: getParentFolder(relPath),
      type: getFileType(relPath),
      updatedAt: vault.updatedAtByPath[relPath] || nowIso,
      size: utf8ByteLength(content),
    }))
    .sort((a, b) => a.path.localeCompare(b.path, 'tr'));

  const folders = Array.from(new Set(vault.folders)).sort((a, b) =>
    a.localeCompare(b, 'tr')
  );

  return {
    vaultPath: 'Tarayıcı Yerel Kasası (Çevrimdışı)',
    files,
    folders,
    contentsByPath: { ...vault.contentsByPath },
  };
};

export const isElectronRuntime = (): boolean => {
  return typeof window !== 'undefined' && Boolean(window.electronAPI?.isElectron);
};

export const fetchVaultIndex = async (): Promise<VaultIndexResponse> => {
  if (isElectronRuntime()) {
    return window.electronAPI!.getVaultIndex();
  }
  return toVaultIndexResponse(readBrowserVault());
};

export const saveVaultFile = async (
  relPath: string,
  content: string
): Promise<VaultItem> => {
  const normalized = normalizeRelPath(relPath);
  if (!isAllowedVaultFile(normalized)) {
    throw new Error('Desteklenmeyen dosya uzantısı');
  }

  if (isElectronRuntime()) {
    return window.electronAPI!.saveFile(normalized, content);
  }

  const vault = readBrowserVault();
  const nowIso = new Date().toISOString();
  vault.contentsByPath[normalized] = content;
  vault.updatedAtByPath[normalized] = nowIso;
  vault.folders = collectParentFolders(normalized, vault.folders);
  writeBrowserVault(vault);

  return {
    path: normalized,
    name: getDisplayName(normalized),
    folder: getParentFolder(normalized),
    type: getFileType(normalized),
    updatedAt: nowIso,
    size: utf8ByteLength(content),
  };
};

export const createVaultFolder = async (relPath: string): Promise<void> => {
  const normalized = normalizeRelPath(relPath);
  if (isElectronRuntime()) {
    await window.electronAPI!.createFolder(normalized);
    return;
  }

  const vault = readBrowserVault();
  const parts = normalized.split('/');
  const set = new Set(vault.folders);
  let acc = '';
  for (const part of parts) {
    acc = acc ? `${acc}/${part}` : part;
    set.add(acc);
  }
  vault.folders = Array.from(set).sort((a, b) => a.localeCompare(b, 'tr'));
  writeBrowserVault(vault);
};

export const renameVaultFile = async (
  oldPath: string,
  newPath: string
): Promise<{ path: string; name: string }> => {
  const normOld = normalizeRelPath(oldPath);
  const normNew = normalizeRelPath(newPath);
  if (!isAllowedVaultFile(normOld) || !isAllowedVaultFile(normNew)) {
    throw new Error('Geçersiz dosya yolu');
  }

  if (isElectronRuntime()) {
    return window.electronAPI!.renameFile(normOld, normNew);
  }

  const vault = readBrowserVault();
  if (!(normOld in vault.contentsByPath)) {
    throw new Error('Taşınacak dosya bulunamadı');
  }
  if (
    normOld.toLocaleLowerCase('tr-TR') !== normNew.toLocaleLowerCase('tr-TR') &&
    Object.keys(vault.contentsByPath).some(
      (k) => k.toLocaleLowerCase('tr-TR') === normNew.toLocaleLowerCase('tr-TR')
    )
  ) {
    throw new Error('Bu isimde bir dosya zaten mevcut');
  }

  vault.contentsByPath[normNew] = vault.contentsByPath[normOld];
  delete vault.contentsByPath[normOld];
  vault.updatedAtByPath[normNew] = new Date().toISOString();
  delete vault.updatedAtByPath[normOld];
  vault.folders = collectParentFolders(normNew, vault.folders);
  writeBrowserVault(vault);

  return { path: normNew, name: getDisplayName(normNew) };
};

export const deleteVaultFile = async (relPath: string): Promise<void> => {
  const normalized = normalizeRelPath(relPath);
  if (isElectronRuntime()) {
    await window.electronAPI!.deleteFile(normalized);
    return;
  }

  const vault = readBrowserVault();
  delete vault.contentsByPath[normalized];
  delete vault.updatedAtByPath[normalized];
  writeBrowserVault(vault);
};

export const chooseElectronVaultFolder = async (): Promise<VaultIndexResponse | null> => {
  if (!window.electronAPI?.chooseVaultFolder) {
    return null;
  }
  return window.electronAPI.chooseVaultFolder();
};

export const openElectronVaultInExplorer = async (): Promise<boolean> => {
  if (!window.electronAPI?.openVaultInExplorer) {
    return false;
  }
  return window.electronAPI.openVaultInExplorer();
};

export const getAppRuntimeInfo = async (): Promise<AppRuntimeInfo> => {
  if (window.electronAPI?.getAppInfo) {
    return window.electronAPI.getAppInfo();
  }
  return {
    version: '1.0.0',
    platform: 'web',
    isPackaged: true,
  };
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
