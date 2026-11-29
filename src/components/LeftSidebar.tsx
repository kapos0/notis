import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FilePlus,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Home,
  Pin,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { SearchHit, VaultInfo, VaultNode } from '../types/notis';
import { collectAllTags, filterVaultTree, flattenFiles } from '../utils/vaultTree';

interface LeftSidebarProps {
  vaultInfo: VaultInfo | null;
  tree: VaultNode[];
  activeNotePath: string | null;
  isHomeView: boolean;
  searchQuery: string;
  contentSearchHits: SearchHit[];
  searchingContent: boolean;
  activeTag: string | null;
  isMacElectron: boolean;
  onOpenHome: () => void;
  onSearchChange: (q: string) => void;
  onSelectTag: (tag: string | null) => void;
  onSelectNote: (relativePath: string, highlightTerm?: string) => void;
  onRequestNewNote: (folderPath: string) => void;
  onRequestNewFolder: (parentPath: string) => void;
  onRequestDelete: (node: VaultNode) => void;
  onTogglePin: (relativePath: string) => void;
  onSelectVaultFolder: () => void;
  onRevealVault: () => void;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  vaultInfo,
  tree,
  activeNotePath,
  isHomeView,
  searchQuery,
  contentSearchHits,
  searchingContent,
  activeTag,
  isMacElectron,
  onOpenHome,
  onSearchChange,
  onSelectTag,
  onSelectNote,
  onRequestNewNote,
  onRequestNewFolder,
  onRequestDelete,
  onTogglePin,
  onSelectVaultFolder,
  onRevealVault,
}) => {
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({
    Projeler: true,
  });

  const allFiles = useMemo(() => flattenFiles(tree), [tree]);
  const pinnedFiles = useMemo(() => allFiles.filter((f) => f.pinned), [allFiles]);
  const allTags = useMemo(() => collectAllTags(tree), [tree]);
  const filteredTree = useMemo(
    () => filterVaultTree(tree, searchQuery, activeTag),
    [tree, searchQuery, activeTag],
  );

  const toggleFolder = (folderPath: string) => {
    setExpandedFolders((prev) => ({ ...prev, [folderPath]: !(prev[folderPath] ?? true) }));
  };

  const renderNode = (node: VaultNode, depth: number) => {
    const paddingLeft = 10 + depth * 14;

    if (node.type === 'folder') {
      const isExpanded = searchQuery.trim().length > 0 || activeTag !== null ? true : (expandedFolders[node.path] ?? true);
      const count = flattenFiles(node.children ?? []).length;

      return (
        <div key={node.path}>
          <div
            style={{ paddingLeft }}
            className="group flex h-8 items-center justify-between pr-2 text-sm text-[#43403B] transition-colors hover:bg-[#EAE7DF] dark:text-[#C7C3BA] dark:hover:bg-[#1E2128]"
          >
            <button
              type="button"
              onClick={() => toggleFolder(node.path)}
              aria-expanded={isExpanded}
              className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
            >
              {isExpanded ? (
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#8A857D]" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#8A857D]" />
              )}
              {isExpanded ? (
                <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#8A857D]" />
              ) : (
                <Folder className="h-3.5 w-3.5 shrink-0 text-[#8A857D]" />
              )}
              <span className="truncate font-medium">{node.name}</span>
              <span className="font-code ml-1 text-[11px] tabular-nums text-[#8A857D] dark:text-[#6E6B64]">
                {count}
              </span>
            </button>

            <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
              <button
                type="button"
                onClick={() => onRequestNewNote(node.path)}
                aria-label={`${node.name} klasöründe yeni not oluştur`}
                title="Bu klasörde yeni not"
                className="flex h-6 w-6 items-center justify-center rounded text-[#5C5852] hover:bg-[#DDD9CE] hover:text-[#1A1918] dark:text-[#A39F96] dark:hover:bg-[#2A2E38] dark:hover:text-[#ECEAE4]"
              >
                <FilePlus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onRequestDelete(node)}
                aria-label={`Klasörü sil: ${node.name}`}
                title="Klasörü sil"
                className="flex h-6 w-6 items-center justify-center rounded text-[#5C5852] hover:bg-red-100 hover:text-red-700 dark:text-[#A39F96] dark:hover:bg-red-950/60 dark:hover:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {isExpanded && node.children && node.children.length > 0 && (
            <div>{node.children.map((child) => renderNode(child, depth + 1))}</div>
          )}
        </div>
      );
    }

    const isActive = node.path === activeNotePath;
    return (
      <div
        key={node.path}
        style={{ paddingLeft }}
        className={`group flex h-8 items-center justify-between pr-2 transition-colors ${
          isActive
            ? 'bg-[#E7E4DC] text-[#1A1918] dark:bg-[#232732] dark:text-[#F6F4EF]'
            : 'text-[#43403B] hover:bg-[#EAE7DF]/80 dark:text-[#B9B5AC] dark:hover:bg-[#1E2128]'
        }`}
      >
        <button
          type="button"
          onClick={() => onSelectNote(node.path)}
          aria-current={isActive ? 'page' : undefined}
          className="flex min-w-0 flex-1 items-center gap-2 text-left text-[13.5px]"
        >
          <FileText
            className={`h-3.5 w-3.5 shrink-0 ${
              isActive ? 'text-[#1D4ED8] dark:text-[#60A5FA]' : 'text-[#8A857D] dark:text-[#6E6B64]'
            }`}
          />
          <span className={`truncate ${isActive ? 'font-semibold' : 'font-normal'}`}>{node.title}</span>
        </button>

        <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <button
            type="button"
            onClick={() => onTogglePin(node.path)}
            aria-label={node.pinned ? `Sabitlemeyi kaldır: ${node.title}` : `Sabitle: ${node.title}`}
            title={node.pinned ? 'Sabitlemeyi kaldır' : 'Sabitle'}
            className={`flex h-6 w-6 items-center justify-center rounded hover:bg-[#DDD9CE] dark:hover:bg-[#2A2E38] ${
              node.pinned ? 'text-[#1D4ED8] dark:text-[#60A5FA]' : 'text-[#5C5852] dark:text-[#A39F96]'
            }`}
          >
            <Pin className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => onRequestDelete(node)}
            aria-label={`Notu sil: ${node.title}`}
            title="Notu sil"
            className="flex h-6 w-6 items-center justify-center rounded text-[#5C5852] hover:bg-red-100 hover:text-red-700 dark:text-[#A39F96] dark:hover:bg-red-950/60 dark:hover:text-red-400"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <aside
      aria-label="Dosya gezgini"
      className="flex h-full w-64 shrink-0 flex-col border-r border-[#E6E3DC] bg-[#F3F1EC] select-none dark:border-[#262932] dark:bg-[#181A1F]"
    >
      {/* Brand + Quick Create Actions */}
      <div
        className={`flex h-12 shrink-0 items-center justify-between border-b border-[#E6E3DC] px-3 dark:border-[#262932] ${
          isMacElectron ? 'pl-20' : ''
        }`}
      >
        <span className="text-sm font-bold tracking-tight text-[#1A1918] dark:text-[#F6F4EF]">
          Notis
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onRequestNewNote('')}
            aria-label="Yeni not oluştur"
            title="Yeni Markdown notu (Ctrl+N)"
            className="flex h-7 items-center gap-1 whitespace-nowrap rounded-md bg-[#1D4ED8] px-2.5 text-xs font-medium text-white transition-colors hover:bg-[#1E40AF] focus-visible:outline-2 focus-visible:outline-[#1D4ED8] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]"
          >
            <FilePlus className="h-3.5 w-3.5 shrink-0" />
            <span>Yeni Not</span>
          </button>
          <button
            type="button"
            onClick={() => onRequestNewFolder('')}
            aria-label="Yeni klasör oluştur"
            title="Yeni klasör (Ctrl+Shift+N)"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#DDD9CE] bg-[#FAF9F6] text-[#5C5852] transition-colors hover:text-[#1A1918] focus-visible:outline-2 focus-visible:outline-[#1D4ED8] dark:border-[#2C303C] dark:bg-[#121316] dark:text-[#A39F96] dark:hover:text-[#ECEAE4]"
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Live Full-Text Search Filter */}
      <div className="border-b border-[#E6E3DC] p-2.5 dark:border-[#262932]">
        <button
          type="button"
          onClick={onOpenHome}
          aria-current={isHomeView ? 'page' : undefined}
          className={`mb-2 flex h-8 w-full items-center gap-2 rounded-md px-2.5 text-left text-xs font-medium transition-colors ${
            isHomeView
              ? 'bg-[#E7E4DC] text-[#1A1918] dark:bg-[#232732] dark:text-[#F6F4EF]'
              : 'text-[#43403B] hover:bg-[#EAE7DF] hover:text-[#1A1918] dark:text-[#B9B5AC] dark:hover:bg-[#1E2128] dark:hover:text-[#F6F4EF]'
          }`}
        >
          <Home
            className={`h-3.5 w-3.5 shrink-0 ${
              isHomeView ? 'text-[#1D4ED8] dark:text-[#60A5FA]' : 'text-[#8A857D]'
            }`}
          />
          <span>Ana Ekran</span>
        </button>

        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#8A857D]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Notlarda ve içerikte ara…"
            aria-label="Notlarda ve içerikte ara"
            className="h-8 w-full rounded-md border border-[#E2DFD7] bg-[#FAF9F6] pr-7 pl-8 text-xs text-[#1A1918] placeholder-[#8A857D] outline-none transition-colors focus:border-[#1D4ED8] dark:border-[#2A2E38] dark:bg-[#121316] dark:text-[#ECEAE4] dark:placeholder-[#6E6B64] dark:focus:border-[#60A5FA]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Aramayı temizle"
              className="absolute right-2 text-[#8A857D] hover:text-[#1A1918] dark:hover:text-[#ECEAE4]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {activeTag && (
          <div className="mt-2 flex items-center justify-between text-xs text-[#5C5852] dark:text-[#A39F96]">
            <span>
              Etiket: <strong className="font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">#{activeTag}</strong>
            </span>
            <button
              type="button"
              onClick={() => onSelectTag(null)}
              className="underline decoration-[#8A857D]/40 underline-offset-2 hover:text-[#1A1918] dark:hover:text-[#ECEAE4]"
            >
              Temizle
            </button>
          </div>
        )}
      </div>

      {/* Scrollable Tree or Full-Text Search Results */}
      <nav aria-label="Not listesi" className="flex-1 overflow-y-auto py-2">
        {searchQuery.trim() ? (
          <div>
            <div className="flex items-center justify-between px-3 pb-1.5 text-[11px] font-semibold tracking-wide text-[#8A857D] dark:text-[#7D7A73]">
              <span>İçerik Arama Sonuçları</span>
              <span className="font-code tabular-nums">
                {searchingContent ? '…' : contentSearchHits.length}
              </span>
            </div>

            {searchingContent ? (
              <p className="px-3 py-4 text-xs text-[#8A857D] dark:text-[#7D7A73]">Aranıyor…</p>
            ) : contentSearchHits.length === 0 ? (
              <div className="px-3 py-6 text-center text-xs text-[#8A857D] dark:text-[#7D7A73]">
                <p>Not içeriklerinde eşleşme bulunamadı.</p>
              </div>
            ) : (
              <div className="space-y-0.5">
                {contentSearchHits.map((hit) => {
                  const isActive = !isHomeView && hit.path === activeNotePath;
                  return (
                    <button
                      key={hit.path}
                      type="button"
                      onClick={() => onSelectNote(hit.path, searchQuery.trim())}
                      className={`block w-full px-3 py-2 text-left transition-colors ${
                        isActive
                          ? 'bg-[#E7E4DC] dark:bg-[#232732]'
                          : 'hover:bg-[#EAE7DF]/80 dark:hover:bg-[#1E2128]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold text-[#1A1918] dark:text-[#F6F4EF]">
                          {hit.title}
                        </span>
                        <span className="font-code shrink-0 text-[10px] tabular-nums text-[#8A857D] dark:text-[#6E6B64]">
                          {hit.matches} eşleşme
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-[#5C5852] dark:text-[#A39F96]">
                        {hit.snippet}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Pinned Notes */}
            {pinnedFiles.length > 0 && !activeTag && (
              <div className="mb-3">
                <div className="flex items-center justify-between px-3 pb-1 text-[11px] font-semibold tracking-wide text-[#8A857D] dark:text-[#7D7A73]">
                  <span>Sabitlenenler</span>
                  <span className="font-code tabular-nums">{pinnedFiles.length}</span>
                </div>
                {pinnedFiles.map((file) => {
                  const isActive = !isHomeView && file.path === activeNotePath;
                  return (
                    <button
                      key={`pin-${file.path}`}
                      type="button"
                      onClick={() => onSelectNote(file.path)}
                      className={`flex h-8 w-full items-center gap-2 px-3 text-left text-[13.5px] transition-colors ${
                        isActive
                          ? 'bg-[#E7E4DC] font-semibold text-[#1A1918] dark:bg-[#232732] dark:text-[#F6F4EF]'
                          : 'text-[#43403B] hover:bg-[#EAE7DF]/80 dark:text-[#B9B5AC] dark:hover:bg-[#1E2128]'
                      }`}
                    >
                      <Pin className="h-3 w-3 shrink-0 text-[#1D4ED8] dark:text-[#60A5FA]" />
                      <span className="truncate">{file.title}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Vault Files & Folders */}
            <div className="flex items-center justify-between px-3 pb-1 text-[11px] font-semibold tracking-wide text-[#8A857D] dark:text-[#7D7A73]">
              <span>Dosyalar</span>
              <span className="font-code tabular-nums">{allFiles.length} .md</span>
            </div>

            {filteredTree.length === 0 ? (
              <div className="px-3 py-6 text-center text-xs text-[#8A857D] dark:text-[#7D7A73]">
                <p>Eşleşen Markdown notu bulunamadı.</p>
                {activeTag && (
                  <button
                    type="button"
                    onClick={() => onSelectTag(null)}
                    className="mt-2 font-medium text-[#1D4ED8] hover:underline dark:text-[#60A5FA]"
                  >
                    Filtreleri sıfırla
                  </button>
                )}
              </div>
            ) : (
              <div>{filteredTree.map((node) => renderNode(node, 0))}</div>
            )}
          </>
        )}

        {/* Tags index (unboxed editorial typography, zero pills) */}
        {allTags.length > 0 && (
          <div className="mt-5 border-t border-[#E6E3DC] px-3 pt-3 dark:border-[#262932]">
            <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-[#8A857D] dark:text-[#7D7A73]">
              Etiketler
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-xs">
              {allTags.slice(0, 14).map(({ tag, count }) => {
                const selected = activeTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => onSelectTag(selected ? null : tag)}
                    aria-label={`Etiket filtrele: #${tag} (${count})`}
                    className={`inline-flex items-baseline gap-1 transition-colors ${
                      selected
                        ? 'font-semibold text-[#1D4ED8] underline underline-offset-2 dark:text-[#60A5FA]'
                        : 'text-[#5C5852] hover:text-[#1A1918] dark:text-[#A39F96] dark:hover:text-[#ECEAE4]'
                    }`}
                  >
                    <span>#{tag}</span>
                    <span className="font-code text-[10px] tabular-nums text-[#8A857D] opacity-75 dark:text-[#6E6B64]">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </nav>

      {/* Local Vault Directory Footer */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[#E6E3DC] px-3 py-2 text-xs text-[#5C5852] dark:border-[#262932] dark:text-[#A39F96]">
        <button
          type="button"
          onClick={vaultInfo?.runtime === 'electron' ? onSelectVaultFolder : onRevealVault}
          title={vaultInfo?.vaultPath ?? 'Yerel Kasa'}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left transition-colors hover:text-[#1A1918] dark:hover:text-[#ECEAE4]"
        >
          <HardDrive className="h-3.5 w-3.5 shrink-0 text-[#8A857D]" />
          <span className="truncate font-medium">{vaultInfo?.vaultName ?? 'NotisVault'}</span>
        </button>
        {vaultInfo?.runtime === 'electron' && (
          <button
            type="button"
            onClick={onSelectVaultFolder}
            className="shrink-0 whitespace-nowrap text-[11px] font-medium text-[#1D4ED8] hover:underline dark:text-[#60A5FA]"
          >
            Değiştir
          </button>
        )}
      </div>
    </aside>
  );
};
