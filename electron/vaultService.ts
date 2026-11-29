import fs from 'node:fs/promises';
import path from 'node:path';
import type { NoteDocument, SearchHit, VaultAsset, VaultMeta, VaultNode, WorkspaceLayout } from '../src/types/notis';

const META_FILE_NAME = '.notis-meta.json';
export const ASSETS_FOLDER_NAME = 'assets';
const ALLOWED_IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.avif']);
const IGNORED_NAMES = new Set([
  META_FILE_NAME,
  ASSETS_FOLDER_NAME,
  '.DS_Store',
  'Thumbs.db',
  '.git',
  'node_modules',
]);

const DEFAULT_META: VaultMeta = {
  pinnedPaths: ['Hoş Geldiniz.md'],
  layout: {},
};

const SEED_NOTES: Array<{ relativePath: string; content: string }> = [
  {
    relativePath: 'Hoş Geldiniz.md',
    content: `# Notis'e Hoş Geldiniz

Notis, tamamen **yerel** çalışan, hiçbir hesap veya bulut bağlantısı gerektirmeyen sade bir Markdown not defteridir. Yazdığınız her not, seçtiğiniz klasörde saf \`.md\` dosyası olarak saklanır.

## Temel İlkeler

- **Tam sahiplik**: Tüm verileriniz doğrudan cihazınızda, standart Markdown dosyalarında durur.
- **Modüler çalışma alanı**: Sol dosya gezgini, sağ içindekiler paneli ve biçimlendirme çubuğu tek tıkla açılıp kapatılabilir.
- **Yazma, Bölünmüş ve Okuyucu modları**: Yazarken ham Markdown hızından, okurken kitap rahatlığından yararlanın.

## Hızlı Başlangıç Görevleri

- [x] Yerel kasa klasörünü başlat
- [ ] Üst çubuktan **Okuyucu** ve **Bölünmüş** modları dene
- [ ] Sol veya sağ paneli kapatarak **Odak Modu**nu test et
- [ ] Yeni bir not oluşturup \`#etiket\` ekle

## İlgili Notlar

Kısayollar ve sözdizimi örnekleri için [[Kısayollar ve Markdown]] notuna göz atabilir, çalışma planı için [[Notis Yol Haritası]] dosyasına geçebilirsiniz.

#başlangıç #yerel #notis
`,
  },
  {
    relativePath: 'Kısayollar ve Markdown.md',
    content: `# Kısayollar ve Markdown Rehberi

Notis, klavye odaklı hızlı yazım için tasarlanmıştır.

## Klavye Kısayolları

| Kısayol | İşlev |
| --- | --- |
| \`Ctrl/Cmd + N\` | Yeni Markdown notu oluştur |
| \`Ctrl/Cmd + K\` | Hızlı arama ve komut paleti |
| \`Ctrl/Cmd + \\\\\` | Sol dosya panelini aç / kapat |
| \`Ctrl/Cmd + I\` | Sağ içindekiler panelini aç / kapat |
| \`Ctrl/Cmd + E\` | Yazma / Bölünmüş / Okuyucu geçişi |
| \`Ctrl/Cmd + Shift + F\` | Odak (Zen) modunu aç / kapat |

## Alıntı ve Kod Örneği

> İyi bir not aracı düşüncenin önüne geçmez; sadece saf metni güvenle saklar.

\`\`\`ts
// Tüm notlar yerel diskte UTF-8 Markdown olarak tutulur
export interface LocalNote {
  path: string;
  format: 'markdown';
  offline: true;
}
\`\`\`

## Bağlantılar

Ana sayfaya dönmek için [[Hoş Geldiniz]] notunu açabilirsiniz.

#rehber #kısayollar #markdown
`,
  },
  {
    relativePath: 'Projeler/Notis Yol Haritası.md',
    content: `# Notis Yol Haritası

Yerel masaüstü deneyimini hızlı ve sade tutmak için planlanan adımlar.

## Mimari Kararlar

1. **Sıfır telemetri ve sıfır bulut**: Uygulama internet bağlantısı olmadan eksiksiz çalışır.
2. **Düz dosya yapısı**: Her klasör gerçek bir işletim sistemi klasörüdür; her not gerçek bir \`.md\` dosyasıdır.
3. **Electron odaklı üretim paketi**: Üretim derlemesinde tarayıcı kodları dışlanır ve yalnızca Electron IPC köprüsü paketlenir.

## Sürüm Kontrol Listesi

- [x] Yerel kasa okuma ve otomatik kaydetme
- [x] Yazma, Bölünmüş ve Okuyucu modları
- [x] Açılıp kapatılabilir modüler paneller
- [ ] PDF ve düz HTML dışa aktarım şablonları

İlgili not: [[Hoş Geldiniz]]

#proje #mimari #electron
`,
  },
];

export function normalizeRelativePath(input: string): string {
  const unified = input.replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/+$/, '');
  return unified;
}

export function sanitizeEntryName(rawName: string): string {
  const cleaned = rawName
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\.+$/g, '')
    .trim();
  return cleaned;
}

export function ensureMarkdownExtension(name: string): string {
  const clean = sanitizeEntryName(name);
  if (!clean) return 'Adsız Not.md';
  return clean.toLowerCase().endsWith('.md') ? clean : `${clean}.md`;
}

export function stripMarkdownExtension(fileName: string): string {
  return fileName.replace(/\.md$/i, '');
}

export function resolveSafePath(vaultRoot: string, relativePath: string): string {
  const rootResolved = path.resolve(vaultRoot);
  const normalized = normalizeRelativePath(relativePath);
  const target = path.resolve(rootResolved, normalized);
  if (target !== rootResolved && !target.startsWith(rootResolved + path.sep)) {
    throw new Error('Geçersiz dosya yolu: kasa dizini dışına erişilemez.');
  }
  return target;
}

function extractInlineTags(content: string): string[] {
  const withoutCode = content.replace(/```[\s\S]*?```/g, '').replace(/`[^`]*`/g, '');
  const matches = withoutCode.match(/(?:^|\s)#([\p{L}\p{N}_-]+)/gu) ?? [];
  const tags = new Set<string>();
  for (const raw of matches) {
    const cleaned = raw.trim().slice(1).toLowerCase();
    if (cleaned) tags.add(cleaned);
  }
  return Array.from(tags);
}

function extractExcerpt(content: string): string {
  const lines = content.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('#') || trimmed.startsWith('```') || trimmed.startsWith('---')) continue;
    const plain = trimmed
      .replace(/^[-*+]\s+\[[ xX]\]\s+/, '')
      .replace(/^[-*+]\s+/, '')
      .replace(/^>\s*/, '')
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/\*(.*?)\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[\[([^\]]+)\]\]/g, '$1');
    if (plain.length > 0) {
      return plain.length > 96 ? `${plain.slice(0, 96).trimEnd()}…` : plain;
    }
  }
  return 'Boş not';
}

export class LocalVaultService {
  private vaultRoot: string;

  constructor(vaultRoot: string) {
    this.vaultRoot = path.resolve(vaultRoot);
  }

  getVaultPath(): string {
    return this.vaultRoot;
  }

  setVaultPath(newRoot: string): void {
    this.vaultRoot = path.resolve(newRoot);
  }

  async ensureInitialized(): Promise<void> {
    await fs.mkdir(this.vaultRoot, { recursive: true });
    const entries = await fs.readdir(this.vaultRoot);
    const meaningful = entries.filter((entry) => !IGNORED_NAMES.has(entry) && !entry.startsWith('.'));

    if (meaningful.length === 0) {
      for (const seed of SEED_NOTES) {
        const fullPath = resolveSafePath(this.vaultRoot, seed.relativePath);
        await fs.mkdir(path.dirname(fullPath), { recursive: true });
        await fs.writeFile(fullPath, seed.content, 'utf-8');
      }
      await this.writeMeta(DEFAULT_META);
    }
  }

  async readMeta(): Promise<VaultMeta> {
    const metaPath = path.join(this.vaultRoot, META_FILE_NAME);
    try {
      const raw = await fs.readFile(metaPath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<VaultMeta>;
      return {
        pinnedPaths: Array.isArray(parsed.pinnedPaths) ? parsed.pinnedPaths : [],
        layout: parsed.layout && typeof parsed.layout === 'object' ? parsed.layout : {},
      };
    } catch {
      return { pinnedPaths: [], layout: {} };
    }
  }

  async writeMeta(meta: VaultMeta): Promise<void> {
    const metaPath = path.join(this.vaultRoot, META_FILE_NAME);
    await fs.writeFile(metaPath, JSON.stringify(meta, null, 2), 'utf-8');
  }

  async listTree(): Promise<{ tree: VaultNode[]; meta: VaultMeta }> {
    await this.ensureInitialized();
    const meta = await this.readMeta();
    const pinnedSet = new Set(meta.pinnedPaths);
    const tree = await this.walkDirectory('', pinnedSet);
    return { tree, meta };
  }

  private async walkDirectory(relDir: string, pinnedSet: Set<string>): Promise<VaultNode[]> {
    const absDir = resolveSafePath(this.vaultRoot, relDir);
    const dirents = await fs.readdir(absDir, { withFileTypes: true });
    const nodes: VaultNode[] = [];

    for (const dirent of dirents) {
      if (IGNORED_NAMES.has(dirent.name) || dirent.name.startsWith('.')) continue;

      const relPath = relDir ? `${relDir}/${dirent.name}` : dirent.name;
      const absPath = path.join(absDir, dirent.name);

      if (dirent.isDirectory()) {
        const stat = await fs.stat(absPath);
        const children = await this.walkDirectory(relPath, pinnedSet);
        nodes.push({
          type: 'folder',
          path: relPath,
          name: dirent.name,
          title: dirent.name,
          updatedAt: stat.mtimeMs,
          size: 0,
          children,
        });
      } else if (dirent.isFile() && dirent.name.toLowerCase().endsWith('.md')) {
        const [stat, content] = await Promise.all([fs.stat(absPath), fs.readFile(absPath, 'utf-8')]);
        nodes.push({
          type: 'file',
          path: relPath,
          name: dirent.name,
          title: stripMarkdownExtension(dirent.name),
          updatedAt: stat.mtimeMs,
          size: stat.size,
          pinned: pinnedSet.has(relPath),
          tags: extractInlineTags(content),
          excerpt: extractExcerpt(content),
        });
      }
    }

    nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
      return a.name.localeCompare(b.name, 'tr', { numeric: true, sensitivity: 'base' });
    });

    return nodes;
  }

  async readNote(relativePath: string): Promise<NoteDocument> {
    const normalized = normalizeRelativePath(relativePath);
    const fullPath = resolveSafePath(this.vaultRoot, normalized);
    const [stat, content, meta] = await Promise.all([
      fs.stat(fullPath),
      fs.readFile(fullPath, 'utf-8'),
      this.readMeta(),
    ]);
    const name = path.basename(fullPath);
    return {
      path: normalized,
      name,
      title: stripMarkdownExtension(name),
      content,
      updatedAt: stat.mtimeMs,
      size: stat.size,
      pinned: meta.pinnedPaths.includes(normalized),
    };
  }

  async writeNote(relativePath: string, content: string): Promise<{ updatedAt: number; size: number }> {
    const normalized = normalizeRelativePath(relativePath);
    if (!normalized.toLowerCase().endsWith('.md')) {
      throw new Error('Yalnızca .md uzantılı dosyalar yazılabilir.');
    }
    const fullPath = resolveSafePath(this.vaultRoot, normalized);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, content, 'utf-8');
    const stat = await fs.stat(fullPath);
    return { updatedAt: stat.mtimeMs, size: stat.size };
  }

  async createNote(folderPath: string, rawTitle: string, initialContent?: string): Promise<NoteDocument> {
    await this.ensureInitialized();
    const cleanFolder = normalizeRelativePath(folderPath);
    const baseFileName = ensureMarkdownExtension(rawTitle);
    const baseTitle = stripMarkdownExtension(baseFileName);

    let candidateName = baseFileName;
    let counter = 2;
    while (true) {
      const candidateRel = cleanFolder ? `${cleanFolder}/${candidateName}` : candidateName;
      const candidateFull = resolveSafePath(this.vaultRoot, candidateRel);
      try {
        await fs.access(candidateFull);
        candidateName = `${baseTitle} ${counter}.md`;
        counter += 1;
      } catch {
        const finalTitle = stripMarkdownExtension(candidateName);
        const body = initialContent ?? `# ${finalTitle}\n\n`;
        await fs.mkdir(path.dirname(candidateFull), { recursive: true });
        await fs.writeFile(candidateFull, body, 'utf-8');
        return this.readNote(candidateRel);
      }
    }
  }

  async createFolder(parentPath: string, rawFolderName: string): Promise<{ path: string; name: string }> {
    await this.ensureInitialized();
    const cleanName = sanitizeEntryName(rawFolderName);
    if (!cleanName) {
      throw new Error('Klasör adı boş olamaz.');
    }
    const cleanParent = normalizeRelativePath(parentPath);
    const relPath = cleanParent ? `${cleanParent}/${cleanName}` : cleanName;
    const fullPath = resolveSafePath(this.vaultRoot, relPath);
    await fs.mkdir(fullPath, { recursive: true });
    return { path: relPath, name: cleanName };
  }

  async renameEntry(oldRelativePath: string, rawNewName: string): Promise<{ path: string; name: string; title: string }> {
    const oldNorm = normalizeRelativePath(oldRelativePath);
    const oldFull = resolveSafePath(this.vaultRoot, oldNorm);
    const stat = await fs.stat(oldFull);

    const newFileName = stat.isDirectory()
      ? sanitizeEntryName(rawNewName)
      : ensureMarkdownExtension(rawNewName);

    if (!newFileName) {
      throw new Error('Geçerli bir ad girilmelidir.');
    }

    const parentRel = path.posix.dirname(oldNorm);
    const newRel = parentRel === '.' ? newFileName : `${parentRel}/${newFileName}`;
    const newFull = resolveSafePath(this.vaultRoot, newRel);

    if (oldFull !== newFull) {
      try {
        await fs.access(newFull);
        throw new Error('Aynı isimde bir dosya veya klasör zaten var.');
      } catch (err) {
        if (err instanceof Error && err.message.includes('zaten var')) {
          throw err;
        }
      }
      await fs.rename(oldFull, newFull);
    }

    // Update pinned paths if affected
    const meta = await this.readMeta();
    let changed = false;
    const updatedPinned = meta.pinnedPaths.map((p) => {
      if (p === oldNorm) {
        changed = true;
        return newRel;
      }
      if (stat.isDirectory() && p.startsWith(`${oldNorm}/`)) {
        changed = true;
        return `${newRel}${p.slice(oldNorm.length)}`;
      }
      return p;
    });

    if (changed) {
      meta.pinnedPaths = updatedPinned;
      await this.writeMeta(meta);
    }

    return {
      path: newRel,
      name: newFileName,
      title: stat.isDirectory() ? newFileName : stripMarkdownExtension(newFileName),
    };
  }

  async deleteEntry(relativePath: string): Promise<{ deleted: boolean }> {
    const normalized = normalizeRelativePath(relativePath);
    if (!normalized) {
      throw new Error('Kök kasa klasörü silinemez.');
    }
    const fullPath = resolveSafePath(this.vaultRoot, normalized);
    await fs.rm(fullPath, { recursive: true, force: true });

    const meta = await this.readMeta();
    const filtered = meta.pinnedPaths.filter(
      (p) => p !== normalized && !p.startsWith(`${normalized}/`),
    );
    if (filtered.length !== meta.pinnedPaths.length) {
      meta.pinnedPaths = filtered;
      await this.writeMeta(meta);
    }
    return { deleted: true };
  }

  async togglePin(relativePath: string): Promise<{ pinned: boolean; pinnedPaths: string[] }> {
    const normalized = normalizeRelativePath(relativePath);
    const meta = await this.readMeta();
    const exists = meta.pinnedPaths.includes(normalized);
    if (exists) {
      meta.pinnedPaths = meta.pinnedPaths.filter((p) => p !== normalized);
    } else {
      meta.pinnedPaths = [normalized, ...meta.pinnedPaths];
    }
    await this.writeMeta(meta);
    return { pinned: !exists, pinnedPaths: meta.pinnedPaths };
  }

  async saveLayout(layoutPatch: Partial<WorkspaceLayout>): Promise<{ saved: boolean }> {
    const meta = await this.readMeta();
    meta.layout = { ...meta.layout, ...layoutPatch };
    await this.writeMeta(meta);
    return { saved: true };
  }

  async searchVault(query: string): Promise<SearchHit[]> {
    const trimmed = query.trim().toLocaleLowerCase('tr');
    if (!trimmed) return [];

    const { tree } = await this.listTree();
    const files: VaultNode[] = [];
    const collect = (nodes: VaultNode[]) => {
      for (const node of nodes) {
        if (node.type === 'file') files.push(node);
        else if (node.children) collect(node.children);
      }
    };
    collect(tree);

    const hits: SearchHit[] = [];
    for (const file of files) {
      const fullPath = resolveSafePath(this.vaultRoot, file.path);
      const content = await fs.readFile(fullPath, 'utf-8');
      const titleLower = file.title.toLocaleLowerCase('tr');
      const contentLower = content.toLocaleLowerCase('tr');

      let matches = 0;
      if (titleLower.includes(trimmed)) matches += 3;

      let idx = contentLower.indexOf(trimmed);
      const firstIdx = idx;
      while (idx !== -1) {
        matches += 1;
        idx = contentLower.indexOf(trimmed, idx + trimmed.length);
      }

      if (matches > 0) {
        let snippet = file.excerpt ?? '';
        if (firstIdx !== -1) {
          const start = Math.max(0, firstIdx - 40);
          const end = Math.min(content.length, firstIdx + trimmed.length + 70);
          const rawSlice = content.slice(start, end).replace(/\s+/g, ' ').trim();
          snippet = `${start > 0 ? '…' : ''}${rawSlice}${end < content.length ? '…' : ''}`;
        }
        const dir = path.posix.dirname(file.path);
        hits.push({
          path: file.path,
          title: file.title,
          folder: dir === '.' ? '' : dir,
          snippet,
          matches,
        });
      }
    }

    hits.sort((a, b) => b.matches - a.matches || a.title.localeCompare(b.title, 'tr'));
    return hits;
  }

  /**
   * Saves an image into the single centralized `<vaultRoot>/assets/` directory
   * shared by all notes regardless of which folder the note lives in.
   */
  async saveImageAsset(rawFileName: string, dataBase64: string): Promise<VaultAsset> {
    await this.ensureInitialized();
    const assetsDir = resolveSafePath(this.vaultRoot, ASSETS_FOLDER_NAME);
    await fs.mkdir(assetsDir, { recursive: true });

    const parsedExt = path.extname(rawFileName || '').toLowerCase();
    const ext = ALLOWED_IMAGE_EXTENSIONS.has(parsedExt) ? parsedExt : '.png';
    const rawBase = path.basename(rawFileName || 'gorsel', parsedExt);
    const safeBase =
      sanitizeEntryName(rawBase)
        .replace(/\s+/g, '-')
        .replace(/[^a-zA-Z0-9çğıİöşüÇĞÖŞÜ_-]/g, '')
        .slice(0, 64) || 'gorsel';

    const cleanBase64 = dataBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (buffer.length === 0) {
      throw new Error('Geçersiz veya boş resim verisi.');
    }

    let candidateName = `${safeBase}${ext}`;
    let counter = 2;
    while (true) {
      const candidatePath = resolveSafePath(this.vaultRoot, `${ASSETS_FOLDER_NAME}/${candidateName}`);
      try {
        await fs.access(candidatePath);
        candidateName = `${safeBase}-${counter}${ext}`;
        counter += 1;
      } catch {
        await fs.writeFile(candidatePath, buffer);
        const stat = await fs.stat(candidatePath);
        return {
          fileName: candidateName,
          relativePath: `${ASSETS_FOLDER_NAME}/${candidateName}`,
          size: stat.size,
          updatedAt: stat.mtimeMs,
        };
      }
    }
  }

  async copyImageFileToAssets(sourceFilePath: string): Promise<VaultAsset> {
    const buffer = await fs.readFile(sourceFilePath);
    return this.saveImageAsset(path.basename(sourceFilePath), buffer.toString('base64'));
  }

  async listAssets(): Promise<VaultAsset[]> {
    await this.ensureInitialized();
    const assetsDir = resolveSafePath(this.vaultRoot, ASSETS_FOLDER_NAME);
    try {
      const dirents = await fs.readdir(assetsDir, { withFileTypes: true });
      const results: VaultAsset[] = [];
      for (const dirent of dirents) {
        if (!dirent.isFile()) continue;
        const ext = path.extname(dirent.name).toLowerCase();
        if (!ALLOWED_IMAGE_EXTENSIONS.has(ext)) continue;
        const abs = path.join(assetsDir, dirent.name);
        const stat = await fs.stat(abs);
        results.push({
          fileName: dirent.name,
          relativePath: `${ASSETS_FOLDER_NAME}/${dirent.name}`,
          size: stat.size,
          updatedAt: stat.mtimeMs,
        });
      }
      results.sort((a, b) => b.updatedAt - a.updatedAt);
      return results;
    } catch {
      return [];
    }
  }

  resolveAssetFilePath(fileName: string): string {
    const safeName = path.basename(fileName);
    if (!safeName || safeName !== fileName) {
      throw new Error('Geçersiz görsel dosya adı.');
    }
    return resolveSafePath(this.vaultRoot, `${ASSETS_FOLDER_NAME}/${safeName}`);
  }
}
