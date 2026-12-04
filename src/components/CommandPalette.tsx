import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Columns2,
  FilePlus,
  FileSearch,
  FileText,
  FolderPlus,
  Home,
  Maximize2,
  Moon,
  PanelLeft,
  PanelRight,
  PenLine,
  RefreshCw,
  Search,
  Sun,
} from 'lucide-react';
import type { ThemeMode, VaultNode, ViewMode } from '../types/notis';
import { flattenFiles } from '../utils/vaultTree';

interface CommandPaletteProps {
  open: boolean;
  tree: VaultNode[];
  theme: ThemeMode;
  onClose: () => void;
  onOpenHome: () => void;
  onRefreshVault: () => void;
  onSelectNote: (path: string) => void;
  onNewNote: () => void;
  onNewFolder: () => void;
  onOpenInNoteSearch: () => void;
  onChangeViewMode: (mode: ViewMode) => void;
  onToggleLeftSidebar: () => void;
  onToggleRightSidebar: () => void;
  onToggleFocusMode: () => void;
  onToggleTheme: () => void;
}

interface PaletteItem {
  id: string;
  group: 'Notlar' | 'Komutlar';
  label: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  run: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  tree,
  theme,
  onClose,
  onOpenHome,
  onRefreshVault,
  onSelectNote,
  onNewNote,
  onNewFolder,
  onOpenInNoteSearch,
  onChangeViewMode,
  onToggleLeftSidebar,
  onToggleRightSidebar,
  onToggleFocusMode,
  onToggleTheme,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const files = flattenFiles(tree).map<PaletteItem>((file) => ({
      id: `note:${file.path}`,
      group: 'Notlar',
      label: file.title,
      hint: file.path,
      icon: FileText,
      run: () => {
        onSelectNote(file.path);
        onClose();
      },
    }));

    const commands: PaletteItem[] = [
      {
        id: 'cmd:home',
        group: 'Komutlar',
        label: 'Ana Ekrana Git (Hızlı Not & Önceki Notlar)',
        hint: 'Ctrl+Shift+H',
        icon: Home,
        run: () => {
          onOpenHome();
          onClose();
        },
      },
      {
        id: 'cmd:refresh-vault',
        group: 'Komutlar',
        label: 'Kasayı ve Notları Diskten Yenile',
        hint: 'Ctrl+R',
        icon: RefreshCw,
        run: () => {
          onRefreshVault();
          onClose();
        },
      },
      {
        id: 'cmd:find-in-note',
        group: 'Komutlar',
        label: 'Aktif Not İçinde Ara',
        hint: 'Ctrl+F',
        icon: FileSearch,
        run: () => {
          onClose();
          onOpenInNoteSearch();
        },
      },
      {
        id: 'cmd:new-note',
        group: 'Komutlar',
        label: 'Yeni not oluştur (.md / .txt)',
        hint: 'Ctrl+N',
        icon: FilePlus,
        run: () => {
          onClose();
          onNewNote();
        },
      },
      {
        id: 'cmd:new-folder',
        group: 'Komutlar',
        label: 'Yeni klasör oluştur',
        hint: 'Ctrl+Shift+N',
        icon: FolderPlus,
        run: () => {
          onClose();
          onNewFolder();
        },
      },
      {
        id: 'cmd:mode-write',
        group: 'Komutlar',
        label: 'Yazma moduna geç',
        hint: 'Ctrl+1',
        icon: PenLine,
        run: () => {
          onChangeViewMode('write');
          onClose();
        },
      },
      {
        id: 'cmd:mode-split',
        group: 'Komutlar',
        label: 'Bölünmüş moda geç',
        hint: 'Ctrl+2',
        icon: Columns2,
        run: () => {
          onChangeViewMode('split');
          onClose();
        },
      },
      {
        id: 'cmd:mode-read',
        group: 'Komutlar',
        label: 'Okuyucu moduna geç',
        hint: 'Ctrl+3',
        icon: BookOpen,
        run: () => {
          onChangeViewMode('read');
          onClose();
        },
      },
      {
        id: 'cmd:toggle-left',
        group: 'Komutlar',
        label: 'Sol dosya panelini aç / kapat',
        hint: 'Ctrl+\\',
        icon: PanelLeft,
        run: () => {
          onToggleLeftSidebar();
          onClose();
        },
      },
      {
        id: 'cmd:toggle-right',
        group: 'Komutlar',
        label: 'Sağ içindekiler panelini aç / kapat',
        hint: 'Ctrl+I',
        icon: PanelRight,
        run: () => {
          onToggleRightSidebar();
          onClose();
        },
      },
      {
        id: 'cmd:toggle-focus',
        group: 'Komutlar',
        label: 'Odak (Zen) modunu aç / kapat',
        hint: 'Ctrl+Shift+F',
        icon: Maximize2,
        run: () => {
          onToggleFocusMode();
          onClose();
        },
      },
      {
        id: 'cmd:toggle-theme',
        group: 'Komutlar',
        label: theme === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç',
        icon: theme === 'dark' ? Sun : Moon,
        run: () => {
          onToggleTheme();
          onClose();
        },
      },
    ];

    const q = query.trim().toLocaleLowerCase('tr');
    const combined = [...files, ...commands];
    if (!q) return combined;
    return combined.filter(
      (item) =>
        item.label.toLocaleLowerCase('tr').includes(q) ||
        (item.hint ?? '').toLocaleLowerCase('tr').includes(q),
    );
  }, [
    tree,
    query,
    theme,
    onClose,
    onOpenHome,
    onRefreshVault,
    onSelectNote,
    onNewNote,
    onNewFolder,
    onOpenInNoteSearch,
    onChangeViewMode,
    onToggleLeftSidebar,
    onToggleRightSidebar,
    onToggleFocusMode,
    onToggleTheme,
  ]);

  useEffect(() => {
    if (selectedIndex >= items.length) {
      setSelectedIndex(0);
    }
  }, [items.length, selectedIndex]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter' && items[selectedIndex]) {
      e.preventDefault();
      items[selectedIndex].run();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Hızlı arama ve komut paleti"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/35 px-4 pt-20 backdrop-blur-[1px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="w-full max-w-lg overflow-hidden rounded-xl border border-[#DDD9CE] bg-[#FAF9F6] shadow-xl dark:border-[#2C303C] dark:bg-[#181A1F]"
      >
        <div className="flex items-center gap-2.5 border-b border-[#E6E3DC] px-3.5 py-3 dark:border-[#262932]">
          <Search className="h-4 w-4 shrink-0 text-[#8A857D]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Not veya komut ara…"
            aria-label="Not veya komut ara"
            className="w-full bg-transparent text-sm text-[#1A1918] placeholder-[#8A857D] outline-none dark:text-[#ECEAE4] dark:placeholder-[#6E6B64]"
          />
          <button
            type="button"
            onClick={onClose}
            className="font-code rounded border border-[#E2DFD7] px-1.5 py-0.5 text-[11px] text-[#8A857D] hover:text-[#1A1918] dark:border-[#2A2E38] dark:text-[#7D7A73] dark:hover:text-[#ECEAE4]"
          >
            ESC
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto py-1.5">
          {items.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-[#8A857D] dark:text-[#7D7A73]">
              Sonuç bulunamadı.
            </p>
          ) : (
            items.map((item, idx) => {
              const Icon = item.icon;
              const active = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.run}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`flex w-full items-center justify-between gap-3 px-3.5 py-2 text-left text-sm transition-colors ${
                    active
                      ? 'bg-[#E7E4DC] text-[#1A1918] dark:bg-[#252934] dark:text-[#F6F4EF]'
                      : 'text-[#43403B] dark:text-[#B9B5AC]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0 text-[#8A857D]" />
                    <span className="truncate font-medium">{item.label}</span>
                  </div>
                  {item.hint && (
                    <span className="font-code shrink-0 truncate text-[11px] text-[#8A857D] dark:text-[#6E6B64]">
                      {item.hint}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
