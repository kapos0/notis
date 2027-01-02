import type { VaultAsset, VaultFileKind, VaultNode } from '../types/notis';

export function flattenFiles(nodes: VaultNode[]): VaultNode[] {
  const out: VaultNode[] = [];
  for (const node of nodes) {
    if (node.type === 'file') {
      out.push(node);
    } else if (node.children) {
      out.push(...flattenFiles(node.children));
    }
  }
  return out;
}

export function filterVaultTree(nodes: VaultNode[], query: string): VaultNode[] {
  const q = query.trim().toLocaleLowerCase('tr');
  if (!q) return nodes;

  const filtered: VaultNode[] = [];
  for (const node of nodes) {
    if (node.type === 'folder') {
      const folderMatches = node.name.toLocaleLowerCase('tr').includes(q);
      const children = filterVaultTree(node.children ?? [], folderMatches ? '' : query);
      if (children.length > 0 || folderMatches) {
        filtered.push({ ...node, children });
      }
    } else {
      const matchesQuery =
        node.title.toLocaleLowerCase('tr').includes(q) ||
        node.path.toLocaleLowerCase('tr').includes(q) ||
        (node.excerpt ?? '').toLocaleLowerCase('tr').includes(q);
      if (matchesQuery) {
        filtered.push(node);
      }
    }
  }
  return filtered;
}

export type NoteExtension = '.md' | '.txt';

const IMAGE_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.jfif',
  '.webp',
  '.gif',
  '.svg',
  '.avif',
  '.bmp',
  '.ico',
]);

export function getFileExtension(fileNameOrPath: string): string {
  const base = fileNameOrPath.split('/').pop() ?? fileNameOrPath;
  const idx = base.lastIndexOf('.');
  return idx > 0 ? base.slice(idx).toLowerCase() : '';
}

export function getVaultFileKind(fileNameOrPath: string): VaultFileKind {
  const ext = getFileExtension(fileNameOrPath);
  if (ext === '.txt') return 'text';
  if (ext === '.pdf') return 'pdf';
  if (IMAGE_EXTENSIONS.has(ext)) return 'image';
  return 'markdown';
}

export function isImageFile(fileNameOrPath: string): boolean {
  return IMAGE_EXTENSIONS.has(getFileExtension(fileNameOrPath));
}

export function isPdfFile(fileNameOrPath: string): boolean {
  return getFileExtension(fileNameOrPath) === '.pdf';
}

export function getNoteExtension(fileNameOrPath: string): NoteExtension {
  return fileNameOrPath.toLowerCase().endsWith('.txt') ? '.txt' : '.md';
}

export function isPlainTextNote(fileNameOrPath: string): boolean {
  return fileNameOrPath.toLowerCase().endsWith('.txt');
}

export interface VaultStats {
  markdownCount: number;
  textCount: number;
  pdfCount: number;
  vaultImageCount: number;
  assetImageCount: number;
  imageCount: number;
  noteCount: number;
  folderCount: number;
  totalFiles: number;
}

export function summarizeVaultStats(nodes: VaultNode[], assets: VaultAsset[] = []): VaultStats {
  let markdownCount = 0;
  let textCount = 0;
  let pdfCount = 0;
  let vaultImageCount = 0;
  let folderCount = 0;

  const walk = (items: VaultNode[]) => {
    for (const node of items) {
      if (node.type === 'folder') {
        folderCount += 1;
        if (node.children) walk(node.children);
        continue;
      }
      const kind = node.fileKind ?? getVaultFileKind(node.name);
      if (kind === 'markdown') markdownCount += 1;
      else if (kind === 'text') textCount += 1;
      else if (kind === 'pdf') pdfCount += 1;
      else if (kind === 'image') vaultImageCount += 1;
    }
  };

  walk(nodes);

  const assetImageCount = assets.length;
  const imageCount = vaultImageCount + assetImageCount;
  const noteCount = markdownCount + textCount;
  const totalFiles = noteCount + pdfCount + imageCount;

  return {
    markdownCount,
    textCount,
    pdfCount,
    vaultImageCount,
    assetImageCount,
    imageCount,
    noteCount,
    folderCount,
    totalFiles,
  };
}

export function findNoteByWikiTarget(nodes: VaultNode[], target: string): VaultNode | null {
  const normalized = target.trim().replace(/\.(md|txt)$/i, '').toLocaleLowerCase('tr');
  const files = flattenFiles(nodes);
  return (
    files.find((f) => f.title.toLocaleLowerCase('tr') === normalized) ??
    files.find((f) => f.path.replace(/\.(md|txt)$/i, '').toLocaleLowerCase('tr') === normalized) ??
    null
  );
}

export function updateFileNodeInTree(
  nodes: VaultNode[],
  targetPath: string,
  patch: Partial<Pick<VaultNode, 'updatedAt' | 'size' | 'excerpt' | 'pinned'>>,
): VaultNode[] {
  return nodes.map((node) => {
    if (node.type === 'file' && node.path === targetPath) {
      return { ...node, ...patch };
    }
    if (node.type === 'folder' && node.children) {
      return { ...node, children: updateFileNodeInTree(node.children, targetPath, patch) };
    }
    return node;
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatRelativeDateTr(timestampMs: number): string {
  if (!timestampMs) return '—';
  const date = new Date(timestampMs);
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
