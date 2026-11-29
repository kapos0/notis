import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FilePlus2,
  FileStack,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  GitFork,
  HardDrive,
  Moon,
  PanelLeftClose,
  Pencil,
  Search,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type { VaultFileType, VaultItem } from '../types/vault';
import type { NoteTemplate } from '../utils/templateUtils';

interface SidebarProps {
  files: VaultItem[];
  folders: string[];
  activePath: string | null;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  typeFilter: 'all' | VaultFileType;
  onTypeFilterChange: (filter: 'all' | VaultFileType) => void;
  onSelectFile: (path: string) => void;
  onCreateFile: (
    name: string,
    type: VaultFileType,
    folder?: string,
    templateId?: string
  ) => Promise<void>;
  onCreateFolder: (folderPath: string) => Promise<void>;
  onRenameFile: (oldPath: string, newName: string) => Promise<void>;
  onDeleteFile: (path: string) => Promise<void>;
  templates: NoteTemplate[];
  onOpenTemplatesModal: (mode?: 'browse' | 'create') => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenVaultModal: () => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

type CreationMode =
  | { kind: 'markdown'; folder: string }
  | { kind: 'mindmap'; folder: string }
  | { kind: 'folder'; folder: string }
  | null;

export const Sidebar: React.FC<SidebarProps> = React.memo(({
  files,
  folders,
  activePath,
  searchQuery,
  onSearchChange,
  typeFilter,
  onTypeFilterChange,
  onSelectFile,
  onCreateFile,
  onCreateFolder,
  onRenameFile,
  onDeleteFile,
  templates,
  onOpenTemplatesModal,
  theme,
  onToggleTheme,
  onOpenVaultModal,
  isCollapsed,
  onToggleCollapse,
  isOpenMobile,
  onCloseMobile,
}) => {
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({
    Notlar: true,
    'Zihin Haritaları': true,
    Şablonlar: false,
  });
  const [creationMode, setCreationMode] = useState<CreationMode>(null);
  const [draftName, setDraftName] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    templates[0]?.id || 'builtin:blank'
  );
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeletePath, setConfirmDeletePath] = useState<string | null>(null);

  const filteredFiles = useMemo(() => {
    if (typeFilter === 'all') return files;
    return files.filter((file) => file.type === typeFilter);
  }, [files, typeFilter]);

  const counts = useMemo(() => {
    const md = files.filter((f) => f.type === 'markdown').length;
    const mm = files.filter((f) => f.type === 'mindmap').length;
    return { md, mm };
  }, [files]);

  const rootFiles = useMemo(
    () => filteredFiles.filter((f) => !f.folder),
    [filteredFiles]
  );

  const topLevelFolders = useMemo(() => {
    const set = new Set<string>();
    folders.forEach((f) => {
      const top = f.split('/')[0];
      if (top) set.add(top);
    });
    filteredFiles.forEach((f) => {
      if (f.folder) set.add(f.folder.split('/')[0]);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'tr'));
  }, [folders, filteredFiles]);

  const toggleFolder = (folder: string) => {
    setExpandedFolders((prev) => ({ ...prev, [folder]: !(prev[folder] ?? true) }));
  };

  const handleStartCreate = (kind: 'markdown' | 'mindmap' | 'folder', folder = '') => {
    setCreationMode({ kind, folder });
    setDraftName('');
    setSelectedTemplateId(templates[0]?.id || 'builtin:blank');
    if (folder) {
      setExpandedFolders((prev) => ({ ...prev, [folder]: true }));
    }
  };

  const handleSubmitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creationMode) return;
    const trimmed = draftName.trim();
    if (!trimmed) return;
    if (creationMode.kind === 'folder') {
      const fullFolder = creationMode.folder
        ? `${creationMode.folder}/${trimmed}`
        : trimmed;
      await onCreateFolder(fullFolder);
      setExpandedFolders((prev) => ({ ...prev, [fullFolder]: true }));
    } else {
      await onCreateFile(
        trimmed,
        creationMode.kind,
        creationMode.folder,
        creationMode.kind === 'markdown' ? selectedTemplateId : undefined
      );
    }
    setCreationMode(null);
    setDraftName('');
  };

  const handleStartRename = (file: VaultItem) => {
    setRenamingPath(file.path);
    setRenameDraft(file.name);
    setConfirmDeletePath(null);
  };

  const handleSubmitRename = async (e: React.FormEvent, oldPath: string) => {
    e.preventDefault();
    const trimmed = renameDraft.trim();
    if (trimmed) {
      await onRenameFile(oldPath, trimmed);
    }
    setRenamingPath(null);
  };

  const renderFileRow = (file: VaultItem, nested = false) => {
    const isActive = activePath === file.path;
    const isRenaming = renamingPath === file.path;
    const isConfirmingDelete = confirmDeletePath === file.path;

    if (isRenaming) {
      return (
        <form
          key={file.path}
          onSubmit={(e) => handleSubmitRename(e, file.path)}
          className={`flex items-center gap-1.5 py-1 ${nested ? 'pl-6 pr-2' : 'px-2'}`}
        >
          <input
            type="text"
            autoFocus
            aria-label={`${file.name} yeni adı`}
            value={renameDraft}
            onChange={(e) => setRenameDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setRenamingPath(null);
            }}
            className="w-full min-w-0 rounded-md border border-indigo-500/60 bg-white px-2 py-1 text-xs text-zinc-900 outline-none dark:bg-[#1E1F24] dark:text-zinc-100"
          />
          <button
            type="submit"
            className="shrink-0 rounded bg-indigo-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-indigo-500"
          >
            Tamam
          </button>
        </form>
      );
    }

    return (
      <div
        key={file.path}
        className={`group flex items-center justify-between gap-1 rounded-lg transition-colors ${
          nested ? 'pl-6 pr-1.5' : 'px-2'
        } ${
          isActive
            ? 'bg-indigo-500/12 text-indigo-700 dark:bg-indigo-500/18 dark:text-indigo-200'
            : 'text-zinc-700 hover:bg-zinc-200/60 dark:text-zinc-300 dark:hover:bg-white/5'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            onSelectFile(file.path);
            onCloseMobile();
          }}
          className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left text-[13px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded"
        >
          {file.type === 'mindmap' ? (
            <GitFork className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
          ) : (
            <FileText className="h-3.5 w-3.5 shrink-0 text-zinc-400 dark:text-zinc-500" />
          )}
          <span className="truncate">{file.name}</span>
        </button>

        {isConfirmingDelete ? (
          <div className="flex shrink-0 items-center gap-1 pr-0.5">
            <button
              type="button"
              onClick={() => {
                onDeleteFile(file.path);
                setConfirmDeletePath(null);
              }}
              aria-label={`${file.name} silmeyi onayla`}
              className="rounded bg-rose-600 px-1.5 py-0.5 text-[11px] font-medium text-white hover:bg-rose-500"
            >
              Sil
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeletePath(null)}
              aria-label="Silmeyi iptal et"
              className="rounded px-1.5 py-0.5 text-[11px] text-zinc-500 hover:bg-zinc-200 dark:hover:bg-white/10"
            >
              İptal
            </button>
          </div>
        ) : (
          <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
            <button
              type="button"
              onClick={() => handleStartRename(file)}
              aria-label={`${file.name} yeniden adlandır`}
              title="Yeniden adlandır"
              className="rounded p-1 text-zinc-400 hover:bg-zinc-200/80 hover:text-zinc-700 dark:hover:bg-white/10 dark:hover:text-zinc-200"
            >
              <Pencil className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeletePath(file.path)}
              aria-label={`${file.name} sil`}
              title="Sil"
              className="rounded p-1 text-zinc-400 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        )}
      </div>
    );
  };

  const sidebarContent = (
    <aside
      aria-label="Not Kasası Gezgini"
      className="flex h-full w-64 shrink-0 flex-col border-r border-zinc-200 bg-[#F2F3F5] text-zinc-800 dark:border-zinc-800/90 dark:bg-[#18191C] dark:text-zinc-200"
    >
      {/* Top Brand + Quick Create Actions */}
      <div className="flex items-center justify-between border-b border-zinc-200 px-3.5 py-3 dark:border-zinc-800/90">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-base font-bold tracking-tight text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
            Notis
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => handleStartCreate('markdown', '')}
            aria-label="Yeni Not"
            title="Yeni Markdown Notu"
            className="rounded-md p-1.5 text-zinc-600 transition-colors hover:bg-zinc-200/80 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-zinc-100"
          >
            <FilePlus2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => handleStartCreate('mindmap', 'Zihin Haritaları')}
            aria-label="Yeni Zihin Haritası"
            title="Yeni Zihin Haritası"
            className="rounded-md p-1.5 text-zinc-600 transition-colors hover:bg-zinc-200/80 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-zinc-100"
          >
            <GitFork className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => handleStartCreate('folder', '')}
            aria-label="Yeni Klasör"
            title="Yeni Klasör"
            className="rounded-md p-1.5 text-zinc-600 transition-colors hover:bg-zinc-200/80 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-zinc-100"
          >
            <FolderPlus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Sol paneli daralt"
            aria-expanded={!isCollapsed}
            title="Sol Paneli Kapat (Ctrl+B)"
            className="hidden rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-zinc-200/80 hover:text-zinc-900 md:inline-flex dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-zinc-100"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Menüyü kapat"
            className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-200 md:hidden dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Search & Type Filter */}
      <div className="space-y-2 border-b border-zinc-200 px-3 py-2.5 dark:border-zinc-800/90">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Notlarda ara..."
            aria-label="Notlarda ve haritalarda ara"
            className="w-full rounded-lg border border-zinc-200 bg-white py-1.5 pl-8 pr-7 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-zinc-800 dark:bg-[#131416] dark:text-zinc-100 dark:placeholder:text-zinc-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Aramayı temizle"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
        <div
          role="group"
          aria-label="Dosya türü filtresi"
          className="grid grid-cols-3 gap-1 rounded-lg bg-zinc-200/70 p-0.5 dark:bg-[#131416]"
        >
          <button
            type="button"
            onClick={() => onTypeFilterChange('all')}
            className={`rounded-md py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
              typeFilter === 'all'
                ? 'bg-white text-zinc-900 shadow-xs dark:bg-[#23252B] dark:text-zinc-100'
                : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            Tümü
          </button>
          <button
            type="button"
            onClick={() => onTypeFilterChange('markdown')}
            className={`rounded-md py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
              typeFilter === 'markdown'
                ? 'bg-white text-zinc-900 shadow-xs dark:bg-[#23252B] dark:text-zinc-100'
                : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            Notlar
          </button>
          <button
            type="button"
            onClick={() => onTypeFilterChange('mindmap')}
            className={`rounded-md py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
              typeFilter === 'mindmap'
                ? 'bg-white text-zinc-900 shadow-xs dark:bg-[#23252B] dark:text-zinc-100'
                : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            Haritalar
          </button>
        </div>
      </div>

      {/* Inline Creation Form */}
      {creationMode && (
        <form
          onSubmit={handleSubmitCreate}
          className="border-b border-zinc-200 bg-white/70 px-3 py-2.5 dark:border-zinc-800 dark:bg-white/[0.03]"
        >
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
              {creationMode.kind === 'markdown'
                ? 'Yeni Markdown Notu'
                : creationMode.kind === 'mindmap'
                ? 'Yeni Zihin Haritası'
                : 'Yeni Klasör'}
            </span>
            <button
              type="button"
              onClick={() => setCreationMode(null)}
              aria-label="Oluşturmayı iptal et"
              className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex gap-1.5">
            <input
              type="text"
              autoFocus
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder={
                creationMode.kind === 'folder' ? 'Klasör adı...' : 'Dosya adı...'
              }
              aria-label="Yeni öğe adı"
              className="w-full min-w-0 rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-xs text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-[#131416] dark:text-zinc-100"
            />
            <button
              type="submit"
              className="shrink-0 rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-500"
            >
              Ekle
            </button>
          </div>
          {creationMode.kind === 'markdown' && (
            <div className="mt-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="sidebar-note-template"
                  className="text-[11px] text-zinc-500 dark:text-zinc-400"
                >
                  Ön Şablon
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setCreationMode(null);
                    onOpenTemplatesModal('create');
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  <FileStack className="h-3 w-3" />
                  <span>Şablon Oluştur</span>
                </button>
              </div>
              <select
                id="sidebar-note-template"
                aria-label="Not şablonu seç"
                value={selectedTemplateId}
                onChange={(e) => setSelectedTemplateId(e.target.value)}
                className="w-full rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs text-zinc-800 focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-[#131416] dark:text-zinc-200"
              >
                {templates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name}{tpl.isBuiltIn ? '' : ' (Özel)'}
                  </option>
                ))}
              </select>
            </div>
          )}
        </form>
      )}

      {/* Explorer Tree */}
      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1">
        {filteredFiles.length === 0 && topLevelFolders.length === 0 ? (
          <div className="px-2 py-8 text-center">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {searchQuery ? 'Aramayla eşleşen dosya yok.' : 'Bu kasa henüz boş.'}
            </p>
            {!searchQuery && (
              <button
                type="button"
                onClick={() => handleStartCreate('markdown', '')}
                className="mt-3 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
              >
                İlk Notu Oluştur
              </button>
            )}
          </div>
        ) : (
          <>
            {topLevelFolders.map((folder) => {
              const folderFiles = filteredFiles.filter(
                (f) => f.folder === folder || f.folder.startsWith(`${folder}/`)
              );
              const isExpanded = expandedFolders[folder] ?? true;

              if (searchQuery && folderFiles.length === 0) return null;

              return (
                <div key={folder} className="space-y-0.5">
                  <div className="group flex items-center justify-between rounded-lg px-1.5 py-1 text-zinc-600 hover:bg-zinc-200/60 dark:text-zinc-400 dark:hover:bg-white/5">
                    <button
                      type="button"
                      onClick={() => toggleFolder(folder)}
                      aria-expanded={isExpanded}
                      className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-xs font-semibold"
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                      )}
                      {isExpanded ? (
                        <FolderOpen className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                      ) : (
                        <Folder className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                      )}
                      <span className="truncate">{folder}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStartCreate('markdown', folder)}
                      aria-label={`${folder} içine yeni not`}
                      title={`${folder} içine yeni not`}
                      className="rounded p-0.5 text-zinc-400 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-zinc-300/70 hover:text-zinc-800 dark:hover:bg-white/10 dark:hover:text-zinc-200"
                    >
                      <FilePlus2 className="h-3 w-3" />
                    </button>
                  </div>
                  {isExpanded && (
                    <div className="space-y-0.5">
                      {folderFiles.map((file) => renderFileRow(file, true))}
                    </div>
                  )}
                </div>
              );
            })}

            {rootFiles.map((file) => renderFileRow(file, false))}
          </>
        )}
      </div>

      {/* Bottom Compact Utility Bar */}
      <div className="border-t border-zinc-200 px-3 py-2.5 dark:border-zinc-800/90">
        <div className="mb-2 flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
          <span>
            {counts.md} not · {counts.mm} harita
          </span>
          <span>Lokal Kasa</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenVaultModal}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-[#222328] dark:text-zinc-200 dark:hover:bg-[#2A2B32] whitespace-nowrap"
          >
            <HardDrive className="h-3.5 w-3.5 shrink-0" />
            <span>Kasa & Electron</span>
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç'}
            title={theme === 'dark' ? 'Açık Tema' : 'Koyu Tema'}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-[#222328] dark:text-zinc-200 dark:hover:bg-[#2A2B32]"
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      <div
        aria-hidden={isCollapsed}
        className={`hidden h-full shrink-0 overflow-hidden transition-[width,opacity] duration-200 ease-out md:flex ${
          isCollapsed ? 'w-0 opacity-0 pointer-events-none' : 'w-64 opacity-100'
        }`}
      >
        {sidebarContent}
      </div>
      {isOpenMobile && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
});
