export type ViewMode = 'write' | 'split' | 'read';

export type EditorFont = 'mono' | 'serif' | 'sans';

export type ThemeMode = 'light' | 'dark';

export interface VaultNode {
  type: 'file' | 'folder';
  /** Relative path from vault root using forward slashes, e.g. "Projeler/yol-haritasi.md" */
  path: string;
  /** File or folder name, e.g. "yol-haritasi.md" */
  name: string;
  /** Display title without .md extension for files */
  title: string;
  /** Last modified timestamp in ms */
  updatedAt: number;
  /** File size in bytes (0 for folders) */
  size: number;
  /** Only for files: pinned state */
  pinned?: boolean;
  /** Only for files: extracted tags for instant sidebar filtering */
  tags?: string[];
  /** Only for files: first non-heading excerpt line */
  excerpt?: string;
  /** Only for folders */
  children?: VaultNode[];
}

export interface NoteDocument {
  path: string;
  name: string;
  title: string;
  content: string;
  updatedAt: number;
  size: number;
  pinned: boolean;
}

export interface WorkspaceLayout {
  leftSidebarOpen: boolean;
  rightSidebarOpen: boolean;
  formattingToolbarOpen: boolean;
  lineNumbersVisible: boolean;
  focusMode: boolean;
  viewMode: ViewMode;
  editorFont: EditorFont;
  theme: ThemeMode;
  activeNotePath: string | null;
}

export interface VaultInfo {
  vaultPath: string;
  vaultName: string;
  runtime: 'electron' | 'dev-local';
  platform: string;
}

export interface VaultMeta {
  pinnedPaths: string[];
  layout: Partial<WorkspaceLayout>;
}

export interface SearchHit {
  path: string;
  title: string;
  folder: string;
  snippet: string;
  matches: number;
}

export interface VaultAsset {
  fileName: string;
  relativePath: string;
  size: number;
  updatedAt: number;
}

export interface NotisElectronAPI {
  getVaultInfo(): Promise<VaultInfo>;
  selectVaultFolder(): Promise<VaultInfo | null>;
  listTree(): Promise<{ tree: VaultNode[]; meta: VaultMeta }>;
  readNote(relativePath: string): Promise<NoteDocument>;
  writeNote(relativePath: string, content: string): Promise<{ updatedAt: number; size: number }>;
  createNote(folderPath: string, title: string, initialContent?: string): Promise<NoteDocument>;
  createFolder(parentPath: string, folderName: string): Promise<{ path: string; name: string }>;
  renameEntry(oldPath: string, newName: string): Promise<{ path: string; name: string; title: string }>;
  deleteEntry(relativePath: string): Promise<{ deleted: boolean }>;
  togglePin(relativePath: string): Promise<{ pinned: boolean; pinnedPaths: string[] }>;
  saveLayout(layout: Partial<WorkspaceLayout>): Promise<{ saved: boolean }>;
  searchVault(query: string): Promise<SearchHit[]>;
  saveImageAsset(fileName: string, dataBase64: string): Promise<VaultAsset>;
  pickAndSaveImage?(): Promise<VaultAsset | null>;
  listAssets(): Promise<VaultAsset[]>;
  revealInFolder(relativePath?: string): Promise<{ ok: boolean }>;
  onMenuAction?(callback: (action: string) => void): () => void;
}

declare global {
  interface Window {
    notisAPI?: NotisElectronAPI;
  }
}
