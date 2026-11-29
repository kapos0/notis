import type { VaultNode } from '../types/notis';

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

export function collectAllTags(nodes: VaultNode[]): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>();
  for (const file of flattenFiles(nodes)) {
    for (const tag of file.tags ?? []) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, 'tr'));
}

export function filterVaultTree(nodes: VaultNode[], query: string, activeTag: string | null): VaultNode[] {
  const q = query.trim().toLocaleLowerCase('tr');
  if (!q && !activeTag) return nodes;

  const filtered: VaultNode[] = [];
  for (const node of nodes) {
    if (node.type === 'folder') {
      const folderMatches = q ? node.name.toLocaleLowerCase('tr').includes(q) : false;
      const children = filterVaultTree(node.children ?? [], folderMatches && !activeTag ? '' : query, activeTag);
      if (children.length > 0 || (folderMatches && !activeTag)) {
        filtered.push({ ...node, children });
      }
    } else {
      const matchesTag = !activeTag || (node.tags ?? []).includes(activeTag);
      const matchesQuery =
        !q ||
        node.title.toLocaleLowerCase('tr').includes(q) ||
        node.path.toLocaleLowerCase('tr').includes(q) ||
        (node.excerpt ?? '').toLocaleLowerCase('tr').includes(q) ||
        (node.tags ?? []).some((t) => t.includes(q.replace(/^#/, '')));
      if (matchesTag && matchesQuery) {
        filtered.push(node);
      }
    }
  }
  return filtered;
}

export function findNoteByWikiTarget(nodes: VaultNode[], target: string): VaultNode | null {
  const normalized = target.trim().replace(/\.md$/i, '').toLocaleLowerCase('tr');
  const files = flattenFiles(nodes);
  return (
    files.find((f) => f.title.toLocaleLowerCase('tr') === normalized) ??
    files.find((f) => f.path.replace(/\.md$/i, '').toLocaleLowerCase('tr') === normalized) ??
    null
  );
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
