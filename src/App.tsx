import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FilePlus, FolderOpen } from 'lucide-react';
import { CommandPalette } from './components/CommandPalette';
import { EditorFooter } from './components/EditorFooter';
import { HomeScreen } from './components/HomeScreen';
import { InNoteSearchBar } from './components/InNoteSearchBar';
import { LeftSidebar } from './components/LeftSidebar';
import { MarkdownEditor } from './components/MarkdownEditor';
import { MarkdownReader } from './components/MarkdownReader';
import { DeleteConfirmDialog, NamePromptDialog } from './components/ModalDialogs';
import { ResizeHandle } from './components/ResizeHandle';
import { RightSidebar } from './components/RightSidebar';
import { TopBar } from './components/TopBar';
import { getVaultClient, isRunningInElectron } from './services/vaultClient';
import type {
  EditorFont,
  NoteDocument,
  SearchHit,
  VaultAsset,
  VaultInfo,
  VaultNode,
  ViewMode,
  WorkspaceLayout,
} from './types/notis';
import {
  computeDocumentStats,
  extractHeadings,
  extractNoteExcerpt,
  extractWikiLinks,
  findMatchesInText,
  toggleTaskAtIndex,
  type MarkdownHeading,
} from './utils/markdown';
import {
  clampLeftWidth,
  clampRightWidth,
  clampSplitRatio,
  DEFAULT_LEFT_WIDTH,
  DEFAULT_RIGHT_WIDTH,
  DEFAULT_SPLIT_RATIO,
  MAX_LEFT_WIDTH,
  MAX_RIGHT_WIDTH,
  MAX_SPLIT_RATIO,
  MIN_LEFT_WIDTH,
  MIN_RIGHT_WIDTH,
  MIN_SPLIT_RATIO,
  normalizePaneLayout,
} from './utils/paneLayout';
import {
  findNoteByWikiTarget,
  flattenFiles,
  isPlainTextNote,
  updateFileNodeInTree,
} from './utils/vaultTree';

const DEFAULT_LAYOUT: WorkspaceLayout = {
  leftSidebarOpen: true,
  rightSidebarOpen: true,
  leftSidebarWidth: DEFAULT_LEFT_WIDTH,
  rightSidebarWidth: DEFAULT_RIGHT_WIDTH,
  splitRatio: DEFAULT_SPLIT_RATIO,
  formattingToolbarOpen: true,
  lineNumbersVisible: false,
  focusMode: false,
  viewMode: 'split',
  editorFont: 'mono',
  theme: 'light',
  activeNotePath: null,
};

export default function App() {
  const electronBlocked = !isRunningInElectron();

  const [vaultInfo, setVaultInfo] = useState<VaultInfo | null>(null);
  const [tree, setTree] = useState<VaultNode[]>([]);
  const [assets, setAssets] = useState<VaultAsset[]>([]);
  const [workspaceView, setWorkspaceView] = useState<'home' | 'editor'>('home');
  const [activeNote, setActiveNote] = useState<NoteDocument | null>(null);
  const [content, setContent] = useState('');
  const [layout, setLayout] = useState<WorkspaceLayout>(DEFAULT_LAYOUT);
  const [loading, setLoading] = useState(!electronBlocked);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'dirty'>('saved');

  const [searchQuery, setSearchQuery] = useState('');
  const [contentSearchHits, setContentSearchHits] = useState<SearchHit[]>([]);
  const [searchingContent, setSearchingContent] = useState(false);
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const [backlinks, setBacklinks] = useState<VaultNode[]>([]);

  const [inNoteSearchOpen, setInNoteSearchOpen] = useState(false);
  const [inNoteQuery, setInNoteQuery] = useState('');
  const [inNoteCaseSensitive, setInNoteCaseSensitive] = useState(false);
  const [inNoteMatchIndex, setInNoteMatchIndex] = useState(0);

  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [nameDialog, setNameDialog] = useState<{
    open: boolean;
    mode: 'note' | 'folder';
    targetFolder: string;
  }>({ open: false, mode: 'note', targetFolder: '' });
  const [deleteTarget, setDeleteTarget] = useState<VaultNode | null>(null);

  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280,
  );

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const readerContainerRef = useRef<HTMLDivElement | null>(null);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const layoutTimerRef = useRef<number | null>(null);
  const pendingWriteRef = useRef<{ path: string; content: string } | null>(null);
  const preFocusPanelsRef = useRef<{ left: boolean; right: boolean; toolbar: boolean }>({
    left: true,
    right: true,
    toolbar: true,
  });

  const client = useMemo(() => (electronBlocked ? null : getVaultClient()), [electronBlocked]);

  // Track window resize so sidebars stay clamped inside smaller desktop windows
  useEffect(() => {
    const handleWindowResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', handleWindowResize);
    return () => window.removeEventListener('resize', handleWindowResize);
  }, []);

  // Prevent Electron/Chromium from navigating away if a file is dropped outside the editor
  useEffect(() => {
    const preventFileNav = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault();
      }
    };
    window.addEventListener('dragover', preventFileNav);
    window.addEventListener('drop', preventFileNav);
    return () => {
      window.removeEventListener('dragover', preventFileNav);
      window.removeEventListener('drop', preventFileNav);
    };
  }, []);

  // Sync Tailwind v4 dark class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', layout.theme === 'dark');
  }, [layout.theme]);

  const persistLayoutPatch = useCallback(
    (patch: Partial<WorkspaceLayout>) => {
      if (!client) return;
      if (layoutTimerRef.current) window.clearTimeout(layoutTimerRef.current);
      layoutTimerRef.current = window.setTimeout(() => {
        void client.saveLayout(patch).catch(() => {
          // Non-fatal preference persistence failure
        });
      }, 250);
    },
    [client],
  );

  const updateLayout = useCallback(
    (updater: Partial<WorkspaceLayout> | ((prev: WorkspaceLayout) => WorkspaceLayout)) => {
      setLayout((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
        persistLayoutPatch(next);
        return next;
      });
    },
    [persistLayoutPatch],
  );

  const flushPendingWrite = useCallback(async () => {
    if (!client || !pendingWriteRef.current) return;
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const { path, content: body } = pendingWriteRef.current;
    pendingWriteRef.current = null;
    setSaveState('saving');
    try {
      const result = await client.writeNote(path, body);
      setActiveNote((prev) =>
        prev && prev.path === path
          ? { ...prev, content: body, updatedAt: result.updatedAt, size: result.size }
          : prev,
      );
      setTree((prev) =>
        updateFileNodeInTree(prev, path, {
          updatedAt: result.updatedAt,
          size: result.size,
          excerpt: extractNoteExcerpt(body),
        }),
      );
      setSaveState('saved');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Not kaydedilemedi.');
      setSaveState('dirty');
    }
  }, [client]);

  // Flush unsaved debounced edits before window close or tab hide
  useEffect(() => {
    const flushNow = () => {
      if (pendingWriteRef.current) {
        void flushPendingWrite();
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') flushNow();
    };
    window.addEventListener('beforeunload', flushNow);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('beforeunload', flushNow);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [flushPendingWrite]);

  const openNote = useCallback(
    async (relativePath: string, highlightTerm?: string) => {
      if (!client) return;
      await flushPendingWrite();
      try {
        const doc = await client.readNote(relativePath);
        setActiveNote(doc);
        setContent(doc.content);
        setWorkspaceView('editor');
        setSaveState('saved');
        setCursor({ line: 1, column: 1 });
        setErrorMessage(null);
        updateLayout({ activeNotePath: doc.path });

        if (highlightTerm && highlightTerm.trim()) {
          setInNoteQuery(highlightTerm.trim());
          setInNoteMatchIndex(0);
          setInNoteSearchOpen(true);
        }
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Not açılamadı.');
      }
    },
    [client, flushPendingWrite, updateLayout],
  );

  const openHomeScreen = useCallback(async () => {
    await flushPendingWrite();
    setWorkspaceView('home');
    setInNoteSearchOpen(false);
  }, [flushPendingWrite]);

  const loadVault = useCallback(async () => {
    if (!client) return;
    setLoading(true);
    setErrorMessage(null);
    try {
      const [info, { tree: loadedTree, meta }, loadedAssets] = await Promise.all([
        client.getVaultInfo(),
        client.listTree(),
        client.listAssets().catch(() => [] as VaultAsset[]),
      ]);
      setVaultInfo(info);
      setTree(loadedTree);
      setAssets(loadedAssets);

      const paneDims = normalizePaneLayout(meta.layout);
      const mergedLayout: WorkspaceLayout = {
        ...DEFAULT_LAYOUT,
        ...meta.layout,
        ...paneDims,
      };
      setLayout(mergedLayout);

      const files = flattenFiles(loadedTree);
      const pinnedFirst = files.find((f) => f.pinned);
      const rootFirst = files.find((f) => !f.path.includes('/'));
      const preferredPath =
        mergedLayout.activeNotePath && files.some((f) => f.path === mergedLayout.activeNotePath)
          ? mergedLayout.activeNotePath
          : pinnedFirst?.path ?? rootFirst?.path ?? files[0]?.path ?? null;

      if (preferredPath) {
        const doc = await client.readNote(preferredPath);
        setActiveNote(doc);
        setContent(doc.content);
        setSaveState('saved');
      } else {
        setActiveNote(null);
        setContent('');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Yerel kasa yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, [client]);

  const refreshVault = useCallback(async () => {
    if (!client) return;
    setRefreshing(true);
    setErrorMessage(null);
    const startedAt = Date.now();
    try {
      await flushPendingWrite();
      const [info, { tree: loadedTree }, loadedAssets] = await Promise.all([
        client.getVaultInfo(),
        client.listTree(),
        client.listAssets().catch(() => [] as VaultAsset[]),
      ]);
      setVaultInfo(info);
      setTree(loadedTree);
      setAssets(loadedAssets);

      if (activeNote) {
        const files = flattenFiles(loadedTree);
        const stillExists = files.some((f) => f.path === activeNote.path);
        if (stillExists) {
          const reloadedDoc = await client.readNote(activeNote.path);
          setActiveNote(reloadedDoc);
          setContent(reloadedDoc.content);
          setSaveState('saved');
        } else {
          setActiveNote(null);
          setContent('');
          setWorkspaceView('home');
          updateLayout({ activeNotePath: null });
        }
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Kasa yenilenemedi.');
    } finally {
      const elapsed = Date.now() - startedAt;
      if (elapsed < 280) {
        await new Promise((resolve) => window.setTimeout(resolve, 280 - elapsed));
      }
      setRefreshing(false);
    }
  }, [client, flushPendingWrite, activeNote, updateLayout]);

  useEffect(() => {
    if (!electronBlocked) {
      void loadVault();
    }
  }, [electronBlocked, loadVault]);

  // Compute backlinks for active note via local vault search
  useEffect(() => {
    if (!client || !activeNote) {
      setBacklinks([]);
      return;
    }
    let cancelled = false;
    const token = `[[${activeNote.title}`;
    void client
      .searchVault(token)
      .then((hits) => {
        if (cancelled) return;
        const allFiles = flattenFiles(tree);
        const matched = hits
          .filter((h) => h.path !== activeNote.path)
          .map((h) => allFiles.find((f) => f.path === h.path))
          .filter((f): f is VaultNode => Boolean(f));
        setBacklinks(matched);
      })
      .catch(() => {
        if (!cancelled) setBacklinks([]);
      });
    return () => {
      cancelled = true;
    };
  }, [client, activeNote?.path, activeNote?.title, tree]);

  const handleContentChange = useCallback(
    (nextContent: string) => {
      setContent(nextContent);
      if (!activeNote || !client) return;
      setSaveState('dirty');
      pendingWriteRef.current = { path: activeNote.path, content: nextContent };

      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        void flushPendingWrite();
      }, 350);
    },
    [activeNote, client, flushPendingWrite],
  );

  const handleToggleTask = useCallback(
    (taskIndex: number) => {
      const updated = toggleTaskAtIndex(content, taskIndex);
      if (updated !== content) {
        handleContentChange(updated);
      }
    },
    [content, handleContentChange],
  );

  // Full-text search inside all notes whenever sidebar searchQuery changes
  useEffect(() => {
    if (!client) return;
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setContentSearchHits([]);
      setSearchingContent(false);
      return;
    }

    let cancelled = false;
    setSearchingContent(true);
    const timer = window.setTimeout(() => {
      void client
        .searchVault(trimmed)
        .then((hits) => {
          if (!cancelled) {
            setContentSearchHits(hits);
            setSearchingContent(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setContentSearchHits([]);
            setSearchingContent(false);
          }
        });
    }, 140);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [client, searchQuery, tree]);

  const handleQuickSaveNote = useCallback(
    async (title: string, noteBody: string, openAfter: boolean) => {
      if (!client) return;
      await flushPendingWrite();
      const created = await client.createNote('', title, noteBody);
      const { tree: refreshedTree } = await client.listTree();
      setTree(refreshedTree);
      if (openAfter) {
        setActiveNote(created);
        setContent(created.content);
        setWorkspaceView('editor');
        setSaveState('saved');
        updateLayout((prev) => ({
          ...prev,
          activeNotePath: created.path,
          viewMode: prev.viewMode === 'read' ? 'write' : prev.viewMode,
        }));
        requestAnimationFrame(() => textareaRef.current?.focus());
      }
      return created;
    },
    [client, flushPendingWrite, updateLayout],
  );

  const handleUploadImageFile = useCallback(
    async (file: File): Promise<{ relativePath: string; fileName: string } | null> => {
      if (!client) return null;
      try {
        const dataBase64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result ?? ''));
          reader.onerror = () => reject(new Error('Görsel dosyası okunamadı.'));
          reader.readAsDataURL(file);
        });
        const saved = await client.saveImageAsset(file.name || 'gorsel.png', dataBase64);
        const refreshedAssets = await client.listAssets().catch(() => []);
        setAssets(refreshedAssets);
        setErrorMessage(null);
        return saved;
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Görsel eklenemedi.');
        return null;
      }
    },
    [client],
  );

  const handlePickNativeImage = useMemo(() => {
    if (!client?.pickAndSaveImage) return undefined;
    return async () => {
      try {
        const saved = await client.pickAndSaveImage!();
        if (saved) {
          const refreshedAssets = await client.listAssets().catch(() => []);
          setAssets(refreshedAssets);
        }
        return saved;
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Görsel seçilemedi.');
        return null;
      }
    };
  }, [client]);

  const handleCreateEntry = useCallback(
    async (name: string) => {
      if (!client) return;
      if (nameDialog.mode === 'note') {
        await flushPendingWrite();
        const created = await client.createNote(nameDialog.targetFolder, name);
        const { tree: refreshedTree } = await client.listTree();
        setTree(refreshedTree);
        setActiveNote(created);
        setContent(created.content);
        setWorkspaceView('editor');
        setSaveState('saved');
        setNameDialog({ open: false, mode: 'note', targetFolder: '' });
        updateLayout((prev) => ({
          ...prev,
          activeNotePath: created.path,
          viewMode: prev.viewMode === 'read' ? 'write' : prev.viewMode,
        }));
        requestAnimationFrame(() => textareaRef.current?.focus());
      } else {
        await client.createFolder(nameDialog.targetFolder, name);
        const { tree: refreshedTree } = await client.listTree();
        setTree(refreshedTree);
        setNameDialog({ open: false, mode: 'folder', targetFolder: '' });
      }
    },
    [client, flushPendingWrite, nameDialog, updateLayout],
  );

  const handleDeleteConfirm = useCallback(async () => {
    if (!client || !deleteTarget) return;
    const targetPath = deleteTarget.path;
    const isDeletingActive =
      activeNote &&
      (activeNote.path === targetPath || activeNote.path.startsWith(`${targetPath}/`));

    if (isDeletingActive) {
      pendingWriteRef.current = null;
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    }

    try {
      await client.deleteEntry(targetPath);
      const { tree: refreshedTree } = await client.listTree();
      setTree(refreshedTree);
      setDeleteTarget(null);

      if (isDeletingActive) {
        const remaining = flattenFiles(refreshedTree);
        if (remaining.length > 0) {
          await openNote(remaining[0].path);
        } else {
          setActiveNote(null);
          setContent('');
          updateLayout({ activeNotePath: null });
        }
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Silme işlemi başarısız oldu.');
      setDeleteTarget(null);
    }
  }, [client, deleteTarget, activeNote, openNote, updateLayout]);

  const handleRenameActiveNote = useCallback(
    async (newTitle: string) => {
      if (!client || !activeNote) return;
      await flushPendingWrite();
      try {
        const renamed = await client.renameEntry(activeNote.path, newTitle);
        const { tree: refreshedTree } = await client.listTree();
        setTree(refreshedTree);
        setActiveNote((prev) =>
          prev ? { ...prev, path: renamed.path, name: renamed.name, title: renamed.title } : prev,
        );
        updateLayout({ activeNotePath: renamed.path });
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Yeniden adlandırılamadı.');
      }
    },
    [client, activeNote, flushPendingWrite, updateLayout],
  );

  const handleTogglePin = useCallback(
    async (relativePath: string) => {
      if (!client) return;
      try {
        const result = await client.togglePin(relativePath);
        const { tree: refreshedTree } = await client.listTree();
        setTree(refreshedTree);
        if (activeNote && activeNote.path === relativePath) {
          setActiveNote({ ...activeNote, pinned: result.pinned });
        }
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Sabitleme güncellenemedi.');
      }
    },
    [client, activeNote],
  );

  const handleSelectVaultFolder = useCallback(async () => {
    if (!client) return;
    await flushPendingWrite();
    const nextInfo = await client.selectVaultFolder();
    if (nextInfo) {
      await loadVault();
    }
  }, [client, flushPendingWrite, loadVault]);

  const handleRevealVault = useCallback(() => {
    if (!client) return;
    void client.revealInFolder(activeNote?.path);
  }, [client, activeNote?.path]);

  const toggleFocusMode = useCallback(() => {
    updateLayout((prev) => {
      if (!prev.focusMode) {
        preFocusPanelsRef.current = {
          left: prev.leftSidebarOpen,
          right: prev.rightSidebarOpen,
          toolbar: prev.formattingToolbarOpen,
        };
        return {
          ...prev,
          focusMode: true,
          leftSidebarOpen: false,
          rightSidebarOpen: false,
          formattingToolbarOpen: false,
        };
      }
      return {
        ...prev,
        focusMode: false,
        leftSidebarOpen: preFocusPanelsRef.current.left,
        rightSidebarOpen: preFocusPanelsRef.current.right,
        formattingToolbarOpen: preFocusPanelsRef.current.toolbar,
      };
    });
  }, [updateLayout]);

  const handleJumpToHeading = useCallback(
    (heading: MarkdownHeading) => {
      if (layout.viewMode !== 'write' && readerContainerRef.current) {
        const el = readerContainerRef.current.querySelector<HTMLElement>(
          `#${CSS.escape(heading.id)}`,
        );
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }

      if (layout.viewMode !== 'read' && textareaRef.current) {
        const lines = content.split('\n');
        let charOffset = 0;
        for (let i = 0; i < Math.min(heading.line - 1, lines.length); i += 1) {
          charOffset += lines[i].length + 1;
        }
        const ta = textareaRef.current;
        ta.focus();
        ta.setSelectionRange(charOffset, charOffset);
        setCursor({ line: heading.line, column: 1 });
      }
    },
    [content, layout.viewMode],
  );

  const handleOpenOrCreateWikiLink = useCallback(
    async (target: string) => {
      const existing = findNoteByWikiTarget(tree, target);
      if (existing) {
        await openNote(existing.path);
        return;
      }
      if (!client) return;
      await flushPendingWrite();
      const created = await client.createNote('', target);
      const { tree: refreshedTree } = await client.listTree();
      setTree(refreshedTree);
      setActiveNote(created);
      setContent(created.content);
      setWorkspaceView('editor');
      setSaveState('saved');
      updateLayout({ activeNotePath: created.path });
    },
    [tree, openNote, client, flushPendingWrite, updateLayout],
  );

  // In-note text search matches & navigation
  const inNoteMatches = useMemo(
    () => (inNoteSearchOpen ? findMatchesInText(content, inNoteQuery, inNoteCaseSensitive) : []),
    [inNoteSearchOpen, content, inNoteQuery, inNoteCaseSensitive],
  );

  useEffect(() => {
    if (inNoteMatchIndex >= inNoteMatches.length) {
      setInNoteMatchIndex(0);
    }
  }, [inNoteMatches.length, inNoteMatchIndex]);

  const jumpToInNoteMatch = useCallback(
    (index: number) => {
      if (inNoteMatches.length === 0) return;
      const safeIdx = ((index % inNoteMatches.length) + inNoteMatches.length) % inNoteMatches.length;
      setInNoteMatchIndex(safeIdx);
      const match = inNoteMatches[safeIdx];
      if (layout.viewMode !== 'read' && textareaRef.current) {
        const ta = textareaRef.current;
        ta.focus();
        ta.setSelectionRange(match.start, match.end);
        setCursor({ line: match.line, column: 1 });
      }
    },
    [inNoteMatches, layout.viewMode],
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const cycleViewMode = () => {
      updateLayout((prev) => {
        const order: ViewMode[] = ['write', 'split', 'read'];
        const next = order[(order.indexOf(prev.viewMode) + 1) % order.length];
        return { ...prev, viewMode: next };
      });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F5') {
        e.preventDefault();
        void refreshVault();
        return;
      }

      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const key = e.key.toLowerCase();

      if (key === 'r') {
        e.preventDefault();
        void refreshVault();
      } else if (key === 'k' || key === 'p') {
        e.preventDefault();
        setCommandPaletteOpen((open) => !open);
      } else if (key === '\\') {
        e.preventDefault();
        updateLayout((prev) => ({
          ...prev,
          leftSidebarOpen: !prev.leftSidebarOpen,
          focusMode: false,
        }));
      } else if (key === 'i' && (e.shiftKey || document.activeElement?.tagName !== 'TEXTAREA')) {
        e.preventDefault();
        updateLayout((prev) => ({
          ...prev,
          rightSidebarOpen: !prev.rightSidebarOpen,
          focusMode: false,
        }));
      } else if (key === 'n' && e.shiftKey) {
        e.preventDefault();
        setNameDialog({ open: true, mode: 'folder', targetFolder: '' });
      } else if (key === 'n') {
        e.preventDefault();
        setNameDialog({ open: true, mode: 'note', targetFolder: '' });
      } else if (key === '1') {
        e.preventDefault();
        updateLayout({ viewMode: 'write' });
      } else if (key === '2') {
        e.preventDefault();
        updateLayout({ viewMode: 'split' });
      } else if (key === '3') {
        e.preventDefault();
        updateLayout({ viewMode: 'read' });
      } else if (key === 'e') {
        e.preventDefault();
        cycleViewMode();
      } else if (key === 'f' && e.shiftKey) {
        e.preventDefault();
        toggleFocusMode();
      } else if (key === 'f') {
        e.preventDefault();
        if (workspaceView === 'editor' && activeNote) {
          setInNoteSearchOpen(true);
        }
      } else if (key === 'h' && e.shiftKey) {
        e.preventDefault();
        void openHomeScreen();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [
    activeNote,
    openHomeScreen,
    refreshVault,
    toggleFocusMode,
    updateLayout,
    workspaceView,
  ]);

  // Derived document analysis
  const headings = useMemo(() => extractHeadings(content), [content]);
  const stats = useMemo(() => computeDocumentStats(content), [content]);
  const outgoingLinks = useMemo(
    () =>
      extractWikiLinks(content).map((target) => ({
        target,
        matchedNode: findNoteByWikiTarget(tree, target),
      })),
    [content, tree],
  );

  if (electronBlocked) {
    return (
      <main className="flex h-full items-center justify-center bg-[#FAF9F6] p-6 text-center text-[#1A1918] dark:bg-[#121316] dark:text-[#ECEAE4]">
        <div className="max-w-md space-y-3">
          <h1 className="text-xl font-bold tracking-tight">Notis Masaüstü Uygulaması</h1>
          <p className="text-sm text-[#5C5852] dark:text-[#A39F96]">
            Notis yalnızca Electron masaüstü uygulaması olarak çalışır. Uygulamayı başlatmak için{' '}
            <code className="font-code text-xs">npm run electron:start</code> komutunu kullanın.
          </p>
        </div>
      </main>
    );
  }

  const isMacElectron = vaultInfo?.platform === 'darwin';
  const isHomeView = workspaceView === 'home';
  const activeIsPlainText = activeNote ? isPlainTextNote(activeNote.name) : false;

  const showRightSidebar = !isHomeView && layout.rightSidebarOpen;
  const effectiveRightWidth = showRightSidebar
    ? clampRightWidth(
        layout.rightSidebarWidth,
        viewportWidth,
        layout.leftSidebarOpen ? Math.min(layout.leftSidebarWidth, MIN_LEFT_WIDTH) : 0,
      )
    : 0;
  const effectiveLeftWidth = layout.leftSidebarOpen
    ? clampLeftWidth(layout.leftSidebarWidth, viewportWidth, effectiveRightWidth)
    : 0;
  const effectiveSplitRatio = clampSplitRatio(layout.splitRatio);

  const handleResizeLeftBy = useCallback(
    (deltaX: number) => {
      updateLayout((prev) => ({
        ...prev,
        leftSidebarWidth: clampLeftWidth(prev.leftSidebarWidth + deltaX, viewportWidth, effectiveRightWidth),
      }));
    },
    [effectiveRightWidth, updateLayout, viewportWidth],
  );

  const handleResizeRightBy = useCallback(
    (deltaX: number) => {
      updateLayout((prev) => ({
        ...prev,
        rightSidebarWidth: clampRightWidth(prev.rightSidebarWidth - deltaX, viewportWidth, effectiveLeftWidth),
      }));
    },
    [effectiveLeftWidth, updateLayout, viewportWidth],
  );

  const handleResizeSplitBy = useCallback(
    (deltaX: number) => {
      const containerWidth = splitContainerRef.current?.getBoundingClientRect().width ?? 0;
      if (containerWidth <= 0) return;
      const deltaPercent = (deltaX / containerWidth) * 100;
      updateLayout((prev) => ({
        ...prev,
        splitRatio: clampSplitRatio(prev.splitRatio + deltaPercent),
      }));
    },
    [updateLayout],
  );

  return (
    <div className="flex h-full w-full overflow-hidden bg-[#FAF9F6] text-[#1A1918] dark:bg-[#121316] dark:text-[#ECEAE4]">
      {/* Left Collapsible & Resizable Sidebar */}
      {layout.leftSidebarOpen && (
        <>
          <LeftSidebar
            width={effectiveLeftWidth}
            vaultInfo={vaultInfo}
            tree={tree}
            activeNotePath={activeNote?.path ?? null}
            isHomeView={isHomeView}
            searchQuery={searchQuery}
            contentSearchHits={contentSearchHits}
            searchingContent={searchingContent}
            isMacElectron={isMacElectron}
            refreshing={refreshing}
            onOpenHome={() => void openHomeScreen()}
            onRefreshVault={() => void refreshVault()}
            onSearchChange={setSearchQuery}
            onSelectNote={(p, highlightTerm) => void openNote(p, highlightTerm)}
            onRequestNewNote={(folderPath) =>
              setNameDialog({ open: true, mode: 'note', targetFolder: folderPath })
            }
            onRequestNewFolder={(parentPath) =>
              setNameDialog({ open: true, mode: 'folder', targetFolder: parentPath })
            }
            onRequestDelete={(node) => setDeleteTarget(node)}
            onTogglePin={(p) => void handleTogglePin(p)}
            onSelectVaultFolder={() => void handleSelectVaultFolder()}
            onRevealVault={handleRevealVault}
          />
          <ResizeHandle
            ariaLabel="Sol panel genişliğini ayarla"
            testId="resize-left-sidebar"
            valueNow={effectiveLeftWidth}
            valueMin={MIN_LEFT_WIDTH}
            valueMax={MAX_LEFT_WIDTH}
            onDragDelta={handleResizeLeftBy}
            onStep={(dir, large) => handleResizeLeftBy(dir * (large ? 32 : 12))}
            onReset={() => updateLayout({ leftSidebarWidth: DEFAULT_LEFT_WIDTH })}
          />
        </>
      )}

      {/* Center Workspace Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar
          activeNote={activeNote}
          isHomeView={isHomeView}
          vaultName={vaultInfo?.vaultName ?? 'Notis'}
          viewMode={layout.viewMode}
          leftSidebarOpen={layout.leftSidebarOpen}
          rightSidebarOpen={layout.rightSidebarOpen}
          focusMode={layout.focusMode}
          inNoteSearchOpen={inNoteSearchOpen}
          theme={layout.theme}
          saveState={saveState}
          refreshing={refreshing}
          isMacElectron={isMacElectron}
          onOpenHome={() => void openHomeScreen()}
          onRefreshVault={() => void refreshVault()}
          onChangeViewMode={(mode: ViewMode) => updateLayout({ viewMode: mode })}
          onToggleLeftSidebar={() =>
            updateLayout((prev) => ({
              ...prev,
              leftSidebarOpen: !prev.leftSidebarOpen,
              focusMode: false,
            }))
          }
          onToggleRightSidebar={() =>
            updateLayout((prev) => ({
              ...prev,
              rightSidebarOpen: !prev.rightSidebarOpen,
              focusMode: false,
            }))
          }
          onToggleFocusMode={toggleFocusMode}
          onToggleInNoteSearch={() => setInNoteSearchOpen((open) => !open)}
          onToggleTheme={() =>
            updateLayout((prev) => ({
              ...prev,
              theme: prev.theme === 'dark' ? 'light' : 'dark',
            }))
          }
          onTogglePin={() => {
            if (activeNote) void handleTogglePin(activeNote.path);
          }}
          onRenameActiveNote={handleRenameActiveNote}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        />

        {errorMessage && (
          <div
            role="alert"
            className="flex items-center justify-between border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-800 dark:border-red-900/50 dark:bg-red-950/50 dark:text-red-300"
          >
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="font-medium underline"
            >
              Kapat
            </button>
          </div>
        )}

        {/* Active Note In-Note Search Bar */}
        {!isHomeView && activeNote && (
          <InNoteSearchBar
            open={inNoteSearchOpen}
            query={inNoteQuery}
            caseSensitive={inNoteCaseSensitive}
            matchCount={inNoteMatches.length}
            activeMatchIndex={inNoteMatchIndex}
            onQueryChange={(q) => {
              setInNoteQuery(q);
              setInNoteMatchIndex(0);
            }}
            onToggleCaseSensitive={() => setInNoteCaseSensitive((prev) => !prev)}
            onPrev={() => jumpToInNoteMatch(inNoteMatchIndex - 1)}
            onNext={() => jumpToInNoteMatch(inNoteMatchIndex + 1)}
            onClose={() => {
              setInNoteSearchOpen(false);
              setInNoteQuery('');
            }}
          />
        )}

        {/* Main Viewport: Home Screen OR Editor / Split / Reader */}
        <main className="flex min-h-0 flex-1 overflow-hidden">
          {loading ? (
            <div className="flex flex-1 items-center justify-center text-sm text-[#8A857D] dark:text-[#7D7A73]">
              Yerel kasa yükleniyor…
            </div>
          ) : isHomeView ? (
            <HomeScreen
              vaultName={vaultInfo?.vaultName ?? 'Notis Kasa'}
              tree={tree}
              assets={assets}
              refreshing={refreshing}
              onRefreshVault={() => void refreshVault()}
              onOpenNote={(p) => void openNote(p)}
              onQuickSaveNote={handleQuickSaveNote}
              onRequestNewNote={() =>
                setNameDialog({ open: true, mode: 'note', targetFolder: '' })
              }
              onTogglePin={(p) => void handleTogglePin(p)}
            />
          ) : !activeNote ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
              <FolderOpen className="mb-3 h-8 w-8 text-[#8A857D]" />
              <h1 className="text-lg font-semibold text-[#1A1918] dark:text-[#F6F4EF]">
                Henüz açık bir not yok
              </h1>
              <p className="mt-1.5 max-w-sm text-sm text-[#5C5852] dark:text-[#A39F96]">
                Tüm notlarınız cihazınızda düz Markdown (.md) veya metin (.txt) dosyaları olarak saklanır.
              </p>
              <button
                type="button"
                onClick={() => setNameDialog({ open: true, mode: 'note', targetFolder: '' })}
                className="mt-5 flex items-center gap-2 rounded-md bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]"
              >
                <FilePlus className="h-4 w-4" />
                <span>İlk Notu Oluştur</span>
              </button>
            </div>
          ) : (
            <div ref={splitContainerRef} className="flex min-h-0 flex-1 overflow-hidden">
              {(layout.viewMode === 'write' || layout.viewMode === 'split') && (
                <MarkdownEditor
                  content={content}
                  isPlainText={activeIsPlainText}
                  editorFont={layout.editorFont}
                  showFormattingToolbar={layout.formattingToolbarOpen}
                  showLineNumbers={layout.lineNumbersVisible}
                  isSplit={layout.viewMode === 'split'}
                  splitWidthPercent={layout.viewMode === 'split' ? effectiveSplitRatio : undefined}
                  textareaRef={textareaRef}
                  onChange={handleContentChange}
                  onCursorChange={(line, column) => setCursor({ line, column })}
                  onUploadImageFile={handleUploadImageFile}
                  onPickNativeImage={handlePickNativeImage}
                />
              )}

              {layout.viewMode === 'split' && (
                <ResizeHandle
                  ariaLabel="Düzenleyici ve okuyucu bölme oranını ayarla"
                  testId="resize-split-pane"
                  valueNow={effectiveSplitRatio}
                  valueMin={MIN_SPLIT_RATIO}
                  valueMax={MAX_SPLIT_RATIO}
                  onDragDelta={handleResizeSplitBy}
                  onStep={(dir, large) =>
                    updateLayout((prev) => ({
                      ...prev,
                      splitRatio: clampSplitRatio(prev.splitRatio + dir * (large ? 5 : 2)),
                    }))
                  }
                  onReset={() => updateLayout({ splitRatio: DEFAULT_SPLIT_RATIO })}
                />
              )}

              {(layout.viewMode === 'read' || layout.viewMode === 'split') && (
                <MarkdownReader
                  content={content}
                  isPlainText={activeIsPlainText}
                  isSplit={layout.viewMode === 'split'}
                  splitWidthPercent={
                    layout.viewMode === 'split' ? 100 - effectiveSplitRatio : undefined
                  }
                  containerRef={readerContainerRef}
                  highlightQuery={inNoteSearchOpen ? inNoteQuery : ''}
                  highlightCaseSensitive={inNoteCaseSensitive}
                  activeHighlightIndex={inNoteSearchOpen ? inNoteMatchIndex : -1}
                  onToggleTask={handleToggleTask}
                  onClickWikiLink={(target) => void handleOpenOrCreateWikiLink(target)}
                />
              )}
            </div>
          )}
        </main>

        {/* Quiet Document Footer */}
        {!isHomeView && activeNote && !layout.focusMode && (
          <EditorFooter
            stats={stats}
            cursor={cursor}
            saveState={saveState}
            viewMode={layout.viewMode}
            isPlainText={activeIsPlainText}
            formattingToolbarOpen={layout.formattingToolbarOpen}
            onToggleFormattingToolbar={() =>
              updateLayout((prev) => ({
                ...prev,
                formattingToolbarOpen: !prev.formattingToolbarOpen,
              }))
            }
          />
        )}
      </div>

      {/* Right Collapsible & Resizable Sidebar */}
      {showRightSidebar && (
        <>
          <ResizeHandle
            ariaLabel="Sağ panel genişliğini ayarla"
            testId="resize-right-sidebar"
            valueNow={effectiveRightWidth}
            valueMin={MIN_RIGHT_WIDTH}
            valueMax={MAX_RIGHT_WIDTH}
            onDragDelta={handleResizeRightBy}
            onStep={(dir, large) => handleResizeRightBy(dir * (large ? 32 : 12))}
            onReset={() => updateLayout({ rightSidebarWidth: DEFAULT_RIGHT_WIDTH })}
          />
          <RightSidebar
            width={effectiveRightWidth}
            activeNote={activeNote}
            headings={headings}
            stats={stats}
            outgoingLinks={outgoingLinks}
            backlinks={backlinks}
            layout={layout}
            onJumpToHeading={handleJumpToHeading}
            onOpenNotePath={(p) => void openNote(p)}
            onCreateLinkedNote={(title) => void handleOpenOrCreateWikiLink(title)}
            onToggleFormattingToolbar={() =>
              updateLayout((prev) => ({
                ...prev,
                formattingToolbarOpen: !prev.formattingToolbarOpen,
              }))
            }
            onToggleLineNumbers={() =>
              updateLayout((prev) => ({
                ...prev,
                lineNumbersVisible: !prev.lineNumbersVisible,
              }))
            }
            onToggleFocusMode={toggleFocusMode}
            onChangeEditorFont={(font: EditorFont) => updateLayout({ editorFont: font })}
          />
        </>
      )}

      {/* Command Palette & Dialogs */}
      <CommandPalette
        open={commandPaletteOpen}
        tree={tree}
        theme={layout.theme}
        onClose={() => setCommandPaletteOpen(false)}
        onOpenHome={() => void openHomeScreen()}
        onRefreshVault={() => void refreshVault()}
        onSelectNote={(p) => void openNote(p)}
        onNewNote={() => setNameDialog({ open: true, mode: 'note', targetFolder: '' })}
        onNewFolder={() => setNameDialog({ open: true, mode: 'folder', targetFolder: '' })}
        onOpenInNoteSearch={() => {
          if (workspaceView === 'editor' && activeNote) {
            setInNoteSearchOpen(true);
          }
        }}
        onChangeViewMode={(mode) => updateLayout({ viewMode: mode })}
        onToggleLeftSidebar={() =>
          updateLayout((prev) => ({
            ...prev,
            leftSidebarOpen: !prev.leftSidebarOpen,
            focusMode: false,
          }))
        }
        onToggleRightSidebar={() =>
          updateLayout((prev) => ({
            ...prev,
            rightSidebarOpen: !prev.rightSidebarOpen,
            focusMode: false,
          }))
        }
        onToggleFocusMode={toggleFocusMode}
        onToggleTheme={() =>
          updateLayout((prev) => ({
            ...prev,
            theme: prev.theme === 'dark' ? 'light' : 'dark',
          }))
        }
      />

      <NamePromptDialog
        open={nameDialog.open}
        mode={nameDialog.mode}
        targetFolder={nameDialog.targetFolder}
        onCancel={() => setNameDialog((prev) => ({ ...prev, open: false }))}
        onSubmit={handleCreateEntry}
      />

      <DeleteConfirmDialog
        target={deleteTarget}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
}
