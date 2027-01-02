import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  FilePlus,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Home,
  Image as ImageIcon,
  Pencil,
  Pin,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Usb,
  X,
} from 'lucide-react';
import type { SearchHit, VaultInfo, VaultNode } from '../types/notis';
import {
  filterVaultTree,
  flattenFiles,
  getFileExtension,
  getVaultFileKind,
  summarizeVaultStats,
} from '../utils/vaultTree';
import { NotisLogo } from './NotisLogo';

interface LeftSidebarProps {
  width: number;
  vaultInfo: VaultInfo | null;
  tree: VaultNode[];
  activeNotePath: string | null;
  isHomeView: boolean;
  searchQuery: string;
  contentSearchHits: SearchHit[];
  searchingContent: boolean;
  isMacElectron: boolean;
  refreshing: boolean;
  onOpenHome: () => void;
  onRefreshVault: () => void;
  onSearchChange: (q: string) => void;
  onSelectNote: (relativePath: string, highlightTerm?: string) => void;
  onRequestNewNote: (folderPath: string) => void;
  onRequestNewFolder: (parentPath: string) => void;
  onRequestRename: (node: VaultNode) => void;
  onRequestDuplicate: (node: VaultNode) => void;
  onMoveEntry: (sourcePath: string, targetFolder: string) => void;
  onRequestDelete: (node: VaultNode) => void;
  onTogglePin: (relativePath: string) => void;
  onSelectVaultFolder: () => void;
  onResetPortableVault: () => void;
  onRevealEntry: (relativePath?: string) => void;
}

interface ContextMenuState {
  x: number;
  y: number;
  node: VaultNode;
}

const DRAG_MIME = 'application/x-notis-entry';

export const LeftSidebar: React.FC<LeftSidebarProps> = React.memo(({
  width,
  vaultInfo,
  tree,
  activeNotePath,
  isHomeView,
  searchQuery,
  contentSearchHits,
  searchingContent,
  isMacElectron,
  refreshing,
  onOpenHome,
  onRefreshVault,
  onSearchChange,
  onSelectNote,
  onRequestNewNote,
  onRequestNewFolder,
  onRequestRename,
  onRequestDuplicate,
  onMoveEntry,
  onRequestDelete,
  onTogglePin,
  onSelectVaultFolder,
  onResetPortableVault,
  onRevealEntry,
}) => {
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({
    Projeler: true,
  });
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('click', close);
    window.addEventListener('contextmenu', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('contextmenu', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [contextMenu]);

  const allFiles = useMemo(() => flattenFiles(tree), [tree]);
  const vaultStats = useMemo(() => summarizeVaultStats(tree), [tree]);
  const pinnedFiles = useMemo(() => allFiles.filter((f) => f.pinned), [allFiles]);
  const filteredTree = useMemo(() => filterVaultTree(tree, searchQuery), [tree, searchQuery]);

  const toggleFolder = (folderPath: string) => {
    setExpandedFolders((prev) => ({ ...prev, [folderPath]: !(prev[folderPath] ?? true) }));
  };

  const openContextMenu = (e: React.MouseEvent, node: VaultNode) => {
    e.preventDefault();
    e.stopPropagation();
    const menuWidth = 196;
    const menuHeight = node.type === 'folder' ? 196 : 204;
    const x = Math.min(e.clientX, window.innerWidth - menuWidth - 8);
    const y = Math.min(e.clientY, window.innerHeight - menuHeight - 8);
    setContextMenu({ x: Math.max(8, x), y: Math.max(8, y), node });
  };

  const handleDragStart = (e: React.DragEvent, node: VaultNode) => {
    e.dataTransfer.setData(DRAG_MIME, node.path);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOverTarget = (e: React.DragEvent, targetFolder: string) => {
    if (!e.dataTransfer.types.includes(DRAG_MIME)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverTarget !== targetFolder) {
      setDragOverTarget(targetFolder);
    }
  };

  const handleDropOnTarget = (e: React.DragEvent, targetFolder: string) => {
    const sourcePath = e.dataTransfer.getData(DRAG_MIME);
    setDragOverTarget(null);
    if (!sourcePath) return;
    e.preventDefault();
    e.stopPropagation();
    if (sourcePath === targetFolder || targetFolder.startsWith(`${sourcePath}/`)) return;
    onMoveEntry(sourcePath, targetFolder);
  };

  const renderNode = (node: VaultNode, depth: number) => {
    const paddingLeft = 10 + depth * 14;

    if (node.type === 'folder') {
      const isExpanded = searchQuery.trim().length > 0 ? true : (expandedFolders[node.path] ?? true);
      const count = flattenFiles(node.children ?? []).length;
      const isDropTarget = dragOverTarget === node.path;

      return (
        <div key={node.path}>
          <div
            draggable
            onDragStart={(e) => handleDragStart(e, node)}
            onDragOver={(e) => handleDragOverTarget(e, node.path)}
            onDragLeave={() => {
              if (dragOverTarget === node.path) setDragOverTarget(null);
            }}
            onDrop={(e) => handleDropOnTarget(e, node.path)}
            onContextMenu={(e) => openContextMenu(e, node)}
            style={{ paddingLeft }}
            className={`group relative flex h-8 items-center justify-between pr-2 text-sm transition-colors ${
              isDropTarget
                ? 'bg-[#1D4ED8]/12 text-[#1D4ED8] ring-1 ring-inset ring-[#1D4ED8]/40 dark:bg-[#60A5FA]/15 dark:text-[#93C5FD]'
                : 'text-[#43403B] hover:bg-[#EAE7DF] dark:text-[#C7C3BA] dark:hover:bg-[#1E2128]'
            }`}
          >
            {depth > 0 && (
              <span
                aria-hidden="true"
                style={{ left: `${paddingLeft - 9}px` }}
                className="pointer-events-none absolute inset-y-0 w-px bg-[#E3DFD7] dark:bg-[#252832]"
              />
            )}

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
                <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#B8925A] dark:text-[#C6A269]" />
              ) : (
                <Folder className="h-3.5 w-3.5 shrink-0 text-[#B8925A] dark:text-[#C6A269]" />
              )}
              <span className="truncate font-medium">{node.name}</span>
              <span className="font-code ml-1 text-[10.5px] tabular-nums text-[#8A857D] dark:text-[#6E6B64]">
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
                onClick={() => onRequestNewFolder(node.path)}
                aria-label={`${node.name} içinde yeni alt klasör oluştur`}
                title="Alt klasör oluştur"
                className="flex h-6 w-6 items-center justify-center rounded text-[#5C5852] hover:bg-[#DDD9CE] hover:text-[#1A1918] dark:text-[#A39F96] dark:hover:bg-[#2A2E38] dark:hover:text-[#ECEAE4]"
              >
                <FolderPlus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onRequestRename(node)}
                aria-label={`Klasörü yeniden adlandır: ${node.name}`}
                title="Yeniden adlandır"
                className="flex h-6 w-6 items-center justify-center rounded text-[#5C5852] hover:bg-[#DDD9CE] hover:text-[#1A1918] dark:text-[#A39F96] dark:hover:bg-[#2A2E38] dark:hover:text-[#ECEAE4]"
              >
                <Pencil className="h-3 w-3" />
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

    const isActive = !isHomeView && node.path === activeNotePath;
    const fileKind = node.fileKind ?? getVaultFileKind(node.name);
    const ext = getFileExtension(node.name);
    const isTxt = fileKind === 'text';
    const isImg = fileKind === 'image';
    const isPdf = fileKind === 'pdf';
    return (
      <div
        key={node.path}
        draggable
        onDragStart={(e) => handleDragStart(e, node)}
        onContextMenu={(e) => openContextMenu(e, node)}
        style={{ paddingLeft }}
        className={`group relative flex h-8 items-center justify-between pr-2 transition-colors ${
          isActive
            ? 'bg-[#E7E4DC] text-[#1A1918] dark:bg-[#232732] dark:text-[#F6F4EF]'
            : 'text-[#43403B] hover:bg-[#EAE7DF]/80 dark:text-[#B9B5AC] dark:hover:bg-[#1E2128]'
        }`}
      >
        {depth > 0 && (
          <span
            aria-hidden="true"
            style={{ left: `${paddingLeft - 9}px` }}
            className="pointer-events-none absolute inset-y-0 w-px bg-[#E3DFD7] dark:bg-[#252832]"
          />
        )}
        {isActive && (
          <span
            aria-hidden="true"
            className="absolute top-1.5 bottom-1.5 left-0 w-[2.5px] rounded-r-full bg-[#1D4ED8] dark:bg-[#60A5FA]"
          />
        )}

        <button
          type="button"
          onClick={() => onSelectNote(node.path)}
          aria-current={isActive ? 'page' : undefined}
          className="flex min-w-0 flex-1 items-center gap-2 text-left text-[13.5px]"
        >
          {isImg ? (
            <ImageIcon
              className={`h-3.5 w-3.5 shrink-0 ${
                isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-emerald-600/80 dark:text-emerald-400/80'
              }`}
            />
          ) : (
            <FileText
              className={`h-3.5 w-3.5 shrink-0 ${
                isPdf
                  ? 'text-rose-600 dark:text-rose-400'
                  : isActive
                    ? 'text-[#1D4ED8] dark:text-[#60A5FA]'
                    : 'text-[#8A857D] dark:text-[#6E6B64]'
              }`}
            />
          )}
          <span className={`truncate ${isActive ? 'font-semibold' : 'font-normal'}`}>{node.title}</span>
          {isTxt && (
            <span className="font-code shrink-0 rounded bg-[#E6E3DC]/70 px-1 py-0.2 text-[9.5px] text-[#7D786F] dark:bg-[#262A35] dark:text-[#8E8A82]">
              .txt
            </span>
          )}
          {isImg && (
            <span className="font-code shrink-0 rounded bg-emerald-500/12 px-1 py-0.2 text-[9.5px] text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              {ext || '.img'}
            </span>
          )}
          {isPdf && (
            <span className="font-code shrink-0 rounded bg-rose-500/12 px-1 py-0.2 text-[9.5px] text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
              .pdf
            </span>
          )}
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
            onClick={() => onRequestRename(node)}
            aria-label={`Notu yeniden adlandır: ${node.title}`}
            title="Yeniden adlandır"
            className="flex h-6 w-6 items-center justify-center rounded text-[#5C5852] hover:bg-[#DDD9CE] hover:text-[#1A1918] dark:text-[#A39F96] dark:hover:bg-[#2A2E38] dark:hover:text-[#ECEAE4]"
          >
            <Pencil className="h-3 w-3" />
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
      data-testid="left-sidebar"
      style={{ width: `${width}px` }}
      className="flex h-full shrink-0 flex-col bg-[#F3F1EC] select-none dark:bg-[#181A1F]"
    >
      {/* Brand + Quick Create Actions */}
      <div
        className={`flex h-12 shrink-0 items-center justify-between border-b border-[#E6E3DC] px-3 dark:border-[#262932] ${
          isMacElectron ? 'pl-20' : ''
        }`}
      >
        <button
          type="button"
          onClick={onOpenHome}
          className="flex items-center gap-2 rounded-md py-0.5 pr-1.5 text-left transition-opacity hover:opacity-85"
        >
          <NotisLogo className="h-5 w-5 shrink-0 shadow-xs" />
          <span className="text-sm font-bold tracking-tight text-[#1A1918] dark:text-[#F6F4EF]">
            Notis
          </span>
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onRequestNewNote('')}
            aria-label="Yeni not oluştur"
            title="Yeni not oluştur (Ctrl+N)"
            className="flex h-7 items-center gap-1 whitespace-nowrap rounded-md bg-[#1D4ED8] px-2.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[#1E40AF] focus-visible:outline-2 focus-visible:outline-[#1D4ED8] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]"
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
      </div>

      {/* Scrollable Tree or Full-Text Search Results */}
      <nav
        aria-label="Not listesi"
        onDragOver={(e) => handleDragOverTarget(e, '')}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setDragOverTarget(null);
        }}
        onDrop={(e) => handleDropOnTarget(e, '')}
        className="flex-1 overflow-y-auto py-2"
      >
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
            {pinnedFiles.length > 0 && (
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
                      onContextMenu={(e) => openContextMenu(e, file)}
                      className={`relative flex h-8 w-full items-center gap-2 px-3 text-left text-[13.5px] transition-colors ${
                        isActive
                          ? 'bg-[#E7E4DC] font-semibold text-[#1A1918] dark:bg-[#232732] dark:text-[#F6F4EF]'
                          : 'text-[#43403B] hover:bg-[#EAE7DF]/80 dark:text-[#B9B5AC] dark:hover:bg-[#1E2128]'
                      }`}
                    >
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute top-1.5 bottom-1.5 left-0 w-[2.5px] rounded-r-full bg-[#1D4ED8] dark:bg-[#60A5FA]"
                        />
                      )}
                      <Pin className="h-3 w-3 shrink-0 text-[#1D4ED8] dark:text-[#60A5FA]" />
                      <span className="truncate">{file.title}</span>
                      {(file.fileKind ?? getVaultFileKind(file.name)) !== 'markdown' && (
                        <span className="font-code ml-auto shrink-0 text-[10px] text-[#8A857D] dark:text-[#7D7A73]">
                          {getFileExtension(file.name)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Vault Files & Folders (root drop zone header) */}
            <div
              onDragOver={(e) => handleDragOverTarget(e, '')}
              onDrop={(e) => handleDropOnTarget(e, '')}
              className={`flex items-center justify-between px-3 py-1 text-[11px] font-semibold tracking-wide transition-colors ${
                dragOverTarget === ''
                  ? 'bg-[#1D4ED8]/10 text-[#1D4ED8] dark:bg-[#60A5FA]/15 dark:text-[#93C5FD]'
                  : 'text-[#8A857D] dark:text-[#7D7A73]'
              }`}
            >
              <span>{dragOverTarget === '' ? 'Kök klasöre taşı' : 'Dosyalar'}</span>
              <div className="flex items-center gap-1.5">
                <span
                  title={`${vaultStats.markdownCount} md · ${vaultStats.textCount} txt · ${vaultStats.pdfCount} pdf · ${vaultStats.vaultImageCount} resim`}
                  className="font-code tabular-nums"
                >
                  {allFiles.length} dosya
                </span>
                <button
                  type="button"
                  onClick={onRefreshVault}
                  disabled={refreshing}
                  aria-label="Dosya listesini yenile"
                  title="Klasörü diskten yenile (Ctrl+R)"
                  className="flex h-5 w-5 items-center justify-center rounded text-[#8A857D] transition-colors hover:bg-[#EAE7DF] hover:text-[#1A1918] disabled:opacity-60 dark:text-[#7D7A73] dark:hover:bg-[#1E2128] dark:hover:text-[#ECEAE4]"
                >
                  <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin text-[#1D4ED8] dark:text-[#60A5FA]' : ''}`} />
                </button>
              </div>
            </div>

            {filteredTree.length === 0 ? (
              <div className="px-3 py-6 text-center text-xs text-[#8A857D] dark:text-[#7D7A73]">
                <p>Eşleşen dosya bulunamadı.</p>
              </div>
            ) : (
              <div>{filteredTree.map((node) => renderNode(node, 0))}</div>
            )}
          </>
        )}
      </nav>

      {/* Local / Portable Vault Directory Footer */}
      <div className="shrink-0 border-t border-[#E6E3DC] px-3 py-2 text-xs text-[#5C5852] dark:border-[#262932] dark:text-[#A39F96]">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onRevealEntry()}
            title={
              vaultInfo?.vaultPath
                ? `${vaultInfo.vaultPath} (Dosya yöneticisinde göster)`
                : 'Yerel Kasa'
            }
            className="flex min-w-0 flex-1 items-center gap-1.5 text-left transition-colors hover:text-[#1A1918] dark:hover:text-[#ECEAE4]"
          >
            {vaultInfo?.portable ? (
              <Usb className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <HardDrive className="h-3.5 w-3.5 shrink-0 text-[#8A857D]" />
            )}
            <span className="truncate font-medium">{vaultInfo?.vaultName ?? 'Notis'}</span>
          </button>

          <div className="flex shrink-0 items-center gap-1.5">
            {vaultInfo?.portable && !vaultInfo.usingDefaultPortableVault && (
              <button
                type="button"
                onClick={onResetPortableVault}
                title="Varsayılan taşınabilir kasaya dön"
                aria-label="Taşınabilir kasaya dön"
                className="flex h-5 w-5 items-center justify-center rounded text-emerald-600 transition-colors hover:bg-emerald-500/10 dark:text-emerald-400"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            )}
            <button
              type="button"
              onClick={onSelectVaultFolder}
              className="whitespace-nowrap text-[11px] font-medium text-[#1D4ED8] hover:underline dark:text-[#60A5FA]"
            >
              Değiştir
            </button>
          </div>
        </div>

        {vaultInfo?.portable && (
          <div className="mt-1 flex items-center gap-1 text-[10px] text-emerald-700 dark:text-emerald-400">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" />
            <span>Taşınabilir Mod (Portable)</span>
          </div>
        )}
      </div>

      {/* Custom Tree Context Menu */}
      {contextMenu && (
        <div
          role="menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
          className="animate-notis-modal fixed z-50 w-48 overflow-hidden rounded-xl border border-[#DDD9CE] bg-[#FAF9F6] py-1 shadow-xl dark:border-[#2C303C] dark:bg-[#1B1E26]"
        >
          {contextMenu.node.type === 'folder' ? (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const target = contextMenu.node;
                  setContextMenu(null);
                  onRequestNewNote(target.path);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-[#1A1918] hover:bg-[#ECE9E2] dark:text-[#ECEAE4] dark:hover:bg-[#262A36]"
              >
                <FilePlus className="h-3.5 w-3.5 text-[#8A857D]" />
                <span>Bu Klasörde Yeni Not</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const target = contextMenu.node;
                  setContextMenu(null);
                  onRequestNewFolder(target.path);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-[#1A1918] hover:bg-[#ECE9E2] dark:text-[#ECEAE4] dark:hover:bg-[#262A36]"
              >
                <FolderPlus className="h-3.5 w-3.5 text-[#8A857D]" />
                <span>Yeni Alt Klasör</span>
              </button>
              <div className="my-1 border-t border-[#E6E3DC] dark:border-[#282C38]" />
            </>
          ) : (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const target = contextMenu.node;
                  setContextMenu(null);
                  onTogglePin(target.path);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-[#1A1918] hover:bg-[#ECE9E2] dark:text-[#ECEAE4] dark:hover:bg-[#262A36]"
              >
                <Pin className="h-3.5 w-3.5 text-[#8A857D]" />
                <span>{contextMenu.node.pinned ? 'Sabitlemeyi Kaldır' : 'Üste Sabitle'}</span>
              </button>
              {(contextMenu.node.fileKind === 'markdown' ||
                contextMenu.node.fileKind === 'text' ||
                getVaultFileKind(contextMenu.node.name) === 'markdown' ||
                getVaultFileKind(contextMenu.node.name) === 'text') && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const target = contextMenu.node;
                    setContextMenu(null);
                    onRequestDuplicate(target);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-[#1A1918] hover:bg-[#ECE9E2] dark:text-[#ECEAE4] dark:hover:bg-[#262A36]"
                >
                  <Copy className="h-3.5 w-3.5 text-[#8A857D]" />
                  <span>Çoğalt</span>
                </button>
              )}
              <div className="my-1 border-t border-[#E6E3DC] dark:border-[#282C38]" />
            </>
          )}

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const target = contextMenu.node;
              setContextMenu(null);
              onRequestRename(target);
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-[#1A1918] hover:bg-[#ECE9E2] dark:text-[#ECEAE4] dark:hover:bg-[#262A36]"
          >
            <Pencil className="h-3.5 w-3.5 text-[#8A857D]" />
            <span>Yeniden Adlandır</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const target = contextMenu.node;
              setContextMenu(null);
              onRevealEntry(target.path);
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-[#1A1918] hover:bg-[#ECE9E2] dark:text-[#ECEAE4] dark:hover:bg-[#262A36]"
          >
            <FolderOpen className="h-3.5 w-3.5 text-[#8A857D]" />
            <span>Klasörde Göster</span>
          </button>

          <div className="my-1 border-t border-[#E6E3DC] dark:border-[#282C38]" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const target = contextMenu.node;
              setContextMenu(null);
              onRequestDelete(target);
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Çöp Kutusuna Taşı</span>
          </button>
        </div>
      )}
    </aside>
  );
});
