import type {
  NotisElectronAPI,
  NoteDocument,
  SearchHit,
  VaultAsset,
  VaultInfo,
  VaultMeta,
  VaultNode,
  WorkspaceLayout,
} from '../types/notis';

declare const __ELECTRON_ONLY__: boolean | undefined;

const IS_ELECTRON_ONLY_BUILD = typeof __ELECTRON_ONLY__ !== 'undefined' && __ELECTRON_ONLY__ === true;

async function jsonRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  const payload = (await response.json()) as T & { error?: string };
  if (!response.ok) {
    throw new Error(payload?.error || 'Yerel kasa işlemi sırasında hata oluştu.');
  }
  return payload;
}

function createDevLocalAdapter(): NotisElectronAPI {
  return {
    getVaultInfo: () => jsonRequest<VaultInfo>('/api/vault/info'),
    selectVaultFolder: async () => null,
    listTree: () => jsonRequest<{ tree: VaultNode[]; meta: VaultMeta }>('/api/vault/tree'),
    readNote: (relativePath: string) =>
      jsonRequest<NoteDocument>(`/api/vault/note?path=${encodeURIComponent(relativePath)}`),
    writeNote: (relativePath: string, content: string) =>
      jsonRequest<{ updatedAt: number; size: number }>('/api/vault/note', {
        method: 'PUT',
        body: JSON.stringify({ path: relativePath, content }),
      }),
    createNote: (folderPath: string, title: string, initialContent?: string) =>
      jsonRequest<NoteDocument>('/api/vault/note', {
        method: 'POST',
        body: JSON.stringify({ folderPath, title, initialContent }),
      }),
    createFolder: (parentPath: string, folderName: string) =>
      jsonRequest<{ path: string; name: string }>('/api/vault/folder', {
        method: 'POST',
        body: JSON.stringify({ parentPath, folderName }),
      }),
    renameEntry: (oldPath: string, newName: string) =>
      jsonRequest<{ path: string; name: string; title: string }>('/api/vault/rename', {
        method: 'POST',
        body: JSON.stringify({ oldPath, newName }),
      }),
    deleteEntry: (relativePath: string) =>
      jsonRequest<{ deleted: boolean }>(`/api/vault/entry?path=${encodeURIComponent(relativePath)}`, {
        method: 'DELETE',
      }),
    togglePin: (relativePath: string) =>
      jsonRequest<{ pinned: boolean; pinnedPaths: string[] }>('/api/vault/pin', {
        method: 'POST',
        body: JSON.stringify({ path: relativePath }),
      }),
    saveLayout: (layout: Partial<WorkspaceLayout>) =>
      jsonRequest<{ saved: boolean }>('/api/vault/layout', {
        method: 'POST',
        body: JSON.stringify(layout),
      }),
    searchVault: (query: string) =>
      jsonRequest<SearchHit[]>(`/api/vault/search?q=${encodeURIComponent(query)}`),
    saveImageAsset: (fileName: string, dataBase64: string) =>
      jsonRequest<VaultAsset>('/api/vault/assets', {
        method: 'POST',
        body: JSON.stringify({ fileName, dataBase64 }),
      }),
    listAssets: () => jsonRequest<VaultAsset[]>('/api/vault/assets'),
    revealInFolder: async () => ({ ok: false }),
  };
}

export function isRunningInElectron(): boolean {
  return typeof window !== 'undefined' && typeof window.notisAPI !== 'undefined';
}

export function isElectronOnlyBuild(): boolean {
  return IS_ELECTRON_ONLY_BUILD;
}

export function resolveVaultAssetUrl(href: string): string {
  const cleaned = href.replace(/^\.?\//, '');
  if (!cleaned.startsWith('assets/')) {
    return href;
  }
  const fileName = cleaned.slice('assets/'.length);
  if (IS_ELECTRON_ONLY_BUILD || isRunningInElectron()) {
    return `notis-asset://assets/${encodeURIComponent(fileName)}`;
  }
  return `/api/vault/assets/${encodeURIComponent(fileName)}`;
}

export function getVaultClient(): NotisElectronAPI {
  if (typeof window !== 'undefined' && window.notisAPI) {
    return window.notisAPI;
  }

  // In Electron production builds (__ELECTRON_ONLY__ === true), the dev adapter is
  // completely eliminated by Vite/Rollup dead-code elimination.
  if (IS_ELECTRON_ONLY_BUILD) {
    throw new Error('Notis yalnızca Electron masaüstü uygulaması içinde çalışacak şekilde derlenmiştir.');
  }

  return createDevLocalAdapter();
}
