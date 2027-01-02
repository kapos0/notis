import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  FilePlus,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Pin,
  RefreshCw,
  Search,
  Trash2,
  Usb,
  Zap,
} from 'lucide-react';
import type { NoteDocument, VaultAsset, VaultInfo, VaultNode } from '../types/notis';
import { resolveVaultAssetUrl, resolveVaultFileUrl } from '../services/vaultClient';
import {
  flattenFiles,
  formatBytes,
  formatRelativeDateTr,
  getFileExtension,
  getVaultFileKind,
  summarizeVaultStats,
  type NoteExtension,
} from '../utils/vaultTree';
import { NotisLogo } from './NotisLogo';

interface HomeScreenProps {
  vaultInfo: VaultInfo | null;
  tree: VaultNode[];
  assets: VaultAsset[];
  refreshing: boolean;
  onRefreshVault: () => void;
  onOpenNote: (relativePath: string) => void;
  onQuickSaveNote: (title: string, body: string, openAfter: boolean) => Promise<NoteDocument | void>;
  onRequestNewNote: () => void;
  onTogglePin: (relativePath: string) => void;
  onRequestDelete: (node: VaultNode) => void;
  onRevealVault: () => void;
  onOpenLightbox: (src: string, alt: string) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  vaultInfo,
  tree,
  assets,
  refreshing,
  onRefreshVault,
  onOpenNote,
  onQuickSaveNote,
  onRequestNewNote,
  onTogglePin,
  onRequestDelete,
  onRevealVault,
  onOpenLightbox,
}) => {
  const [quickTitle, setQuickTitle] = useState('');
  const [quickBody, setQuickBody] = useState('');
  const [quickExt, setQuickExt] = useState<NoteExtension>('.md');
  const [quickError, setQuickError] = useState<string | null>(null);
  const [quickNotice, setQuickNotice] = useState<string | null>(null);
  const [savingQuick, setSavingQuick] = useState(false);
  const [noteFilter, setNoteFilter] = useState('');
  const [showAllImages, setShowAllImages] = useState(false);

  const vaultName = vaultInfo?.vaultName ?? 'Notis Kasa';
  const allFiles = useMemo(() => flattenFiles(tree), [tree]);
  const vaultStats = useMemo(() => summarizeVaultStats(tree, assets), [tree, assets]);

  const sortedRecent = useMemo(() => {
    const q = noteFilter.trim().toLocaleLowerCase('tr');
    const list = [...allFiles].sort((a, b) => b.updatedAt - a.updatedAt);
    if (!q) {
      return list.filter((n) => (n.fileKind ?? getVaultFileKind(n.name)) !== 'image');
    }
    return list.filter(
      (n) =>
        n.title.toLocaleLowerCase('tr').includes(q) ||
        n.name.toLocaleLowerCase('tr').includes(q) ||
        (n.excerpt ?? '').toLocaleLowerCase('tr').includes(q),
    );
  }, [allFiles, noteFilter]);

  const pinnedNotes = useMemo(
    () => allFiles.filter((f) => f.pinned).sort((a, b) => b.updatedAt - a.updatedAt),
    [allFiles],
  );

  const allImages = useMemo(() => {
    const vaultImgs = allFiles
      .filter((f) => (f.fileKind ?? getVaultFileKind(f.name)) === 'image')
      .map((f) => {
        const folder = f.path.includes('/') ? f.path.slice(0, f.path.lastIndexOf('/')) : vaultName;
        return {
          key: `vault:${f.path}`,
          title: f.name,
          subtitle: folder,
          size: f.size,
          updatedAt: f.updatedAt,
          url: resolveVaultFileUrl(f.path, f.updatedAt),
          source: 'vault' as const,
          vaultPath: f.path,
        };
      });

    const assetImgs = assets.map((asset) => ({
      key: `asset:${asset.relativePath}`,
      title: asset.fileName,
      subtitle: 'assets/',
      size: asset.size,
      updatedAt: asset.updatedAt,
      url: resolveVaultAssetUrl(asset.relativePath),
      source: 'asset' as const,
      vaultPath: null,
    }));

    return [...vaultImgs, ...assetImgs].sort((a, b) => b.updatedAt - a.updatedAt);
  }, [allFiles, assets, vaultName]);

  const handleQuickSubmit = async (openAfter: boolean) => {
    const titleTrim = quickTitle.trim();
    const bodyTrim = quickBody.trim();
    if (!titleTrim && !bodyTrim) {
      setQuickError('Hızlı not kaydetmek için başlık veya içerik yazın.');
      return;
    }

    setSavingQuick(true);
    setQuickError(null);
    setQuickNotice(null);
    try {
      const nowLabel = new Intl.DateTimeFormat('tr-TR', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date());
      const baseTitle = titleTrim || `Hızlı Not — ${nowLabel}`;
      const hasExt = /\.(md|txt)$/i.test(baseTitle);
      const resolvedTitle = hasExt ? baseTitle : `${baseTitle}${quickExt}`;
      const isTxtTitle = resolvedTitle.toLowerCase().endsWith('.txt');
      const noteBody = isTxtTitle
        ? bodyTrim
        : bodyTrim
          ? `# ${resolvedTitle.replace(/\.md$/i, '')}\n\n${bodyTrim}\n`
          : `# ${resolvedTitle.replace(/\.md$/i, '')}\n\n`;

      const created = await onQuickSaveNote(resolvedTitle, noteBody, openAfter);
      setQuickTitle('');
      setQuickBody('');
      if (!openAfter) {
        const createdName = created?.name ?? resolvedTitle;
        setQuickNotice(`"${createdName}" yerel kasaya kaydedildi.`);
      }
    } catch (err) {
      setQuickError(err instanceof Error ? err.message : 'Hızlı not kaydedilemedi.');
    } finally {
      setSavingQuick(false);
    }
  };

  const renderNoteCard = (node: VaultNode) => {
    const folder = node.path.includes('/') ? node.path.slice(0, node.path.lastIndexOf('/')) : vaultName;
    const kind = node.fileKind ?? getVaultFileKind(node.name);
    const ext = getFileExtension(node.name) || '.md';
    const badgeClass =
      kind === 'pdf'
        ? 'bg-rose-500/12 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
        : kind === 'image'
          ? 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
          : 'bg-[#F3F1EC] dark:bg-[#222630]';
    const fallbackExcerpt =
      kind === 'pdf' ? 'PDF Belgesi' : kind === 'image' ? 'Görsel Dosyası' : 'Boş not';
    return (
      <div
        key={node.path}
        className="group relative flex flex-col justify-between rounded-xl border border-[#E6E3DC] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#CFCAC0] hover:shadow-md dark:border-[#262932] dark:bg-[#181A1F] dark:hover:border-[#3A4050] dark:hover:shadow-[0_6px_20px_rgba(0,0,0,0.3)]"
      >
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => onOpenNote(node.path)}
            className="min-w-0 flex-1 text-left focus-visible:outline-2 focus-visible:outline-[#1D4ED8]"
          >
            <h3 className="truncate text-[15px] font-semibold tracking-tight text-[#1A1918] transition-colors group-hover:text-[#1D4ED8] dark:text-[#F6F4EF] dark:group-hover:text-[#60A5FA]">
              {node.title}
            </h3>
            <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#5C5852] dark:text-[#A39F96]">
              {node.excerpt || fallbackExcerpt}
            </p>
          </button>

          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={() => onTogglePin(node.path)}
              aria-label={node.pinned ? `Sabitlemeyi kaldır: ${node.title}` : `Sabitle: ${node.title}`}
              title={node.pinned ? 'Sabitlemeyi kaldır' : 'Üste sabitle'}
              className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                node.pinned
                  ? 'text-[#1D4ED8] dark:text-[#60A5FA]'
                  : 'text-[#8A857D] opacity-0 hover:bg-[#F3F1EC] hover:text-[#1A1918] group-hover:opacity-100 focus-visible:opacity-100 dark:text-[#7D7A73] dark:hover:bg-[#232732] dark:hover:text-[#ECEAE4]'
              }`}
            >
              <Pin className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onRequestDelete(node)}
              aria-label={`Dosyayı sil: ${node.title}`}
              title="Çöp Kutusuna Taşı"
              className="flex h-7 w-7 items-center justify-center rounded-md text-[#8A857D] opacity-0 transition-colors hover:bg-red-50 hover:text-red-600 group-hover:opacity-100 focus-visible:opacity-100 dark:text-[#7D7A73] dark:hover:bg-red-950/60 dark:hover:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="mt-3.5 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-[#F0EDE6] pt-2.5 text-[11px] text-[#8A857D] dark:border-[#22252E] dark:text-[#7D7A73]">
          <span className="truncate font-medium">{folder}</span>
          <span aria-hidden="true">·</span>
          <span className={`font-code rounded px-1.5 py-0.2 text-[10px] ${badgeClass}`}>
            {ext}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-code tabular-nums">{formatRelativeDateTr(node.updatedAt)}</span>
        </div>
      </div>
    );
  };

  return (
    <div
      data-testid="home-screen"
      className="h-full min-h-0 flex-1 overflow-y-auto bg-[#FAF9F6] dark:bg-[#121316]"
    >
      <div className="mx-auto max-w-4xl px-6 py-9 sm:px-10">
        {/* Header & Quiet Vault Summary */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6E3DC] pb-6 dark:border-[#262932]">
          <div className="flex items-center gap-3.5">
            <NotisLogo className="h-11 w-11 shrink-0 drop-shadow-sm" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight text-[#1A1918] dark:text-[#F6F4EF]">
                  Notis
                </h1>
                {vaultInfo?.portable && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                    <Usb className="h-3 w-3" />
                    <span>Taşınabilir</span>
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#6E6A63] dark:text-[#8E8A82]">
                <button
                  type="button"
                  onClick={onRevealVault}
                  title={vaultInfo?.vaultPath}
                  className="inline-flex items-center gap-1 font-medium hover:text-[#1D4ED8] hover:underline dark:hover:text-[#60A5FA]"
                >
                  <FolderOpen className="h-3 w-3" />
                  <span>{vaultName}</span>
                </button>
                <span aria-hidden="true">·</span>
                <span className="font-code tabular-nums">{vaultStats.markdownCount} md</span>
                <span aria-hidden="true">·</span>
                <span className="font-code tabular-nums">{vaultStats.textCount} txt</span>
                <span aria-hidden="true">·</span>
                <span className="font-code tabular-nums">{vaultStats.pdfCount} pdf</span>
                <span aria-hidden="true">·</span>
                <span className="font-code tabular-nums">{vaultStats.imageCount} resim</span>
                <span aria-hidden="true">·</span>
                <span className="font-code tabular-nums">{vaultStats.folderCount} klasör</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefreshVault}
              disabled={refreshing}
              title="Klasörü diskten yenile (Ctrl+R)"
              className="flex h-8.5 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#DDD9CE] bg-white px-3 text-xs font-medium text-[#5C5852] transition-colors hover:bg-[#F3F1EC] hover:text-[#1A1918] disabled:opacity-60 dark:border-[#2C303C] dark:bg-[#181A1F] dark:text-[#A39F96] dark:hover:bg-[#222630] dark:hover:text-[#ECEAE4]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-[#1D4ED8] dark:text-[#60A5FA]' : ''}`} />
              <span>Yenile</span>
            </button>

            <button
              type="button"
              onClick={onRequestNewNote}
              className="flex h-8.5 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#1D4ED8] px-3.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]"
            >
              <FilePlus className="h-3.5 w-3.5" />
              <span>Boş Not Oluştur</span>
            </button>
          </div>
        </div>

        {/* Quick Note Capture Section */}
        <section
          aria-label="Hızlı not al"
          className="mt-7 rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-[0_2px_8px_rgba(0,0,0,0.03)] dark:border-[#262932] dark:bg-[#181A1F]"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#43403B] dark:text-[#C7C3BA]">
              <Zap className="h-3.5 w-3.5 text-[#1D4ED8] dark:text-[#60A5FA]" />
              <span>Hızlı Not Al</span>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center rounded-md border border-[#E2DFD7] bg-[#FAF9F6] p-0.5 text-[11px] dark:border-[#2A2E38] dark:bg-[#121316]">
                {(['.md', '.txt'] as const).map((ext) => (
                  <button
                    key={ext}
                    type="button"
                    onClick={() => setQuickExt(ext)}
                    aria-pressed={quickExt === ext}
                    className={`font-code rounded px-2 py-0.5 font-medium transition-colors ${
                      quickExt === ext
                        ? 'bg-white text-[#1A1918] shadow-xs dark:bg-[#262932] dark:text-[#F6F4EF]'
                        : 'text-[#8A857D] hover:text-[#1A1918] dark:hover:text-[#ECEAE4]'
                    }`}
                  >
                    {ext}
                  </button>
                ))}
              </div>
              <span className="font-code hidden text-[11px] text-[#8A857D] sm:inline dark:text-[#6E6B64]">
                Ctrl+Enter
              </span>
            </div>
          </div>

          <input
            type="text"
            value={quickTitle}
            onChange={(e) => {
              setQuickTitle(e.target.value);
              if (quickError) setQuickError(null);
            }}
            placeholder="Not başlığı (isteğe bağlı — boş bırakılırsa tarih eklenir)"
            aria-label="Hızlı not başlığı"
            className="mb-2.5 h-9.5 w-full rounded-lg border border-[#E6E3DC] bg-[#FAF9F6] px-3 text-sm font-medium text-[#1A1918] placeholder-[#8A857D] outline-none transition-colors focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/10 dark:border-[#2A2E38] dark:bg-[#121316] dark:text-[#ECEAE4] dark:placeholder-[#6E6B64] dark:focus:border-[#60A5FA] dark:focus:ring-[#60A5FA]/10"
          />

          <textarea
            value={quickBody}
            onChange={(e) => {
              setQuickBody(e.target.value);
              if (quickError) setQuickError(null);
            }}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                void handleQuickSubmit(false);
              }
            }}
            rows={3}
            placeholder="Düşüncelerinizi, görevlerinizi veya kısa Markdown notlarınızı buraya yazın…"
            aria-label="Hızlı not içeriği"
            className="font-code w-full resize-y rounded-lg border border-[#E6E3DC] bg-[#FAF9F6] p-3 text-xs leading-relaxed text-[#1A1918] placeholder-[#8A857D] outline-none transition-colors focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/10 dark:border-[#2A2E38] dark:bg-[#121316] dark:text-[#ECEAE4] dark:placeholder-[#6E6B64] dark:focus:border-[#60A5FA] dark:focus:ring-[#60A5FA]/10"
          />

          {quickError && (
            <p role="alert" className="mt-2 text-xs text-red-600 dark:text-red-400">
              {quickError}
            </p>
          )}
          {quickNotice && (
            <p role="status" className="mt-2 text-xs text-emerald-700 dark:text-emerald-400">
              {quickNotice}
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-[#8A857D] dark:text-[#7D7A73]">
              Not doğrudan kasaya <span className="font-code">{quickExt}</span> dosyası olarak yazılır.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={savingQuick}
                onClick={() => void handleQuickSubmit(false)}
                className="h-8 whitespace-nowrap rounded-lg border border-[#DDD9CE] bg-[#FAF9F6] px-3.5 text-xs font-medium text-[#1A1918] transition-colors hover:bg-[#ECE9E2] disabled:opacity-60 dark:border-[#2C303C] dark:bg-[#121316] dark:text-[#ECEAE4] dark:hover:bg-[#232732]"
              >
                Hızlı Kaydet
              </button>
              <button
                type="button"
                disabled={savingQuick}
                onClick={() => void handleQuickSubmit(true)}
                className="flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#1D4ED8] px-3.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[#1E40AF] disabled:opacity-60 dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]"
              >
                <span>Kaydet ve Aç</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>

        {/* Pinned Notes */}
        {pinnedNotes.length > 0 && !noteFilter.trim() && (
          <section aria-label="Sabitlenen notlar" className="mt-8">
            <h2 className="mb-3 text-xs font-semibold tracking-wide text-[#5C5852] uppercase dark:text-[#A39F96]">
              Sabitlenen Notlar
            </h2>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {pinnedNotes.map((node) => renderNoteCard(node))}
            </div>
          </section>
        )}

        {/* Recent / Previous Notes & Documents */}
        <section aria-label="Önceki notlar ve belgeler" className="mt-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xs font-semibold tracking-wide text-[#5C5852] uppercase dark:text-[#A39F96]">
              Notlar ve Belgeler ({sortedRecent.length})
            </h2>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#8A857D]" />
              <input
                type="search"
                value={noteFilter}
                onChange={(e) => setNoteFilter(e.target.value)}
                placeholder="Not, PDF veya resim ara…"
                aria-label="Dosyalarda filtrele"
                className="h-8 w-full rounded-lg border border-[#E6E3DC] bg-white pr-3 pl-8 text-xs text-[#1A1918] placeholder-[#8A857D] outline-none focus:border-[#1D4ED8] dark:border-[#262932] dark:bg-[#181A1F] dark:text-[#ECEAE4] dark:placeholder-[#6E6B64] dark:focus:border-[#60A5FA]"
              />
            </div>
          </div>

          {sortedRecent.length === 0 ? (
            <div className="rounded-xl border border-[#E6E3DC] bg-white px-6 py-10 text-center text-xs text-[#8A857D] dark:border-[#262932] dark:bg-[#181A1F] dark:text-[#7D7A73]">
              <FileText className="mx-auto mb-2 h-6 w-6 opacity-60" />
              <p>Görüntülenecek not veya belge bulunamadı.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {sortedRecent.map((node) => renderNoteCard(node))}
            </div>
          )}
        </section>

        {/* Vault & Assets Images Overview */}
        {allImages.length > 0 && (
          <section aria-label="Görsel klasörü" className="mt-9 border-t border-[#E6E3DC] pt-6 dark:border-[#262932]">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#5C5852] uppercase dark:text-[#A39F96]">
                <ImageIcon className="h-3.5 w-3.5 text-[#8A857D]" />
                <span>Resimler ({allImages.length})</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-code text-[11px] tabular-nums text-[#8A857D] dark:text-[#7D7A73]">
                  {vaultStats.vaultImageCount} klasörde · {vaultStats.assetImageCount} assets/
                </span>
                {allImages.length > 8 && (
                  <button
                    type="button"
                    onClick={() => setShowAllImages((v) => !v)}
                    className="text-xs font-medium text-[#1D4ED8] hover:underline dark:text-[#60A5FA]"
                  >
                    {showAllImages ? 'Daha Az Göster' : `Tümünü Göster (${allImages.length})`}
                  </button>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(showAllImages ? allImages : allImages.slice(0, 8)).map((img) => (
                <button
                  key={img.key}
                  type="button"
                  onClick={() =>
                    img.source === 'vault' && img.vaultPath
                      ? onOpenNote(img.vaultPath)
                      : onOpenLightbox(img.url, img.title)
                  }
                  className="group overflow-hidden rounded-xl border border-[#E6E3DC] bg-white text-left transition-all hover:-translate-y-0.5 hover:border-[#CFCAC0] hover:shadow-md dark:border-[#262932] dark:bg-[#181A1F] dark:hover:border-[#3A4050]"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[#F3F1EC] dark:bg-[#121316]">
                    <img
                      src={img.url}
                      alt={img.title}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                    />
                  </div>
                  <div className="px-2.5 py-1.5">
                    <p className="font-code truncate text-[11px] text-[#1A1918] dark:text-[#ECEAE4]">
                      {img.title}
                    </p>
                    <p className="font-code truncate text-[10px] tabular-nums text-[#8A857D] dark:text-[#7D7A73]">
                      {img.subtitle} · {formatBytes(img.size)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
