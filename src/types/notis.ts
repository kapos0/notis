export type ViewMode = 'write' | 'split' | 'read';

export type EditorFont = 'mono' | 'serif' | 'sans';

export type ReaderWidth = 'narrow' | 'wide' | 'full';

export type ThemeMode = 'light' | 'dark';

export type VaultFileKind = 'markdown' | 'text' | 'image' | 'pdf';

export interface VaultNode {
  type: 'file' | 'folder';
  /** Relative path from vault root using forward slashes, e.g. "Projeler/yol-haritasi.md" or "not.txt" */
  path: string;
  /** File or folder name, e.g. "yol-haritasi.md" or "not.txt" */
  name: string;
  /** Display title without extension for files */
  title: string;
  /** File category for files (markdown, text, image, pdf) */
  fileKind?: VaultFileKind;
  /** Last modified timestamp in ms */
  updatedAt: number;
  /** File size in bytes (0 for folders) */
  size: number;
  /** Only for files: pinned state */
  pinned?: boolean;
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

export interface VaultFileMeta {
  path: string;
  name: string;
  title: string;
  fileKind: VaultFileKind;
  updatedAt: number;
  size: number;
  pinned: boolean;
}

export interface BinaryFileDocument extends VaultFileMeta {
  data: Uint8Array;
}

export interface WorkspaceLayout {
  leftSidebarOpen: boolean;
  rightSidebarOpen: boolean;
  leftSidebarWidth: number;
  rightSidebarWidth: number;
  splitRatio: number;
  formattingToolbarOpen: boolean;
  lineNumbersVisible: boolean;
  scrollSync: boolean;
  editorFontSize: number;
  focusMode: boolean;
  viewMode: ViewMode;
  editorFont: EditorFont;
  readerWidth: ReaderWidth;
  theme: ThemeMode;
  activeNotePath: string | null;
}

export interface VaultInfo {
  vaultPath: string;
  vaultName: string;
  runtime: 'electron';
  platform: string;
  portable: boolean;
  portableRoot?: string;
  usingDefaultPortableVault?: boolean;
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

export interface ExportResult {
  exported: boolean;
  filePath?: string;
  canceled?: boolean;
}

export interface NotisElectronAPI {
  initialTheme?: ThemeMode;
  getVaultInfo(): Promise<VaultInfo>;
  selectVaultFolder(): Promise<VaultInfo | null>;
  resetToPortableVault(): Promise<VaultInfo | null>;
  listTree(): Promise<{ tree: VaultNode[]; meta: VaultMeta }>;
  readNote(relativePath: string): Promise<NoteDocument>;
  readFileInfo(relativePath: string): Promise<VaultFileMeta>;
  readBinaryFile(relativePath: string): Promise<BinaryFileDocument>;
  writeBinaryFile(relativePath: string, data: Uint8Array): Promise<{ updatedAt: number; size: number }>;
  saveBinaryFileAs(defaultName: string, data: Uint8Array): Promise<ExportResult>;
  writeNote(relativePath: string, content: string): Promise<{ updatedAt: number; size: number }>;
  writeNoteSync(relativePath: string, content: string): boolean;
  createNote(folderPath: string, title: string, initialContent?: string): Promise<NoteDocument>;
  duplicateNote(relativePath: string): Promise<NoteDocument>;
  createFolder(parentPath: string, folderName: string): Promise<{ path: string; name: string }>;
  renameEntry(oldPath: string, newName: string): Promise<{ path: string; name: string; title: string }>;
  moveEntry(oldPath: string, targetFolder: string): Promise<{ path: string; name: string; title: string }>;
  deleteEntry(relativePath: string): Promise<{ deleted: boolean; trashed?: boolean }>;
  togglePin(relativePath: string): Promise<{ pinned: boolean; pinnedPaths: string[] }>;
  saveLayout(layout: Partial<WorkspaceLayout>): Promise<{ saved: boolean }>;
  saveLayoutSync(layout: Partial<WorkspaceLayout>): boolean;
  searchVault(query: string): Promise<SearchHit[]>;
  findBacklinks(notePath: string, noteTitle: string): Promise<VaultNode[]>;
  saveImageAsset(fileName: string, dataBase64: string): Promise<VaultAsset>;
  pickAndSaveImage?(): Promise<VaultAsset | null>;
  listAssets(): Promise<VaultAsset[]>;
  revealInFolder(relativePath?: string): Promise<{ ok: boolean }>;
  exportNoteHtml(title: string, htmlBody: string, theme: ThemeMode): Promise<ExportResult>;
  exportNotePdf(title: string, htmlBody: string, theme: ThemeMode): Promise<ExportResult>;
}

declare global {
  interface Window {
    notisAPI?: NotisElectronAPI;
  }
}
