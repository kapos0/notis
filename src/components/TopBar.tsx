import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Columns2,
  Copy,
  Download,
  FileCode,
  FileSearch,
  FileText,
  Maximize2,
  Minimize2,
  Moon,
  PanelLeft,
  PanelRight,
  PenLine,
  Pin,
  RefreshCw,
  Search,
  Sun,
} from 'lucide-react';
import type { NoteDocument, ThemeMode, VaultFileMeta, ViewMode } from '../types/notis';
import { getFileExtension } from '../utils/vaultTree';
import { NotisLogo } from './NotisLogo';

interface TopBarProps {
  activeNote: NoteDocument | null;
  activeMedia?: VaultFileMeta | null;
  isHomeView: boolean;
  vaultName: string;
  viewMode: ViewMode;
  leftSidebarOpen: boolean;
  rightSidebarOpen: boolean;
  focusMode: boolean;
  inNoteSearchOpen: boolean;
  theme: ThemeMode;
  saveState: 'saved' | 'saving' | 'dirty';
  refreshing: boolean;
  exporting: boolean;
  isMacElectron: boolean;
  onOpenHome: () => void;
  onRefreshVault: () => void;
  onManualSave: () => void;
  onChangeViewMode: (mode: ViewMode) => void;
  onToggleLeftSidebar: () => void;
  onToggleRightSidebar: () => void;
  onToggleFocusMode: () => void;
  onToggleInNoteSearch: () => void;
  onToggleTheme: () => void;
  onTogglePin: () => void;
  onRenameActiveNote: (newTitle: string) => Promise<void>;
  onExportPdf: () => void;
  onExportHtml: () => void;
  onCopyMarkdown: () => void;
  onOpenCommandPalette: () => void;
}

export const TopBar: React.FC<TopBarProps> = React.memo(({
  activeNote,
  activeMedia = null,
  isHomeView,
  vaultName,
  viewMode,
  leftSidebarOpen,
  rightSidebarOpen,
  focusMode,
  inNoteSearchOpen,
  theme,
  saveState,
  refreshing,
  exporting,
  isMacElectron,
  onOpenHome,
  onRefreshVault,
  onManualSave,
  onChangeViewMode,
  onToggleLeftSidebar,
  onToggleRightSidebar,
  onToggleFocusMode,
  onToggleInNoteSearch,
  onToggleTheme,
  onTogglePin,
  onRenameActiveNote,
  onExportPdf,
  onExportHtml,
  onCopyMarkdown,
  onOpenCommandPalette,
}) => {
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  const currentItem = activeNote ?? activeMedia;
  const isMediaView = Boolean(activeMedia && !activeNote);

  useEffect(() => {
    setEditingTitle(false);
    setExportMenuOpen(false);
  }, [currentItem?.path]);

  useEffect(() => {
    if (editingTitle) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editingTitle]);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const close = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportMenuOpen(false);
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [exportMenuOpen]);

  const startRename = () => {
    if (!currentItem) return;
    setDraftTitle(currentItem.title);
    setEditingTitle(true);
  };

  const commitRename = async () => {
    setEditingTitle(false);
    const trimmed = draftTitle.trim();
    if (!currentItem || !trimmed || trimmed === currentItem.title) return;
    await onRenameActiveNote(trimmed);
  };

  const folderBreadcrumb = currentItem
    ? currentItem.path.includes('/')
      ? currentItem.path.slice(0, currentItem.path.lastIndexOf('/'))
      : vaultName
    : vaultName;

  const activeExtension = currentItem ? getFileExtension(currentItem.name) || '.md' : '.md';

  const saveDotColor =
    saveState === 'saving'
      ? 'bg-amber-400 animate-pulse'
      : saveState === 'dirty'
        ? 'bg-[#1D4ED8] dark:bg-[#60A5FA]'
        : 'bg-emerald-500/80';

  const saveTitle =
    saveState === 'saving'
      ? 'Kaydediliyor…'
      : saveState === 'dirty'
        ? 'Kaydedilmemiş değişiklikler var — kaydetmek için tıklayın (Ctrl+S)'
        : 'Tüm değişiklikler kaydedildi (Ctrl+S)';

  return (
    <header
      className={`@container flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[#E6E3DC] bg-[#FAF9F6] px-2.5 transition-colors dark:border-[#262932] dark:bg-[#121316] ${
        isMacElectron ? 'app-drag-region' : ''
      } ${isMacElectron && !leftSidebarOpen ? 'pl-20' : ''}`}
    >
      {/* Left: Modular Left Sidebar Toggle + Document Breadcrumb */}
      <div className="app-no-drag flex min-w-0 flex-1 items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleLeftSidebar}
          aria-label={leftSidebarOpen ? 'Sol paneli gizle' : 'Sol paneli göster'}
          aria-pressed={leftSidebarOpen}
          title="Sol paneli aç / kapat (Ctrl+\)"
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
            leftSidebarOpen
              ? 'bg-[#ECE9E2] text-[#1A1918] dark:bg-[#21242C] dark:text-[#ECEAE4]'
              : 'text-[#5C5852] hover:bg-[#ECE9E2]/70 hover:text-[#1A1918] dark:text-[#A39F96] dark:hover:bg-[#1E2128] dark:hover:text-[#ECEAE4]'
          }`}
        >
          <PanelLeft className="h-4 w-4" />
        </button>

        {!leftSidebarOpen && (
          <button
            type="button"
            onClick={onOpenHome}
            aria-label="Ana ekrana dön"
            className="flex items-center gap-1.5 whitespace-nowrap rounded-md px-1.5 py-1 text-sm font-bold tracking-tight text-[#1A1918] transition-colors hover:bg-[#ECE9E2] dark:text-[#F6F4EF] dark:hover:bg-[#1E2128]"
          >
            <NotisLogo className="h-4 w-4 shrink-0" />
            <span>Notis</span>
          </button>
        )}

        <div className="flex min-w-0 flex-1 items-center gap-1 text-sm">
          {isHomeView ? (
            <span className="truncate text-sm font-semibold text-[#1A1918] dark:text-[#F6F4EF]">
              Ana Ekran
            </span>
          ) : (
            <>
              <span className="hidden max-w-[120px] shrink-0 truncate text-xs text-[#8A857D] @4xl:inline dark:text-[#7D7A73]">
                {folderBreadcrumb}
              </span>
              {currentItem && (
                <>
                  <span
                    className="hidden shrink-0 text-xs text-[#C4BFB5] @4xl:inline dark:text-[#3A3E4B]"
                    aria-hidden="true"
                  >
                    /
                  </span>
                  {editingTitle ? (
                    <input
                      ref={inputRef}
                      type="text"
                      value={draftTitle}
                      aria-label="Dosya adını düzenle"
                      onChange={(e) => setDraftTitle(e.target.value)}
                      onBlur={() => void commitRename()}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void commitRename();
                        if (e.key === 'Escape') setEditingTitle(false);
                      }}
                      className="h-7 w-48 max-w-full rounded-md border border-[#1D4ED8] bg-white px-2 text-sm font-medium text-[#1A1918] outline-none dark:border-[#60A5FA] dark:bg-[#181A1F] dark:text-[#ECEAE4]"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={startRename}
                      title={`${currentItem.title}${activeExtension} — Yeniden adlandırmak için tıklayın`}
                      className="min-w-0 truncate rounded-md px-1.5 py-0.5 text-left text-sm font-semibold text-[#1A1918] transition-colors hover:bg-[#ECE9E2] dark:text-[#ECEAE4] dark:hover:bg-[#1E2128]"
                    >
                      {currentItem.title}
                      <span className="font-code ml-0.5 hidden text-xs font-normal text-[#8A857D] @3xl:inline dark:text-[#7D7A73]">
                        {activeExtension}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onTogglePin}
                    aria-label={currentItem.pinned ? 'Sabitlemeyi kaldır' : 'Üste sabitle'}
                    aria-pressed={currentItem.pinned}
                    title={currentItem.pinned ? 'Sabitlemeyi kaldır' : 'Üste sabitle'}
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors ${
                      currentItem.pinned
                        ? 'text-[#1D4ED8] dark:text-[#60A5FA]'
                        : 'text-[#8A857D] hover:bg-[#ECE9E2] hover:text-[#1A1918] dark:text-[#7D7A73] dark:hover:bg-[#1E2128] dark:hover:text-[#ECEAE4]'
                    }`}
                  >
                    <Pin className="h-3.5 w-3.5" />
                  </button>

                  {!isMediaView && (
                    <button
                      type="button"
                      onClick={onManualSave}
                      title={saveTitle}
                      aria-label={saveTitle}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] text-[#8A857D] transition-colors hover:bg-[#ECE9E2]/80 dark:text-[#7D7A73] dark:hover:bg-[#1E2128]"
                    >
                      <span className={`h-2 w-2 rounded-full ${saveDotColor}`} />
                    </button>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>

      {/* Center: Write / Split / Read Mode Switcher */}
      {!isHomeView && !isMediaView && (
        <div
          role="tablist"
          aria-label="Görünüm modu"
          className="app-no-drag flex shrink-0 items-center gap-0.5 rounded-lg border border-[#E6E3DC] bg-[#F3F1EC] p-0.5 dark:border-[#262932] dark:bg-[#181A1F]"
        >
          {(
            [
              { id: 'write', label: 'Yazma', icon: PenLine, shortcut: 'Ctrl+1' },
              { id: 'split', label: 'Bölünmüş', icon: Columns2, shortcut: 'Ctrl+2' },
              { id: 'read', label: 'Okuyucu', icon: BookOpen, shortcut: 'Ctrl+3' },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = viewMode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeViewMode(item.id)}
                title={`${item.label} modu (${item.shortcut})`}
                className={`flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-xs font-medium transition-all focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
                  active
                    ? 'bg-white text-[#1A1918] shadow-xs dark:bg-[#262932] dark:text-[#F6F4EF]'
                    : 'text-[#5C5852] hover:text-[#1A1918] dark:text-[#A39F96] dark:hover:text-[#ECEAE4]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Right: Refresh, Export, In-Note Search, Command Palette, Focus Mode, Theme, Inspector Toggle */}
      <div className="app-no-drag flex shrink-0 items-center justify-end gap-1">
        <button
          type="button"
          onClick={onRefreshVault}
          disabled={refreshing}
          aria-label="Kasayı ve notları yenile"
          title="Kasayı ve notları yenile (Ctrl+R)"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#5C5852] transition-colors hover:bg-[#ECE9E2] hover:text-[#1A1918] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-[#1D4ED8] dark:text-[#A39F96] dark:hover:bg-[#1E2128] dark:hover:text-[#ECEAE4]"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin text-[#1D4ED8] dark:text-[#60A5FA]' : ''}`} />
        </button>

        {!isHomeView && activeNote && (
          <div ref={exportMenuRef} className="relative">
            <button
              type="button"
              disabled={exporting}
              onClick={() => setExportMenuOpen((open) => !open)}
              aria-haspopup="menu"
              aria-expanded={exportMenuOpen}
              aria-label="Notu dışa aktar"
              title="Dışa aktar (PDF / HTML / Kopyala)"
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition-colors disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
                exportMenuOpen
                  ? 'bg-[#ECE9E2] text-[#1D4ED8] dark:bg-[#21242C] dark:text-[#60A5FA]'
                  : 'text-[#5C5852] hover:bg-[#ECE9E2] hover:text-[#1A1918] dark:text-[#A39F96] dark:hover:bg-[#1E2128] dark:hover:text-[#ECEAE4]'
              }`}
            >
              <Download className="h-4 w-4" />
            </button>

            {exportMenuOpen && (
              <div
                role="menu"
                className="animate-notis-modal absolute top-10 right-0 z-40 w-48 overflow-hidden rounded-xl border border-[#DDD9CE] bg-[#FAF9F6] py-1 shadow-xl dark:border-[#2C303C] dark:bg-[#1B1E26]"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setExportMenuOpen(false);
                    onExportPdf();
                  }}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#1A1918] transition-colors hover:bg-[#ECE9E2] dark:text-[#ECEAE4] dark:hover:bg-[#262A36]"
                >
                  <FileText className="h-3.5 w-3.5 text-[#1D4ED8] dark:text-[#60A5FA]" />
                  <span>PDF Olarak Dışa Aktar</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setExportMenuOpen(false);
                    onExportHtml();
                  }}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#1A1918] transition-colors hover:bg-[#ECE9E2] dark:text-[#ECEAE4] dark:hover:bg-[#262A36]"
                >
                  <FileCode className="h-3.5 w-3.5 text-[#1D4ED8] dark:text-[#60A5FA]" />
                  <span>HTML Olarak Dışa Aktar</span>
                </button>
                <div className="my-1 border-t border-[#E6E3DC] dark:border-[#282C38]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setExportMenuOpen(false);
                    onCopyMarkdown();
                  }}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#1A1918] transition-colors hover:bg-[#ECE9E2] dark:text-[#ECEAE4] dark:hover:bg-[#262A36]"
                >
                  <Copy className="h-3.5 w-3.5 text-[#8A857D]" />
                  <span>Tüm Metni Kopyala</span>
                </button>
              </div>
            )}
          </div>
        )}

        {!isHomeView && activeNote && (
          <button
            type="button"
            onClick={onToggleInNoteSearch}
            aria-label="Not içinde ara"
            aria-pressed={inNoteSearchOpen}
            title="Not içinde ara (Ctrl+F)"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
              inNoteSearchOpen
                ? 'bg-[#ECE9E2] text-[#1D4ED8] dark:bg-[#21242C] dark:text-[#60A5FA]'
                : 'text-[#5C5852] hover:bg-[#ECE9E2] hover:text-[#1A1918] dark:text-[#A39F96] dark:hover:bg-[#1E2128] dark:hover:text-[#ECEAE4]'
            }`}
          >
            <FileSearch className="h-4 w-4" />
          </button>
        )}

        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Hızlı arama ve komut paleti"
          title="Hızlı arama ve komutlar (Ctrl+K)"
          className="flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-xs text-[#5C5852] transition-colors hover:bg-[#ECE9E2] hover:text-[#1A1918] focus-visible:outline-2 focus-visible:outline-[#1D4ED8] dark:text-[#A39F96] dark:hover:bg-[#1E2128] dark:hover:text-[#ECEAE4]"
        >
          <Search className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden @4xl:inline">Komutlar</span>
          <kbd className="font-code hidden rounded border border-[#E2DFD7] bg-[#F3F1EC] px-1 py-0.2 text-[10px] text-[#8A857D] @4xl:inline dark:border-[#2A2E38] dark:bg-[#181A1F] dark:text-[#6E6B64]">
            {isMacElectron ? '⌘K' : 'Ctrl+K'}
          </kbd>
        </button>

        {!isHomeView && (
          <button
            type="button"
            onClick={onToggleFocusMode}
            aria-label={focusMode ? 'Odak modundan çık' : 'Odak moduna geç'}
            aria-pressed={focusMode}
            title="Odak modu (Ctrl+Shift+F)"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
              focusMode
                ? 'bg-[#1D4ED8] text-white dark:bg-[#2563EB]'
                : 'text-[#5C5852] hover:bg-[#ECE9E2] hover:text-[#1A1918] dark:text-[#A39F96] dark:hover:bg-[#1E2128] dark:hover:text-[#ECEAE4]'
            }`}
          >
            {focusMode ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        )}

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç'}
          title={theme === 'dark' ? 'Açık tema' : 'Koyu tema'}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#5C5852] transition-colors hover:bg-[#ECE9E2] hover:text-[#1A1918] focus-visible:outline-2 focus-visible:outline-[#1D4ED8] dark:text-[#A39F96] dark:hover:bg-[#1E2128] dark:hover:text-[#ECEAE4]"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        {!isHomeView && !isMediaView && (
          <button
            type="button"
            onClick={onToggleRightSidebar}
            aria-label={rightSidebarOpen ? 'Sağ bilgi panelini gizle' : 'Sağ bilgi panelini göster'}
            aria-pressed={rightSidebarOpen}
            title="İçindekiler ve belge bilgisi (Ctrl+Shift+I)"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
              rightSidebarOpen
                ? 'bg-[#ECE9E2] text-[#1A1918] dark:bg-[#21242C] dark:text-[#ECEAE4]'
                : 'text-[#5C5852] hover:bg-[#ECE9E2]/70 hover:text-[#1A1918] dark:text-[#A39F96] dark:hover:bg-[#1E2128] dark:hover:text-[#ECEAE4]'
            }`}
          >
            <PanelRight className="h-4 w-4" />
          </button>
        )}
      </div>
    </header>
  );
});
