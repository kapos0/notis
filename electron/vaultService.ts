import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  BinaryFileDocument,
  NoteDocument,
  SearchHit,
  VaultAsset,
  VaultFileKind,
  VaultFileMeta,
  VaultMeta,
  VaultNode,
  WorkspaceLayout,
} from '../src/types/notis';

const META_FILE_NAME = '.notis-meta.json';
export const ASSETS_FOLDER_NAME = 'assets';
export const SUPPORTED_NOTE_EXTENSIONS = new Set(['.md', '.txt']);
export const SUPPORTED_IMAGE_EXTENSIONS = new Set([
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
export const SUPPORTED_PDF_EXTENSIONS = new Set(['.pdf']);
const ALLOWED_IMAGE_EXTENSIONS = SUPPORTED_IMAGE_EXTENSIONS;
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const EXCERPT_READ_BYTES = 4096;
const WALK_CONCURRENCY = 16;

const WINDOWS_RESERVED_NAMES = new Set([
  'con', 'prn', 'aux', 'nul',
  'com1', 'com2', 'com3', 'com4', 'com5', 'com6', 'com7', 'com8', 'com9',
  'lpt1', 'lpt2', 'lpt3', 'lpt4', 'lpt5', 'lpt6', 'lpt7', 'lpt8', 'lpt9',
]);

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

Notis, tamamen **yerel** ve **taşınabilir (portable)** çalışan, hiçbir hesap veya bulut bağlantısı gerektirmeyen modern bir Markdown ve düz metin not defteridir. Yazdığınız her not, seçtiğiniz klasörde saf \`.md\` veya \`.txt\` dosyası olarak saklanır.

> [!TIP]
> Taşınabilir modda çalıştırdığınızda tüm ayarlarınız ve notlarınız uygulama dosyasının yanındaki \`Notis-Data/\` klasöründe saklanır — tek bir USB bellekle Windows ve Linux arasında zahmetsizce taşıyabilirsiniz.

## Temel İlkeler

- **Tam sahiplik**: Tüm verileriniz doğrudan cihazınızda, standart Markdown (\`.md\`) ve düz metin (\`.txt\`) dosyalarında durur.
- **Modüler ve boyutlandırılabilir çalışma alanı**: Sol dosya gezgini, sağ içindekiler paneli ve bölünmüş görünüm kenarlarından sürüklenerek boyutlandırılabilir ve tek tıkla açılıp kapatılabilir.
- **Yazma, Bölünmüş ve Okuyucu modları**: Yazarken ham metin hızından, okurken kitap rahatlığından ve eşzamanlı kaydırmadan yararlanın.
- **Çevrimdışı PDF & HTML dışa aktarım**: Notlarınızı tek tıkla şık PDF veya bağımsız HTML belgelerine dönüştürün.

## Hızlı Başlangıç Görevleri

- [x] Yerel kasa klasörünü başlat
- [ ] Üst çubuktan **Okuyucu** ve **Bölünmüş** modları dene
- [ ] Panel kenarlarını sürükleyerek çalışma alanını kendine göre ayarla
- [ ] Yeni bir \`.md\` veya \`.txt\` notu oluşturup klasörlere düzenle

## İlgili Notlar

Kısayollar ve sözdizimi örnekleri için [[Kısayollar ve Markdown]] notuna göz atabilir, çalışma planı için [[Notis Yol Haritası]] dosyasına geçebilirsiniz.
`,
  },
  {
    relativePath: 'Kısayollar ve Markdown.md',
    content: `# Kısayollar ve Markdown Rehberi

Notis, klavye odaklı hızlı yazım için tasarlanmıştır.

## Klavye Kısayolları

| Kısayol | İşlev |
| --- | --- |
| \`Ctrl/Cmd + N\` | Yeni not oluştur (\`.md\` / \`.txt\`) |
| \`Ctrl/Cmd + Shift + N\` | Yeni klasör oluştur |
| \`Ctrl/Cmd + S\` | Anında kaydet |
| \`Ctrl/Cmd + K\` | Hızlı arama ve komut paleti |
| \`Ctrl/Cmd + F\` | Aktif not içinde ara |
| \`Ctrl/Cmd + \\\\\` | Sol dosya panelini aç / kapat |
| \`Ctrl/Cmd + Shift + I\` | Sağ içindekiler panelini aç / kapat |
| \`Ctrl/Cmd + E\` | Yazma / Bölünmüş / Okuyucu geçişi |
| \`Ctrl/Cmd + 1 / 2 / 3\` | Yazma / Bölünmüş / Okuyucu modu |
| \`Ctrl/Cmd + Shift + F\` | Odak (Zen) modunu aç / kapat |
| \`Ctrl/Cmd + /\` | Klavye kısayolları penceresi |

## Bilgi Kutuları ve Alıntılar

> [!NOTE]
> Notis, GFM bilgi kutularını (\`[!NOTE]\`, \`[!TIP]\`, \`[!WARNING]\`, \`[!IMPORTANT]\`), vurguları (==bunun gibi==) ve dipnotları[^1] destekler.

> İyi bir not aracı düşüncenin önüne geçmez; sadece saf metni güvenle saklar.

\`\`\`ts
// Tüm notlar yerel diskte UTF-8 (.md / .txt) olarak tutulur
export interface LocalNote {
  path: string;
  format: 'markdown' | 'text';
  portable: true;
  offline: true;
}
\`\`\`

## Bağlantılar

Ana sayfaya dönmek için [[Hoş Geldiniz]] notunu açabilirsiniz.

[^1]: Dipnotlar okuyucu görünümünde sayfa altında otomatik olarak biçimlendirilir.
`,
  },
  {
    relativePath: 'Projeler/Notis Yol Haritası.md',
    content: `# Notis Yol Haritası

Yerel ve taşınabilir masaüstü deneyimini hızlı, güvenli ve sade tutmak için tasarlanan mimari.

## Mimari Kararlar

1. **Sıfır telemetri ve sıfır bulut**: Uygulama internet bağlantısı olmadan eksiksiz çalışır.
2. **Düz dosya yapısı**: Her klasör gerçek bir işletim sistemi klasörüdür; her not gerçek bir \`.md\` veya \`.txt\` dosyasıdır.
3. **Gerçek taşınabilirlik (Portable)**: Windows'ta tek \`.exe\`, Linux'ta FUSE gerektirmeyen tek çalıştırılabilir dosya; ayarlar ve notlar yanında taşınır.

## Sürüm Kontrol Listesi

- [x] Yerel kasa okuma ve atomik otomatik kaydetme (\`.md\` ve \`.txt\`)
- [x] Yazma, Bölünmüş (senkron kaydırmalı) ve Okuyucu modları
- [x] Boyutlandırılabilir ve açılıp kapatılabilir modüler paneller
- [x] PDF ve bağımsız HTML dışa aktarım şablonları
- [x] Sürükle-bırak klasör düzenleme, sağ tık menüsü ve Çöp Kutusu koruması

İlgili not: [[Hoş Geldiniz]]
`,
  },
];

interface CachedNoteContent {
  mtimeMs: number;
  size: number;
  content: string;
  excerpt: string;
}

export interface LocalVaultServiceOptions {
  moveToTrash?: (absPath: string) => Promise<void>;
}

export function normalizeRelativePath(input: string): string {
  return input.replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/+$/, '');
}

export function sanitizeEntryName(rawName: string): string {
  const cleaned = rawName
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\.+$/g, '')
    .trim();

  if (!cleaned) return '';

  // Guard Windows reserved device names (CON, PRN, AUX, NUL, COM1-9, LPT1-9)
  const dotIdx = cleaned.indexOf('.');
  const stem = (dotIdx === -1 ? cleaned : cleaned.slice(0, dotIdx)).toLowerCase();
  if (WINDOWS_RESERVED_NAMES.has(stem)) {
    return dotIdx === -1
      ? `${cleaned}_`
      : `${cleaned.slice(0, dotIdx)}_${cleaned.slice(dotIdx)}`;
  }

  return cleaned;
}

export function isSupportedNoteFile(fileNameOrPath: string): boolean {
  const ext = path.extname(fileNameOrPath).toLowerCase();
  return SUPPORTED_NOTE_EXTENSIONS.has(ext);
}

export function isSupportedImageFile(fileNameOrPath: string): boolean {
  const ext = path.extname(fileNameOrPath).toLowerCase();
  return SUPPORTED_IMAGE_EXTENSIONS.has(ext);
}

export function isSupportedPdfFile(fileNameOrPath: string): boolean {
  const ext = path.extname(fileNameOrPath).toLowerCase();
  return SUPPORTED_PDF_EXTENSIONS.has(ext);
}

export function isSupportedVaultFile(fileNameOrPath: string): boolean {
  return (
    isSupportedNoteFile(fileNameOrPath) ||
    isSupportedImageFile(fileNameOrPath) ||
    isSupportedPdfFile(fileNameOrPath)
  );
}

export function getVaultFileKind(fileNameOrPath: string): VaultFileKind {
  const ext = path.extname(fileNameOrPath).toLowerCase();
  if (ext === '.txt') return 'text';
  if (ext === '.pdf') return 'pdf';
  if (SUPPORTED_IMAGE_EXTENSIONS.has(ext)) return 'image';
  return 'markdown';
}

export function stripAnyVaultExtension(fileName: string): string {
  const ext = path.extname(fileName);
  if (!ext) return fileName;
  const lower = ext.toLowerCase();
  if (
    SUPPORTED_NOTE_EXTENSIONS.has(lower) ||
    SUPPORTED_IMAGE_EXTENSIONS.has(lower) ||
    SUPPORTED_PDF_EXTENSIONS.has(lower)
  ) {
    return fileName.slice(0, -ext.length);
  }
  return fileName;
}

export function getNoteExtension(fileNameOrPath: string): '.md' | '.txt' {
  return path.extname(fileNameOrPath).toLowerCase() === '.txt' ? '.txt' : '.md';
}

export function ensureNoteExtension(name: string, defaultExt: '.md' | '.txt' = '.md'): string {
  const clean = sanitizeEntryName(name);
  if (!clean) return `Adsız Not${defaultExt}`;
  if (isSupportedNoteFile(clean)) return clean;
  return `${clean}${defaultExt}`;
}

export function ensureMarkdownExtension(name: string): string {
  return ensureNoteExtension(name, '.md');
}

export function stripNoteExtension(fileName: string): string {
  return fileName.replace(/\.(md|txt)$/i, '');
}

export function stripMarkdownExtension(fileName: string): string {
  return stripNoteExtension(fileName);
}

export function stripUtf8Bom(text: string): string {
  return text.startsWith('\uFEFF') ? text.slice(1) : text;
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

export function extractNoteExcerpt(content: string): string {
  const lines = stripUtf8Bom(content).split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (
      trimmed.startsWith('#') ||
      trimmed.startsWith('```') ||
      trimmed.startsWith('~~~') ||
      trimmed.startsWith('---') ||
      /^>\s*\[![A-Z]+\]/i.test(trimmed)
    ) {
      continue;
    }
    const plain = trimmed
      .replace(/^[-*+]\s+\[[ xX]\]\s+/, '')
      .replace(/^[-*+]\s+/, '')
      .replace(/^>\s*/, '')
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/\*(.*?)\*/g, '$1')
      .replace(/==(.*?)==/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, t: string, alias?: string) => alias || t)
      .trim();
    if (plain.length > 0) {
      return plain.length > 96 ? `${plain.slice(0, 96).trimEnd()}…` : plain;
    }
  }
  return 'Boş not';
}

async function readFilePrefix(absPath: string, maxBytes = EXCERPT_READ_BYTES): Promise<string> {
  const handle = await fs.open(absPath, 'r');
  try {
    const buffer = Buffer.allocUnsafe(maxBytes);
    const { bytesRead } = await handle.read(buffer, 0, maxBytes, 0);
    return buffer.subarray(0, bytesRead).toString('utf-8');
  } finally {
    await handle.close();
  }
}

async function writeFileAtomic(targetPath: string, data: string | Buffer): Promise<void> {
  const dir = path.dirname(targetPath);
  await fs.mkdir(dir, { recursive: true });
  const tempPath = path.join(
    dir,
    `.${path.basename(targetPath)}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  );
  try {
    await fs.writeFile(tempPath, data);
    await fs.rename(tempPath, targetPath);
  } catch (err) {
    await fs.rm(tempPath, { force: true }).catch(() => {});
    // Fallback for exotic filesystems where atomic rename over existing target fails
    if (err && typeof err === 'object' && 'code' in err && (err.code === 'EPERM' || err.code === 'EXDEV')) {
      await fs.writeFile(targetPath, data);
      return;
    }
    throw err;
  }
}

function writeFileAtomicSync(targetPath: string, data: string): void {
  const dir = path.dirname(targetPath);
  fsSync.mkdirSync(dir, { recursive: true });
  const tempPath = path.join(
    dir,
    `.${path.basename(targetPath)}.tmp-sync-${process.pid}-${Date.now()}`,
  );
  try {
    fsSync.writeFileSync(tempPath, data, 'utf-8');
    fsSync.renameSync(tempPath, targetPath);
  } catch {
    try {
      fsSync.unlinkSync(tempPath);
    } catch {
      // ignore
    }
    fsSync.writeFileSync(targetPath, data, 'utf-8');
  }
}

function extractWikiTargetsFromContent(markdown: string): Set<string> {
  const stripped = markdown
    .replace(/```[\s\S]*?```/g, '')
    .replace(/~~~[\s\S]*?~~~/g, '')
    .replace(/`[^`]*`/g, '');
  const matches = stripped.matchAll(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g);
  const targets = new Set<string>();
  for (const match of matches) {
    const clean = match[1].trim().replace(/\.(md|txt)$/i, '').toLocaleLowerCase('tr');
    if (clean) targets.add(clean);
  }
  return targets;
}

export class LocalVaultService {
  private vaultRoot: string;
  private readonly moveToTrash?: (absPath: string) => Promise<void>;
  private contentCache = new Map<string, CachedNoteContent>();
  private metaQueue: Promise<unknown> = Promise.resolve();
  private initializedRoot: string | null = null;

  constructor(vaultRoot: string, options: LocalVaultServiceOptions = {}) {
    this.vaultRoot = path.resolve(vaultRoot);
    this.moveToTrash = options.moveToTrash;
  }

  getVaultPath(): string {
    return this.vaultRoot;
  }

  setVaultPath(newRoot: string): void {
    this.vaultRoot = path.resolve(newRoot);
    this.contentCache.clear();
    this.initializedRoot = null;
  }

  private withMetaLock<T>(task: () => Promise<T>): Promise<T> {
    const next = this.metaQueue.then(task, task);
    this.metaQueue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  async ensureInitialized(): Promise<void> {
    await fs.mkdir(this.vaultRoot, { recursive: true });
    if (this.initializedRoot === this.vaultRoot) {
      return;
    }

    const entries = await fs.readdir(this.vaultRoot);
    const meaningful = entries.filter((entry) => !IGNORED_NAMES.has(entry) && !entry.startsWith('.'));

    if (meaningful.length === 0) {
      for (const seed of SEED_NOTES) {
        const fullPath = resolveSafePath(this.vaultRoot, seed.relativePath);
        await writeFileAtomic(fullPath, seed.content);
      }
      await this.writeMeta(DEFAULT_META);
    }

    this.initializedRoot = this.vaultRoot;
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

  readMetaSync(): VaultMeta {
    const metaPath = path.join(this.vaultRoot, META_FILE_NAME);
    try {
      const raw = fsSync.readFileSync(metaPath, 'utf-8');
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
    await writeFileAtomic(metaPath, JSON.stringify(meta, null, 2));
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
    const validEntries = dirents.filter(
      (dirent) => !IGNORED_NAMES.has(dirent.name) && !dirent.name.startsWith('.'),
    );

    const nodes: VaultNode[] = [];

    for (let i = 0; i < validEntries.length; i += WALK_CONCURRENCY) {
      const batch = validEntries.slice(i, i + WALK_CONCURRENCY);
      const batchResults = await Promise.all(
        batch.map(async (dirent): Promise<VaultNode | null> => {
          const relPath = relDir ? `${relDir}/${dirent.name}` : dirent.name;
          const absPath = path.join(absDir, dirent.name);

          if (dirent.isDirectory()) {
            try {
              const [stat, children] = await Promise.all([
                fs.stat(absPath),
                this.walkDirectory(relPath, pinnedSet),
              ]);
              return {
                type: 'folder',
                path: relPath,
                name: dirent.name,
                title: dirent.name,
                updatedAt: stat.mtimeMs,
                size: 0,
                children,
              };
            } catch {
              return null;
            }
          }

          if (dirent.isFile() && isSupportedNoteFile(dirent.name)) {
            try {
              const stat = await fs.stat(absPath);
              const cached = this.contentCache.get(relPath);
              let excerpt: string;
              if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
                excerpt = cached.excerpt;
              } else {
                const prefix = await readFilePrefix(absPath);
                excerpt = extractNoteExcerpt(prefix);
              }
              return {
                type: 'file',
                path: relPath,
                name: dirent.name,
                title: stripNoteExtension(dirent.name),
                fileKind: getVaultFileKind(dirent.name),
                updatedAt: stat.mtimeMs,
                size: stat.size,
                pinned: pinnedSet.has(relPath),
                excerpt,
              };
            } catch {
              return null;
            }
          }

          if (dirent.isFile() && (isSupportedImageFile(dirent.name) || isSupportedPdfFile(dirent.name))) {
            try {
              const stat = await fs.stat(absPath);
              const fileKind = getVaultFileKind(dirent.name);
              const extLabel = path.extname(dirent.name).slice(1).toUpperCase();
              return {
                type: 'file',
                path: relPath,
                name: dirent.name,
                title: stripAnyVaultExtension(dirent.name),
                fileKind,
                updatedAt: stat.mtimeMs,
                size: stat.size,
                pinned: pinnedSet.has(relPath),
                excerpt: fileKind === 'pdf' ? 'PDF Belgesi' : `${extLabel} Görsel`,
              };
            } catch {
              return null;
            }
          }

          return null;
        }),
      );

      for (const item of batchResults) {
        if (item) nodes.push(item);
      }
    }

    nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
      return a.name.localeCompare(b.name, 'tr', { numeric: true, sensitivity: 'base' });
    });

    return nodes;
  }

  private async collectAllNotePaths(relDir = ''): Promise<string[]> {
    const absDir = resolveSafePath(this.vaultRoot, relDir);
    let dirents: fsSync.Dirent[];
    try {
      dirents = await fs.readdir(absDir, { withFileTypes: true });
    } catch {
      return [];
    }

    const paths: string[] = [];
    const subDirs: string[] = [];

    for (const dirent of dirents) {
      if (IGNORED_NAMES.has(dirent.name) || dirent.name.startsWith('.')) continue;
      const relPath = relDir ? `${relDir}/${dirent.name}` : dirent.name;
      if (dirent.isDirectory()) {
        subDirs.push(relPath);
      } else if (dirent.isFile() && isSupportedNoteFile(dirent.name)) {
        paths.push(relPath);
      }
    }

    if (subDirs.length > 0) {
      const nested = await Promise.all(subDirs.map((sub) => this.collectAllNotePaths(sub)));
      for (const list of nested) {
        paths.push(...list);
      }
    }

    return paths;
  }

  private async readCachedContent(relPath: string): Promise<CachedNoteContent | null> {
    try {
      const fullPath = resolveSafePath(this.vaultRoot, relPath);
      const stat = await fs.stat(fullPath);
      const cached = this.contentCache.get(relPath);
      if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
        return cached;
      }
      const content = stripUtf8Bom(await fs.readFile(fullPath, 'utf-8'));
      const entry: CachedNoteContent = {
        mtimeMs: stat.mtimeMs,
        size: stat.size,
        content,
        excerpt: extractNoteExcerpt(content),
      };
      this.contentCache.set(relPath, entry);
      return entry;
    } catch {
      this.contentCache.delete(relPath);
      return null;
    }
  }

  async readNote(relativePath: string): Promise<NoteDocument> {
    const normalized = normalizeRelativePath(relativePath);
    if (!normalized || !isSupportedNoteFile(normalized)) {
      throw new Error('Yalnızca .md ve .txt uzantılı not dosyaları okunabilir.');
    }
    const fullPath = resolveSafePath(this.vaultRoot, normalized);
    const [stat, rawContent, meta] = await Promise.all([
      fs.stat(fullPath),
      fs.readFile(fullPath, 'utf-8'),
      this.readMeta(),
    ]);
    const content = stripUtf8Bom(rawContent);
    this.contentCache.set(normalized, {
      mtimeMs: stat.mtimeMs,
      size: stat.size,
      content,
      excerpt: extractNoteExcerpt(content),
    });

    const name = path.basename(fullPath);
    return {
      path: normalized,
      name,
      title: stripNoteExtension(name),
      content,
      updatedAt: stat.mtimeMs,
      size: stat.size,
      pinned: meta.pinnedPaths.includes(normalized),
    };
  }

  async readFileInfo(relativePath: string): Promise<VaultFileMeta> {
    const normalized = normalizeRelativePath(relativePath);
    if (!normalized || !isSupportedVaultFile(normalized)) {
      throw new Error('Desteklenmeyen dosya biçimi.');
    }
    const fullPath = resolveSafePath(this.vaultRoot, normalized);
    const [stat, meta] = await Promise.all([fs.stat(fullPath), this.readMeta()]);
    const name = path.basename(fullPath);
    return {
      path: normalized,
      name,
      title: stripAnyVaultExtension(name),
      fileKind: getVaultFileKind(name),
      updatedAt: stat.mtimeMs,
      size: stat.size,
      pinned: meta.pinnedPaths.includes(normalized),
    };
  }

  async readBinaryFile(relativePath: string): Promise<BinaryFileDocument> {
    const normalized = normalizeRelativePath(relativePath);
    if (!normalized || (!isSupportedPdfFile(normalized) && !isSupportedImageFile(normalized))) {
      throw new Error('Yalnızca PDF ve görsel dosyaları ikili olarak okunabilir.');
    }
    const fullPath = resolveSafePath(this.vaultRoot, normalized);
    const [stat, buffer, meta] = await Promise.all([
      fs.stat(fullPath),
      fs.readFile(fullPath),
      this.readMeta(),
    ]);
    const name = path.basename(fullPath);
    return {
      path: normalized,
      name,
      title: stripAnyVaultExtension(name),
      fileKind: getVaultFileKind(name),
      updatedAt: stat.mtimeMs,
      size: stat.size,
      pinned: meta.pinnedPaths.includes(normalized),
      data: new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength),
    };
  }

  async writeBinaryFile(
    relativePath: string,
    data: Uint8Array | Buffer,
  ): Promise<{ updatedAt: number; size: number }> {
    const normalized = normalizeRelativePath(relativePath);
    if (!normalized || !isSupportedPdfFile(normalized)) {
      throw new Error('Yalnızca PDF dosyaları bu yöntemle kaydedilebilir.');
    }
    const fullPath = resolveSafePath(this.vaultRoot, normalized);
    const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    await writeFileAtomic(fullPath, buffer);
    const stat = await fs.stat(fullPath);
    return { updatedAt: stat.mtimeMs, size: stat.size };
  }

  async writeNote(relativePath: string, content: string): Promise<{ updatedAt: number; size: number }> {
    const normalized = normalizeRelativePath(relativePath);
    if (!normalized || !isSupportedNoteFile(normalized)) {
      throw new Error('Yalnızca .md ve .txt uzantılı dosyalar yazılabilir.');
    }
    const fullPath = resolveSafePath(this.vaultRoot, normalized);
    await writeFileAtomic(fullPath, content);
    const stat = await fs.stat(fullPath);
    this.contentCache.set(normalized, {
      mtimeMs: stat.mtimeMs,
      size: stat.size,
      content: stripUtf8Bom(content),
      excerpt: extractNoteExcerpt(content),
    });
    return { updatedAt: stat.mtimeMs, size: stat.size };
  }

  writeNoteSync(relativePath: string, content: string): boolean {
    const normalized = normalizeRelativePath(relativePath);
    if (!normalized || !isSupportedNoteFile(normalized)) {
      return false;
    }
    const fullPath = resolveSafePath(this.vaultRoot, normalized);
    writeFileAtomicSync(fullPath, content);
    try {
      const stat = fsSync.statSync(fullPath);
      this.contentCache.set(normalized, {
        mtimeMs: stat.mtimeMs,
        size: stat.size,
        content: stripUtf8Bom(content),
        excerpt: extractNoteExcerpt(content),
      });
    } catch {
      // ignore stat failure during shutdown
    }
    return true;
  }

  async createNote(folderPath: string, rawTitle: string, initialContent?: string): Promise<NoteDocument> {
    await this.ensureInitialized();
    const cleanFolder = normalizeRelativePath(folderPath);
    const baseFileName = ensureNoteExtension(rawTitle, '.md');
    const ext = getNoteExtension(baseFileName);
    const baseTitle = stripNoteExtension(baseFileName);

    let candidateName = baseFileName;
    let counter = 2;
    while (true) {
      const candidateRel = cleanFolder ? `${cleanFolder}/${candidateName}` : candidateName;
      const candidateFull = resolveSafePath(this.vaultRoot, candidateRel);
      try {
        await fs.access(candidateFull);
        candidateName = `${baseTitle} ${counter}${ext}`;
        counter += 1;
      } catch {
        const finalTitle = stripNoteExtension(candidateName);
        const defaultBody = ext === '.txt' ? '' : `# ${finalTitle}\n\n`;
        const body = initialContent ?? defaultBody;
        await writeFileAtomic(candidateFull, body);
        return this.readNote(candidateRel);
      }
    }
  }

  async duplicateNote(relativePath: string): Promise<NoteDocument> {
    const doc = await this.readNote(relativePath);
    const ext = getNoteExtension(doc.name);
    const parentDir = path.posix.dirname(doc.path);
    const targetFolder = parentDir === '.' ? '' : parentDir;
    return this.createNote(targetFolder, `${doc.title} Kopya${ext}`, doc.content);
  }

  async createFolder(parentPath: string, rawFolderName: string): Promise<{ path: string; name: string }> {
    await this.ensureInitialized();
    const cleanName = sanitizeEntryName(rawFolderName);
    if (!cleanName) {
      throw new Error('Klasör adı boş olamaz.');
    }
    if (IGNORED_NAMES.has(cleanName) || cleanName.startsWith('.')) {
      throw new Error('Bu klasör adı sistem tarafından ayrılmıştır.');
    }
    const cleanParent = normalizeRelativePath(parentPath);
    const relPath = cleanParent ? `${cleanParent}/${cleanName}` : cleanName;
    const fullPath = resolveSafePath(this.vaultRoot, relPath);
    await fs.mkdir(fullPath, { recursive: true });
    return { path: relPath, name: cleanName };
  }

  private async hasExactSiblingCollision(dirPath: string, targetName: string): Promise<boolean> {
    try {
      const entries = await fs.readdir(dirPath);
      return entries.includes(targetName);
    } catch {
      return false;
    }
  }

  private invalidateCacheForPath(oldNorm: string, isDirectory: boolean): void {
    if (!isDirectory) {
      this.contentCache.delete(oldNorm);
      return;
    }
    const prefix = `${oldNorm}/`;
    for (const key of this.contentCache.keys()) {
      if (key === oldNorm || key.startsWith(prefix)) {
        this.contentCache.delete(key);
      }
    }
  }

  private async remapMetaPaths(oldNorm: string, newRel: string, isDirectory: boolean): Promise<void> {
    await this.withMetaLock(async () => {
      const meta = await this.readMeta();
      let changed = false;
      const updatedPinned = meta.pinnedPaths.map((p) => {
        if (p === oldNorm) {
          changed = true;
          return newRel;
        }
        if (isDirectory && p.startsWith(`${oldNorm}/`)) {
          changed = true;
          return `${newRel}${p.slice(oldNorm.length)}`;
        }
        return p;
      });

      if (meta.layout.activeNotePath === oldNorm) {
        meta.layout.activeNotePath = newRel;
        changed = true;
      } else if (
        isDirectory &&
        typeof meta.layout.activeNotePath === 'string' &&
        meta.layout.activeNotePath.startsWith(`${oldNorm}/`)
      ) {
        meta.layout.activeNotePath = `${newRel}${meta.layout.activeNotePath.slice(oldNorm.length)}`;
        changed = true;
      }

      if (changed) {
        meta.pinnedPaths = Array.from(new Set(updatedPinned));
        await this.writeMeta(meta);
      }
    });
  }

  async renameEntry(oldRelativePath: string, rawNewName: string): Promise<{ path: string; name: string; title: string }> {
    const oldNorm = normalizeRelativePath(oldRelativePath);
    if (!oldNorm) {
      throw new Error('Kök kasa klasörü yeniden adlandırılamaz.');
    }
    const oldFull = resolveSafePath(this.vaultRoot, oldNorm);
    const stat = await fs.stat(oldFull);
    const isDir = stat.isDirectory();

    const existingExt = isDir ? '' : path.extname(oldNorm).toLowerCase();
    let newFileName: string;
    if (isDir) {
      newFileName = sanitizeEntryName(rawNewName);
    } else if (isSupportedNoteFile(oldNorm)) {
      newFileName = ensureNoteExtension(rawNewName, getNoteExtension(oldNorm));
    } else {
      const cleaned = sanitizeEntryName(rawNewName);
      if (!cleaned) {
        newFileName = '';
      } else if (path.extname(cleaned).toLowerCase() === existingExt) {
        newFileName = cleaned;
      } else {
        newFileName = `${cleaned}${existingExt}`;
      }
    }

    if (!newFileName || IGNORED_NAMES.has(newFileName) || newFileName.startsWith('.')) {
      throw new Error('Geçerli bir ad girilmelidir.');
    }

    const parentRel = path.posix.dirname(oldNorm);
    const newRel = parentRel === '.' ? newFileName : `${parentRel}/${newFileName}`;
    const newFull = resolveSafePath(this.vaultRoot, newRel);

    if (oldFull !== newFull) {
      const isCaseOnlyRename = oldFull.toLowerCase() === newFull.toLowerCase();
      if (isCaseOnlyRename) {
        // On case-sensitive filesystems (Linux), ensure a sibling with the exact target casing doesn't already exist
        const existsExact = await this.hasExactSiblingCollision(path.dirname(newFull), newFileName);
        if (existsExact) {
          throw new Error('Aynı isimde bir dosya veya klasör zaten var.');
        }
      } else {
        try {
          await fs.access(newFull);
          throw new Error('Aynı isimde bir dosya veya klasör zaten var.');
        } catch (err) {
          if (err instanceof Error && err.message.includes('zaten var')) {
            throw err;
          }
        }
      }
      await fs.rename(oldFull, newFull);
      this.invalidateCacheForPath(oldNorm, isDir);
    }

    await this.remapMetaPaths(oldNorm, newRel, isDir);

    return {
      path: newRel,
      name: newFileName,
      title: isDir ? newFileName : stripAnyVaultExtension(newFileName),
    };
  }

  async moveEntry(
    oldRelativePath: string,
    targetFolderPath: string,
  ): Promise<{ path: string; name: string; title: string }> {
    const oldNorm = normalizeRelativePath(oldRelativePath);
    if (!oldNorm) {
      throw new Error('Kök kasa klasörü taşınamaz.');
    }

    const targetFolder = normalizeRelativePath(targetFolderPath);
    const oldFull = resolveSafePath(this.vaultRoot, oldNorm);
    const stat = await fs.stat(oldFull);
    const isDir = stat.isDirectory();

    if (isDir && (targetFolder === oldNorm || targetFolder.startsWith(`${oldNorm}/`))) {
      throw new Error('Bir klasör kendi içine taşınamaz.');
    }

    const entryName = path.posix.basename(oldNorm);
    const newRel = targetFolder ? `${targetFolder}/${entryName}` : entryName;
    if (newRel === oldNorm) {
      return {
        path: oldNorm,
        name: entryName,
        title: isDir ? entryName : stripAnyVaultExtension(entryName),
      };
    }

    const newFull = resolveSafePath(this.vaultRoot, newRel);
    const targetDirFull = targetFolder ? resolveSafePath(this.vaultRoot, targetFolder) : this.vaultRoot;
    await fs.mkdir(targetDirFull, { recursive: true });

    try {
      await fs.access(newFull);
      throw new Error('Hedef klasörde aynı isimde bir öğe zaten var.');
    } catch (err) {
      if (err instanceof Error && err.message.includes('zaten var')) {
        throw err;
      }
    }

    await fs.rename(oldFull, newFull);
    this.invalidateCacheForPath(oldNorm, isDir);
    await this.remapMetaPaths(oldNorm, newRel, isDir);

    return {
      path: newRel,
      name: entryName,
      title: isDir ? entryName : stripAnyVaultExtension(entryName),
    };
  }

  async deleteEntry(relativePath: string): Promise<{ deleted: boolean; trashed?: boolean }> {
    const normalized = normalizeRelativePath(relativePath);
    if (!normalized) {
      throw new Error('Kök kasa klasörü silinemez.');
    }
    const fullPath = resolveSafePath(this.vaultRoot, normalized);
    let isDir = false;
    try {
      const st = await fs.stat(fullPath);
      isDir = st.isDirectory();
    } catch {
      // Entry may already be missing
    }

    let trashed = false;
    if (this.moveToTrash) {
      try {
        await this.moveToTrash(fullPath);
        trashed = true;
      } catch {
        await fs.rm(fullPath, { recursive: true, force: true });
      }
    } else {
      await fs.rm(fullPath, { recursive: true, force: true });
    }

    this.invalidateCacheForPath(normalized, isDir);

    await this.withMetaLock(async () => {
      const meta = await this.readMeta();
      let changed = false;
      const filtered = meta.pinnedPaths.filter(
        (p) => p !== normalized && !p.startsWith(`${normalized}/`),
      );
      if (filtered.length !== meta.pinnedPaths.length) {
        meta.pinnedPaths = filtered;
        changed = true;
      }
      if (
        typeof meta.layout.activeNotePath === 'string' &&
        (meta.layout.activeNotePath === normalized ||
          meta.layout.activeNotePath.startsWith(`${normalized}/`))
      ) {
        meta.layout.activeNotePath = null;
        changed = true;
      }
      if (changed) {
        await this.writeMeta(meta);
      }
    });

    return { deleted: true, trashed };
  }

  async togglePin(relativePath: string): Promise<{ pinned: boolean; pinnedPaths: string[] }> {
    const normalized = normalizeRelativePath(relativePath);
    return this.withMetaLock(async () => {
      const meta = await this.readMeta();
      const exists = meta.pinnedPaths.includes(normalized);
      if (exists) {
        meta.pinnedPaths = meta.pinnedPaths.filter((p) => p !== normalized);
      } else {
        meta.pinnedPaths = [normalized, ...meta.pinnedPaths];
      }
      await this.writeMeta(meta);
      return { pinned: !exists, pinnedPaths: meta.pinnedPaths };
    });
  }

  async saveLayout(layoutPatch: Partial<WorkspaceLayout>): Promise<{ saved: boolean }> {
    return this.withMetaLock(async () => {
      const meta = await this.readMeta();
      meta.layout = { ...meta.layout, ...layoutPatch };
      await this.writeMeta(meta);
      return { saved: true };
    });
  }

  saveLayoutSync(layoutPatch: Partial<WorkspaceLayout>): boolean {
    try {
      const meta = this.readMetaSync();
      meta.layout = { ...meta.layout, ...layoutPatch };
      const metaPath = path.join(this.vaultRoot, META_FILE_NAME);
      writeFileAtomicSync(metaPath, JSON.stringify(meta, null, 2));
      return true;
    } catch {
      return false;
    }
  }

  async searchVault(query: string): Promise<SearchHit[]> {
    const trimmed = query.trim().toLocaleLowerCase('tr');
    if (!trimmed) return [];

    await this.ensureInitialized();
    const notePaths = await this.collectAllNotePaths();
    const hits: SearchHit[] = [];

    for (let i = 0; i < notePaths.length; i += WALK_CONCURRENCY) {
      const batch = notePaths.slice(i, i + WALK_CONCURRENCY);
      const results = await Promise.all(
        batch.map(async (relPath): Promise<SearchHit | null> => {
          const cached = await this.readCachedContent(relPath);
          if (!cached) return null;

          const name = path.posix.basename(relPath);
          const title = stripNoteExtension(name);
          const titleLower = title.toLocaleLowerCase('tr');
          const contentLower = cached.content.toLocaleLowerCase('tr');

          let matches = 0;
          if (titleLower.includes(trimmed)) matches += 3;

          let idx = contentLower.indexOf(trimmed);
          const firstIdx = idx;
          while (idx !== -1) {
            matches += 1;
            idx = contentLower.indexOf(trimmed, idx + trimmed.length);
          }

          if (matches === 0) return null;

          let snippet = cached.excerpt;
          if (firstIdx !== -1) {
            const start = Math.max(0, firstIdx - 40);
            const end = Math.min(cached.content.length, firstIdx + trimmed.length + 70);
            const rawSlice = cached.content.slice(start, end).replace(/\s+/g, ' ').trim();
            snippet = `${start > 0 ? '…' : ''}${rawSlice}${end < cached.content.length ? '…' : ''}`;
          }

          const dir = path.posix.dirname(relPath);
          return {
            path: relPath,
            title,
            folder: dir === '.' ? '' : dir,
            snippet,
            matches,
          };
        }),
      );

      for (const hit of results) {
        if (hit) hits.push(hit);
      }
    }

    hits.sort((a, b) => b.matches - a.matches || a.title.localeCompare(b.title, 'tr'));
    return hits;
  }

  async findBacklinks(notePath: string, noteTitle: string): Promise<VaultNode[]> {
    const normalizedPath = normalizeRelativePath(notePath);
    const targetTitleLower = noteTitle.trim().toLocaleLowerCase('tr');
    const targetPathNoExtLower = normalizedPath.replace(/\.(md|txt)$/i, '').toLocaleLowerCase('tr');
    if (!targetTitleLower) return [];

    await this.ensureInitialized();
    const [notePaths, meta] = await Promise.all([this.collectAllNotePaths(), this.readMeta()]);
    const pinnedSet = new Set(meta.pinnedPaths);
    const backlinks: VaultNode[] = [];

    for (let i = 0; i < notePaths.length; i += WALK_CONCURRENCY) {
      const batch = notePaths.slice(i, i + WALK_CONCURRENCY);
      const results = await Promise.all(
        batch.map(async (relPath): Promise<VaultNode | null> => {
          if (relPath === normalizedPath) return null;
          const cached = await this.readCachedContent(relPath);
          if (!cached) return null;
          if (!cached.content.includes('[[')) return null;

          const targets = extractWikiTargetsFromContent(cached.content);
          if (!targets.has(targetTitleLower) && !targets.has(targetPathNoExtLower)) {
            return null;
          }

          const name = path.posix.basename(relPath);
          return {
            type: 'file',
            path: relPath,
            name,
            title: stripNoteExtension(name),
            updatedAt: cached.mtimeMs,
            size: cached.size,
            pinned: pinnedSet.has(relPath),
            excerpt: cached.excerpt,
          };
        }),
      );

      for (const node of results) {
        if (node) backlinks.push(node);
      }
    }

    backlinks.sort((a, b) => a.title.localeCompare(b.title, 'tr'));
    return backlinks;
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
    if (buffer.length > MAX_IMAGE_BYTES) {
      throw new Error('Görsel boyutu 25 MB sınırını aşıyor.');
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
        await writeFileAtomic(candidatePath, buffer);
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
        try {
          const stat = await fs.stat(abs);
          results.push({
            fileName: dirent.name,
            relativePath: `${ASSETS_FOLDER_NAME}/${dirent.name}`,
            size: stat.size,
            updatedAt: stat.mtimeMs,
          });
        } catch {
          // skip disappearing asset
        }
      }
      results.sort((a, b) => b.updatedAt - a.updatedAt);
      return results;
    } catch {
      return [];
    }
  }

  resolveAssetFilePath(fileName: string): string {
    const safeName = path.basename(fileName);
    const ext = path.extname(safeName).toLowerCase();
    if (!safeName || safeName !== fileName || !ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
      throw new Error('Geçersiz görsel dosya adı.');
    }
    return resolveSafePath(this.vaultRoot, `${ASSETS_FOLDER_NAME}/${safeName}`);
  }
}
