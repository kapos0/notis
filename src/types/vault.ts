export type VaultFileType = 'markdown' | 'mindmap';

export interface VaultItem {
  /** Relative path within the local vault directory, e.g. "Projeler/fikirler.md" */
  path: string;
  /** Display name without extension */
  name: string;
  /** Parent folder path, or "" for root */
  folder: string;
  type: VaultFileType;
  updatedAt: string;
  size: number;
}

export interface VaultFileContent {
  path: string;
  name: string;
  type: VaultFileType;
  content: string;
  updatedAt: string;
}

export type MindMapNodeColor =
  | 'neutral'
  | 'indigo'
  | 'emerald'
  | 'amber'
  | 'sky'
  | 'rose';

export interface MindMapNode {
  id: string;
  label: string;
  x: number;
  y: number;
  color: MindMapNodeColor;
  /** Optional linked Markdown note path inside the vault */
  notePath?: string;
  /** Optional short summary or annotation */
  notes?: string;
}

export interface MindMapEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
}

export interface MindMapData {
  version: 1;
  nodes: MindMapNode[];
  edges: MindMapEdge[];
  viewport?: {
    x: number;
    y: number;
    zoom: number;
  };
}

export type EditorViewMode = 'edit' | 'split' | 'preview';

export interface BacklinkMatch {
  sourcePath: string;
  sourceName: string;
  sourceType: VaultFileType;
  snippet: string;
}
