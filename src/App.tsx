import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { FilePlus, FolderOpen } from 'lucide-react';
import { CommandPalette } from './components/CommandPalette';
import { EditorFooter } from './components/EditorFooter';
import { HomeScreen } from './components/HomeScreen';
import { ImageLightbox } from './components/ImageLightbox';
import { ImageViewer } from './components/ImageViewer';
import { InNoteSearchBar } from './components/InNoteSearchBar';
import { LeftSidebar } from './components/LeftSidebar';
import { MarkdownEditor } from './components/MarkdownEditor';
import { MarkdownReader } from './components/MarkdownReader';
import { DeleteConfirmDialog, NamePromptDialog } from './components/ModalDialogs';
import { NotisLogo } from './components/NotisLogo';
import { PdfViewer } from './components/PdfViewer';
import { ResizeHandle } from './components/ResizeHandle';
import { RightSidebar } from './components/RightSidebar';
import { ShortcutsModal } from './components/ShortcutsModal';
import { ToastNotice, type ToastItem } from './components/ToastNotice';
import { TopBar } from './components/TopBar';
import { getVaultClient, isRunningInElectron, resolveVaultAssetUrl } from './services/vaultClient';
import type {
  BinaryFileDocument,
  EditorFont,
  NoteDocument,
  ReaderWidth,
  SearchHit,
  VaultAsset,
  VaultFileMeta,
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
  renderMarkdownToHtml,
  renderPlainTextToHtml,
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
  isImageFile,
  isPdfFile,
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
  scrollSync: true,
  editorFontSize: 15,
  focusMode: false,
  viewMode: 'split',
  editorFont: 'mono',
  readerWidth: 'wide',
  theme: typeof window !== 'undefined' && window.notisAPI?.initialTheme === 'dark' ? 'dark' : 'light',
  activeNotePath: null,
};

function clampFontSize(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 15;
  return Math.min(22, Math.max(12, Math.round(value)));
}

function normalizeReaderWidth(value: unknown): ReaderWidth {
  if (value === 'narrow' || value === 'wide' || value === 'full') return value;
  return 'wide';
}

export default function App() {
  const electronBlocked = !isRunningInElectron();

  const [vaultInfo, setVaultInfo] = useState<VaultInfo | null>(null);
  const [tree, setTree] = useState<VaultNode[]>([]);
  const [vaultVersion, setVaultVersion] = useState(0);
  const [assets, setAssets] = useState<VaultAsset[]>([]);
  const [workspaceView, setWorkspaceView] = useState<'home' | 'editor'>('home');
  const [activeNote, setActiveNote] = useState<NoteDocument | null>(null);
  const [activeImage, setActiveImage] = useState<VaultFileMeta | null>(null);
  const [activePdf, setActivePdf] = useState<BinaryFileDocument | null>(null);
  const [content, setContent] = useState('');
  const [layout, setLayout] = useState<WorkspaceLayout>(DEFAULT_LAYOUT);
  const [loading, setLoading] = useState(!electronBlocked);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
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
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [lightbox, setLightbox] = useState<{ src: string | null; alt: string }>({
    src: null,
    alt: '',
  });
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const [nameDialog, setNameDialog] = useState<{
    open: boolean;
    mode: 'note' | 'folder' | 'rename';
    targetFolder: string;
    renameNode?: VaultNode;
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
  const pendingLayoutRef = useRef<Partial<WorkspaceLayout> | null>(null);
  const openNoteReqIdRef = useRef(0);
  const toastIdRef = useRef(0);
  const activeNoteRef = useRef<NoteDocument | null>(null);
  const activeMediaRef = useRef<VaultFileMeta | null>(null);
  const scrollSyncSourceRef = useRef<'editor' | 'reader' | null>(null);
  const scrollSyncUnlockTimerRef = useRef<number | null>(null);
  const preFocusPanelsRef = useRef<{ left: boolean; right: boolean; toolbar: boolean }>({
    left: true,
    right: true,
    toolbar: true,
  });

  activeNoteRef.current = activeNote;
  activeMediaRef.current = activePdf ?? activeImage;

  const client = useMemo(() => (electronBlocked ? null : getVaultClient()), [electronBlocked]);
  const deferredContent = useDeferredValue(content);

  const showToast = useCallback((kind: ToastItem['kind'], message: string) => {
    const id = ++toastIdRef.current;
    setToasts((prev) => [...prev.slice(-3), { id, kind, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3200);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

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

  // Sync Tailwind v4 dark class on <html> atomically without staggered transition flash
  useEffect(() => {
    const root = document.documentElement;
    const isDark = layout.theme === 'dark';
    if (root.classList.contains('dark') === isDark) return;
    root.classList.add('notis-theme-switching');
    root.classList.toggle('dark', isDark);
    void root.offsetHeight;
    const raf = requestAnimationFrame(() => {
      root.classList.remove('notis-theme-switching');
    });
    return () => {
      cancelAnimationFrame(raf);
      root.classList.remove('notis-theme-switching');
    };
  }, [layout.theme]);

  const persistLayoutPatch = useCallback(
    (patch: Partial<WorkspaceLayout>) => {
      if (!client) return;
      pendingLayoutRef.current = patch;
      if (layoutTimerRef.current) window.clearTimeout(layoutTimerRef.current);
      layoutTimerRef.current = window.setTimeout(() => {
        const toSave = pendingLayoutRef.current;
        pendingLayoutRef.current = null;
        layoutTimerRef.current = null;
        if (!toSave) return;
        void client.saveLayout(toSave).catch(() => {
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

  const flushPendingWrite = useCallback(async (): Promise<boolean> => {
    if (!client || !pendingWriteRef.current) return false;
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
      if (!pendingWriteRef.current) {
        setSaveState('saved');
      }
      return true;
    } catch (err) {
      pendingWriteRef.current = { path, content: body };
      setErrorMessage(err instanceof Error ? err.message : 'Not kaydedilemedi.');
      setSaveState('dirty');
      return false;
    }
  }, [client]);

  const handleManualSave = useCallback(async () => {
    if (!activeNoteRef.current) return;
    if (pendingWriteRef.current) {
      const ok = await flushPendingWrite();
      if (ok) showToast('success', 'Not kaydedildi.');
    } else {
      showToast('info', 'Tüm değişiklikler zaten kaydedildi.');
    }
  }, [flushPendingWrite, showToast]);

  // Synchronous guaranteed flush on window close + async flush on visibility hidden
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (!client) return;
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (pendingWriteRef.current) {
        const { path, content: body } = pendingWriteRef.current;
        pendingWriteRef.current = null;
        client.writeNoteSync(path, body);
      }
      if (layoutTimerRef.current) {
        window.clearTimeout(layoutTimerRef.current);
        layoutTimerRef.current = null;
      }
      if (pendingLayoutRef.current) {
        const nextLayout = pendingLayoutRef.current;
        pendingLayoutRef.current = null;
        client.saveLayoutSync(nextLayout);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden' && pendingWriteRef.current) {
        void flushPendingWrite();
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [client, flushPendingWrite]);

  // Quietly detect external edits to the active file when returning to the app window
  useEffect(() => {
    if (!client) return;
    const handleFocus = async () => {
      const current = activeNoteRef.current;
      if (!current || pendingWriteRef.current) return;
      try {
        const diskDoc = await client.readNote(current.path);
        if (
          activeNoteRef.current?.path === current.path &&
          !pendingWriteRef.current &&
          diskDoc.updatedAt !== current.updatedAt &&
          diskDoc.content !== current.content
        ) {
          setActiveNote(diskDoc);
          setContent(diskDoc.content);
          setSaveState('saved');
          showToast('info', 'Not diskteki dış değişikliklerle güncellendi.');
        }
      } catch {
        // Ignore if file moved/deleted externally; user can refresh
      }
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [client, showToast]);

  const openNote = useCallback(
    async (relativePath: string, highlightTerm?: string) => {
      if (!client) return;
      const reqId = ++openNoteReqIdRef.current;
      await flushPendingWrite();
      try {
        if (isImageFile(relativePath)) {
          const info = await client.readFileInfo(relativePath);
          if (reqId !== openNoteReqIdRef.current) return;
          setActiveNote(null);
          setActivePdf(null);
          setActiveImage(info);
          setContent('');
          setWorkspaceView('editor');
          setSaveState('saved');
          setInNoteSearchOpen(false);
          setErrorMessage(null);
          updateLayout({ activeNotePath: info.path });
          return;
        }

        if (isPdfFile(relativePath)) {
          const pdfDoc = await client.readBinaryFile(relativePath);
          if (reqId !== openNoteReqIdRef.current) return;
          setActiveNote(null);
          setActiveImage(null);
          setActivePdf(pdfDoc);
          setContent('');
          setWorkspaceView('editor');
          setSaveState('saved');
          setInNoteSearchOpen(false);
          setErrorMessage(null);
          updateLayout({ activeNotePath: pdfDoc.path });
          return;
        }

        const doc = await client.readNote(relativePath);
        if (reqId !== openNoteReqIdRef.current) return;
        setActiveImage(null);
        setActivePdf(null);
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
        if (reqId !== openNoteReqIdRef.current) return;
        setErrorMessage(err instanceof Error ? err.message : 'Dosya açılamadı.');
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
      setVaultVersion((v) => v + 1);
      setAssets(loadedAssets);

      const paneDims = normalizePaneLayout(meta.layout);
      const mergedLayout: WorkspaceLayout = {
        ...DEFAULT_LAYOUT,
        ...meta.layout,
        ...paneDims,
        editorFontSize: clampFontSize(meta.layout?.editorFontSize),
        readerWidth: normalizeReaderWidth(meta.layout?.readerWidth),
        scrollSync: meta.layout?.scrollSync ?? true,
      };
      setLayout(mergedLayout);

      const files = flattenFiles(loadedTree);
      const noteFiles = files.filter((f) => !isImageFile(f.name) && !isPdfFile(f.name));
      const pinnedFirst = noteFiles.find((f) => f.pinned) ?? files.find((f) => f.pinned);
      const rootFirst = noteFiles.find((f) => !f.path.includes('/'));
      const preferredPath =
        mergedLayout.activeNotePath && files.some((f) => f.path === mergedLayout.activeNotePath)
          ? mergedLayout.activeNotePath
          : pinnedFirst?.path ?? rootFirst?.path ?? noteFiles[0]?.path ?? files[0]?.path ?? null;

      if (preferredPath) {
        if (isImageFile(preferredPath)) {
          const info = await client.readFileInfo(preferredPath);
          setActiveNote(null);
          setActivePdf(null);
          setActiveImage(info);
          setContent('');
          setSaveState('saved');
        } else if (isPdfFile(preferredPath)) {
          const pdfDoc = await client.readBinaryFile(preferredPath);
          setActiveNote(null);
          setActiveImage(null);
          setActivePdf(pdfDoc);
          setContent('');
          setSaveState('saved');
        } else {
          const doc = await client.readNote(preferredPath);
          setActiveImage(null);
          setActivePdf(null);
          setActiveNote(doc);
          setContent(doc.content);
          setSaveState('saved');
        }
      } else {
        setActiveNote(null);
        setActiveImage(null);
        setActivePdf(null);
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
      setVaultVersion((v) => v + 1);
      setAssets(loadedAssets);

      const current = activeNoteRef.current;
      const currentMedia = activeMediaRef.current;
      const files = flattenFiles(loadedTree);

      if (current) {
        const stillExists = files.some((f) => f.path === current.path);
        if (stillExists) {
          const reloadedDoc = await client.readNote(current.path);
          setActiveNote(reloadedDoc);
          setContent(reloadedDoc.content);
          setSaveState('saved');
        } else {
          setActiveNote(null);
          setContent('');
          setWorkspaceView('home');
          updateLayout({ activeNotePath: null });
        }
      } else if (currentMedia) {
        const matchedNode = files.find((f) => f.path === currentMedia.path);
        if (!matchedNode) {
          setActiveImage(null);
          setActivePdf(null);
          setWorkspaceView('home');
          updateLayout({ activeNotePath: null });
        } else if (isImageFile(matchedNode.path)) {
          const reloadedInfo = await client.readFileInfo(matchedNode.path);
          setActiveImage(reloadedInfo);
        } else if (isPdfFile(matchedNode.path) && matchedNode.updatedAt !== currentMedia.updatedAt) {
          const reloadedPdf = await client.readBinaryFile(matchedNode.path);
          setActivePdf(reloadedPdf);
        }
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Kasa yenilenemedi.');
    } finally {
      const elapsed = Date.now() - startedAt;
      if (elapsed < 220) {
        await new Promise((resolve) => window.setTimeout(resolve, 220 - elapsed));
      }
      setRefreshing(false);
    }
  }, [client, flushPendingWrite, updateLayout]);

  useEffect(() => {
    if (!electronBlocked) {
      void loadVault();
    }
  }, [electronBlocked, loadVault]);

  // Compute accurate backlinks using cached backend matcher — only when note or vault structure changes!
  useEffect(() => {
    if (!client || !activeNote) {
      setBacklinks([]);
      return;
    }
    let cancelled = false;
    void client
      .findBacklinks(activeNote.path, activeNote.title)
      .then((matched) => {
        if (!cancelled) setBacklinks(matched);
      })
      .catch(() => {
        if (!cancelled) setBacklinks([]);
      });
    return () => {
      cancelled = true;
    };
  }, [client, activeNote?.path, activeNote?.title, vaultVersion]);

  const handleContentChange = useCallback(
    (nextContent: string) => {
      setContent(nextContent);
      const current = activeNoteRef.current;
      if (!current || !client) return;
      setSaveState('dirty');
      pendingWriteRef.current = { path: current.path, content: nextContent };

      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        void flushPendingWrite();
      }, 350);
    },
    [client, flushPendingWrite],
  );

  const handleToggleTask = useCallback(
    (taskIndex: number) => {
      setContent((prev) => {
        const updated = toggleTaskAtIndex(prev, taskIndex);
        if (updated === prev) return prev;
        const current = activeNoteRef.current;
        if (current && client) {
          setSaveState('dirty');
          pendingWriteRef.current = { path: current.path, content: updated };
          if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
          saveTimerRef.current = window.setTimeout(() => {
            void flushPendingWrite();
          }, 250);
        }
        return updated;
      });
    },
    [client, flushPendingWrite],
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
  }, [client, searchQuery, vaultVersion]);

  const handleQuickSaveNote = useCallback(
    async (title: string, noteBody: string, openAfter: boolean) => {
      if (!client) return;
      await flushPendingWrite();
      const created = await client.createNote('', title, noteBody);
      const { tree: refreshedTree } = await client.listTree();
      setTree(refreshedTree);
      setVaultVersion((v) => v + 1);
      if (openAfter) {
        setActiveImage(null);
        setActivePdf(null);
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
      } else {
        showToast('success', `"${created.name}" oluşturuldu.`);
      }
      return created;
    },
    [client, flushPendingWrite, showToast, updateLayout],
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
        showToast('success', `Görsel eklendi: ${saved.fileName}`);
        return saved;
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Görsel eklenemedi.');
        return null;
      }
    },
    [client, showToast],
  );

  const handlePickNativeImage = useMemo(() => {
    if (!client?.pickAndSaveImage) return undefined;
    return async () => {
      try {
        const saved = await client.pickAndSaveImage!();
        if (saved) {
          const refreshedAssets = await client.listAssets().catch(() => []);
          setAssets(refreshedAssets);
          showToast('success', `Görsel eklendi: ${saved.fileName}`);
        }
        return saved;
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Görsel seçilemedi.');
        return null;
      }
    };
  }, [client, showToast]);

  const syncActiveEntryPath = useCallback(
    (
      oldPath: string,
      updated: { path: string; name: string; title: string },
      allowFolderPrefix: boolean,
    ) => {
      const remap = <T extends { path: string; name: string; title: string }>(prev: T | null): T | null => {
        if (!prev) return prev;
        if (prev.path === oldPath) {
          return { ...prev, path: updated.path, name: updated.name, title: updated.title };
        }
        if (allowFolderPrefix && prev.path.startsWith(`${oldPath}/`)) {
          return { ...prev, path: `${updated.path}${prev.path.slice(oldPath.length)}` };
        }
        return prev;
      };

      const currentActivePath = activeNoteRef.current?.path ?? activeMediaRef.current?.path;
      if (currentActivePath === oldPath) {
        updateLayout({ activeNotePath: updated.path });
      } else if (
        allowFolderPrefix &&
        currentActivePath &&
        currentActivePath.startsWith(`${oldPath}/`)
      ) {
        updateLayout({ activeNotePath: `${updated.path}${currentActivePath.slice(oldPath.length)}` });
      }

      setActiveNote((prev) => remap(prev));
      setActiveImage((prev) => remap(prev));
      setActivePdf((prev) => remap(prev));
    },
    [updateLayout],
  );

  const handleNameDialogSubmit = useCallback(
    async (name: string) => {
      if (!client) return;
      if (nameDialog.mode === 'note') {
        await flushPendingWrite();
        const created = await client.createNote(nameDialog.targetFolder, name);
        const { tree: refreshedTree } = await client.listTree();
        setTree(refreshedTree);
        setVaultVersion((v) => v + 1);
        setActiveImage(null);
        setActivePdf(null);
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
      } else if (nameDialog.mode === 'folder') {
        await client.createFolder(nameDialog.targetFolder, name);
        const { tree: refreshedTree } = await client.listTree();
        setTree(refreshedTree);
        setVaultVersion((v) => v + 1);
        setNameDialog({ open: false, mode: 'folder', targetFolder: '' });
        showToast('success', `"${name}" klasörü oluşturuldu.`);
      } else if (nameDialog.mode === 'rename' && nameDialog.renameNode) {
        const target = nameDialog.renameNode;
        await flushPendingWrite();
        const renamed = await client.renameEntry(target.path, name);
        const { tree: refreshedTree } = await client.listTree();
        setTree(refreshedTree);
        setVaultVersion((v) => v + 1);

        syncActiveEntryPath(target.path, renamed, target.type === 'folder');

        setNameDialog({ open: false, mode: 'note', targetFolder: '' });
        showToast('success', `"${renamed.name}" olarak yeniden adlandırıldı.`);
      }
    },
    [client, flushPendingWrite, nameDialog, showToast, syncActiveEntryPath, updateLayout],
  );

  const handleMoveEntry = useCallback(
    async (sourcePath: string, targetFolder: string) => {
      if (!client) return;
      await flushPendingWrite();
      try {
        const moved = await client.moveEntry(sourcePath, targetFolder);
        if (moved.path === sourcePath) return;
        const { tree: refreshedTree } = await client.listTree();
        setTree(refreshedTree);
        setVaultVersion((v) => v + 1);

        syncActiveEntryPath(sourcePath, moved, true);

        showToast(
          'success',
          targetFolder
            ? `"${moved.name}" → ${targetFolder}/ klasörüne taşındı.`
            : `"${moved.name}" kök klasöre taşındı.`,
        );
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Öğe taşınamadı.');
      }
    },
    [client, flushPendingWrite, showToast, syncActiveEntryPath],
  );

  const handleDuplicateNote = useCallback(
    async (node: VaultNode) => {
      if (!client || node.type !== 'file') return;
      await flushPendingWrite();
      try {
        const dup = await client.duplicateNote(node.path);
        const { tree: refreshedTree } = await client.listTree();
        setTree(refreshedTree);
        setVaultVersion((v) => v + 1);
        setActiveImage(null);
        setActivePdf(null);
        setActiveNote(dup);
        setContent(dup.content);
        setWorkspaceView('editor');
        setSaveState('saved');
        updateLayout({ activeNotePath: dup.path });
        showToast('success', `"${dup.name}" oluşturuldu.`);
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Not çoğaltılamadı.');
      }
    },
    [client, flushPendingWrite, showToast, updateLayout],
  );

  const handleDeleteConfirm = useCallback(async () => {
    if (!client || !deleteTarget) return;
    const targetPath = deleteTarget.path;
    const targetName = deleteTarget.name;
    const current = activeNoteRef.current;
    const currentMedia = activeMediaRef.current;
    const activePath = current?.path ?? currentMedia?.path;
    const isDeletingActive =
      Boolean(activePath) &&
      (activePath === targetPath || activePath!.startsWith(`${targetPath}/`));

    if (isDeletingActive) {
      pendingWriteRef.current = null;
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    }

    try {
      const res = await client.deleteEntry(targetPath);
      const { tree: refreshedTree } = await client.listTree();
      setTree(refreshedTree);
      setVaultVersion((v) => v + 1);
      setDeleteTarget(null);
      showToast(
        'info',
        res.trashed
          ? `"${targetName}" Çöp Kutusuna taşındı.`
          : `"${targetName}" silindi.`,
      );

      if (isDeletingActive) {
        const remaining = flattenFiles(refreshedTree);
        if (remaining.length > 0) {
          await openNote(remaining[0].path);
        } else {
          setActiveNote(null);
          setActiveImage(null);
          setActivePdf(null);
          setContent('');
          updateLayout({ activeNotePath: null });
        }
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Silme işlemi başarısız oldu.');
      setDeleteTarget(null);
    }
  }, [client, deleteTarget, openNote, showToast, updateLayout]);

  const handleRenameActiveNote = useCallback(
    async (newTitle: string) => {
      const current = activeNoteRef.current;
      const currentMedia = activeMediaRef.current;
      const target = current ?? currentMedia;
      if (!client || !target) return;
      await flushPendingWrite();
      try {
        const renamed = await client.renameEntry(target.path, newTitle);
        const { tree: refreshedTree } = await client.listTree();
        setTree(refreshedTree);
        setVaultVersion((v) => v + 1);
        setActiveNote((prev) =>
          prev && prev.path === target.path
            ? { ...prev, path: renamed.path, name: renamed.name, title: renamed.title }
            : prev,
        );
        setActiveImage((prev) =>
          prev && prev.path === target.path
            ? { ...prev, path: renamed.path, name: renamed.name, title: renamed.title }
            : prev,
        );
        setActivePdf((prev) =>
          prev && prev.path === target.path
            ? { ...prev, path: renamed.path, name: renamed.name, title: renamed.title }
            : prev,
        );
        updateLayout({ activeNotePath: renamed.path });
        showToast('success', `"${renamed.name}" olarak kaydedildi.`);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Yeniden adlandırılamadı.');
      }
    },
    [client, flushPendingWrite, showToast, updateLayout],
  );

  const handleTogglePin = useCallback(
    async (relativePath: string) => {
      if (!client) return;
      try {
        const result = await client.togglePin(relativePath);
        const { tree: refreshedTree } = await client.listTree();
        setTree(refreshedTree);
        setActiveNote((prev) =>
          prev && prev.path === relativePath ? { ...prev, pinned: result.pinned } : prev,
        );
        setActiveImage((prev) =>
          prev && prev.path === relativePath ? { ...prev, pinned: result.pinned } : prev,
        );
        setActivePdf((prev) =>
          prev && prev.path === relativePath ? { ...prev, pinned: result.pinned } : prev,
        );
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Sabitleme güncellenemedi.');
      }
    },
    [client],
  );

  const handleSavePdf = useCallback(
    async (relativePath: string, bytes: Uint8Array) => {
      if (!client) return;
      try {
        const res = await client.writeBinaryFile(relativePath, bytes);
        setActivePdf((prev) =>
          prev && prev.path === relativePath
            ? { ...prev, data: bytes, updatedAt: res.updatedAt, size: res.size }
            : prev,
        );
        setTree((prev) =>
          updateFileNodeInTree(prev, relativePath, { updatedAt: res.updatedAt, size: res.size }),
        );
        showToast('success', 'PDF değişiklikleri kaydedildi.');
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'PDF kaydedilemedi.');
        throw err;
      }
    },
    [client, showToast],
  );

  const handleSavePdfAs = useCallback(
    async (defaultName: string, bytes: Uint8Array) => {
      if (!client) return;
      try {
        const res = await client.saveBinaryFileAs(defaultName, bytes);
        if (res.exported) {
          const { tree: refreshedTree } = await client.listTree();
          setTree(refreshedTree);
          setVaultVersion((v) => v + 1);
          showToast('success', 'PDF farklı kaydedildi.');
        }
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'PDF farklı kaydedilemedi.');
      }
    },
    [client, showToast],
  );

  const handleSelectVaultFolder = useCallback(async () => {
    if (!client) return;
    try {
      await flushPendingWrite();
      const nextInfo = await client.selectVaultFolder();
      if (nextInfo) {
        await loadVault();
        showToast('success', `Kasa değiştirildi: ${nextInfo.vaultName}`);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Kasa klasörü değiştirilemedi.');
    }
  }, [client, flushPendingWrite, loadVault, showToast]);

  const handleResetPortableVault = useCallback(async () => {
    if (!client) return;
    try {
      await flushPendingWrite();
      const nextInfo = await client.resetToPortableVault();
      if (nextInfo) {
        await loadVault();
        showToast('success', 'Varsayılan taşınabilir kasaya dönüldü.');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Taşınabilir kasaya geçilemedi.');
    }
  }, [client, flushPendingWrite, loadVault, showToast]);

  const handleRevealEntry = useCallback(
    (relativePath?: string) => {
      if (!client) return;
      void client.revealInFolder(
        relativePath ?? activeNoteRef.current?.path ?? activeMediaRef.current?.path,
      );
    },
    [client],
  );

  const buildActiveExportHtml = useCallback((): string => {
    const current = activeNoteRef.current;
    if (!current) return '';
    if (isPlainTextNote(current.name)) {
      const escaped = renderPlainTextToHtml(content);
      return `<pre style="white-space:pre-wrap;font-family:ui-monospace,monospace;">${escaped}</pre>`;
    }
    return renderMarkdownToHtml(content, { resolveAssetUrl: resolveVaultAssetUrl });
  }, [content]);

  const handleExportPdf = useCallback(async () => {
    const current = activeNoteRef.current;
    if (!client || !current) return;
    setExporting(true);
    try {
      await flushPendingWrite();
      const htmlBody = buildActiveExportHtml();
      const res = await client.exportNotePdf(current.title, htmlBody, layout.theme);
      if (res.exported) {
        showToast('success', 'PDF dosyası başarıyla dışa aktarıldı.');
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'PDF dışa aktarılamadı.');
    } finally {
      setExporting(false);
    }
  }, [buildActiveExportHtml, client, flushPendingWrite, layout.theme, showToast]);

  const handleExportHtml = useCallback(async () => {
    const current = activeNoteRef.current;
    if (!client || !current) return;
    setExporting(true);
    try {
      await flushPendingWrite();
      const htmlBody = buildActiveExportHtml();
      const res = await client.exportNoteHtml(current.title, htmlBody, layout.theme);
      if (res.exported) {
        showToast('success', 'HTML belgesi başarıyla dışa aktarıldı.');
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'HTML dışa aktarılamadı.');
    } finally {
      setExporting(false);
    }
  }, [buildActiveExportHtml, client, flushPendingWrite, layout.theme, showToast]);

  const handleCopyMarkdown = useCallback(() => {
    if (!navigator.clipboard) return;
    void navigator.clipboard.writeText(content).then(() => {
      showToast('success', 'Not içeriği panoya kopyalandı.');
    });
  }, [content, showToast]);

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
      try {
        await flushPendingWrite();
        const created = await client.createNote('', target);
        const { tree: refreshedTree } = await client.listTree();
        setTree(refreshedTree);
        setVaultVersion((v) => v + 1);
        setActiveImage(null);
        setActivePdf(null);
        setActiveNote(created);
        setContent(created.content);
        setWorkspaceView('editor');
        setSaveState('saved');
        updateLayout({ activeNotePath: created.path });
        showToast('success', `"${created.name}" oluşturuldu.`);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Bağlantılı not oluşturulamadı.');
      }
    },
    [tree, openNote, client, flushPendingWrite, showToast, updateLayout],
  );

  // Synchronized Split View scrolling (guarded to avoid feedback loops)
  const syncFromEditor = useCallback(
    (fraction: number) => {
      if (!layout.scrollSync || layout.viewMode !== 'split') return;
      if (scrollSyncSourceRef.current === 'reader') return;
      const reader = readerContainerRef.current;
      if (!reader) return;
      scrollSyncSourceRef.current = 'editor';
      const maxScroll = reader.scrollHeight - reader.clientHeight;
      if (maxScroll > 0) {
        reader.scrollTop = fraction * maxScroll;
      }
      if (scrollSyncUnlockTimerRef.current) window.clearTimeout(scrollSyncUnlockTimerRef.current);
      scrollSyncUnlockTimerRef.current = window.setTimeout(() => {
        scrollSyncSourceRef.current = null;
      }, 60);
    },
    [layout.scrollSync, layout.viewMode],
  );

  const syncFromReader = useCallback(
    (fraction: number) => {
      if (!layout.scrollSync || layout.viewMode !== 'split') return;
      if (scrollSyncSourceRef.current === 'editor') return;
      const editor = textareaRef.current;
      if (!editor) return;
      scrollSyncSourceRef.current = 'reader';
      const maxScroll = editor.scrollHeight - editor.clientHeight;
      if (maxScroll > 0) {
        editor.scrollTop = fraction * maxScroll;
      }
      if (scrollSyncUnlockTimerRef.current) window.clearTimeout(scrollSyncUnlockTimerRef.current);
      scrollSyncUnlockTimerRef.current = window.setTimeout(() => {
        scrollSyncSourceRef.current = null;
      }, 60);
    },
    [layout.scrollSync, layout.viewMode],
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

      if (key === 's') {
        e.preventDefault();
        void handleManualSave();
      } else if (key === 'r') {
        e.preventDefault();
        void refreshVault();
      } else if (key === 'k' || key === 'p') {
        e.preventDefault();
        setCommandPaletteOpen((open) => !open);
      } else if (key === '/' || key === '?') {
        e.preventDefault();
        setShortcutsOpen((open) => !open);
      } else if (key === '=' || key === '+') {
        e.preventDefault();
        updateLayout((prev) => ({
          ...prev,
          editorFontSize: clampFontSize(prev.editorFontSize + 1),
        }));
      } else if (key === '-') {
        e.preventDefault();
        updateLayout((prev) => ({
          ...prev,
          editorFontSize: clampFontSize(prev.editorFontSize - 1),
        }));
      } else if (key === '0') {
        e.preventDefault();
        updateLayout({ editorFontSize: 15 });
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
    handleManualSave,
    openHomeScreen,
    refreshVault,
    toggleFocusMode,
    updateLayout,
    workspaceView,
  ]);

  // Derived document analysis (deferred for smooth 60fps typing on large documents)
  const headings = useMemo(() => extractHeadings(deferredContent), [deferredContent]);
  const stats = useMemo(() => computeDocumentStats(deferredContent), [deferredContent]);
  const outgoingLinks = useMemo(
    () =>
      extractWikiLinks(deferredContent).map((target) => ({
        target,
        matchedNode: findNoteByWikiTarget(tree, target),
      })),
    [deferredContent, tree],
  );

  if (electronBlocked) {
    return (
      <main className="flex h-full items-center justify-center bg-[#FAF9F6] p-6 text-center text-[#1A1918] dark:bg-[#121316] dark:text-[#ECEAE4]">
        <div className="max-w-md space-y-3">
          <NotisLogo className="mx-auto h-12 w-12" />
          <h1 className="text-xl font-bold tracking-tight">Notis Masaüstü Uygulaması</h1>
          <p className="text-sm text-[#5C5852] dark:text-[#A39F96]">
            Notis yalnızca Electron masaüstü uygulaması olarak çalışır. Uygulamayı başlatmak için{' '}
            <code className="font-code text-xs">pnpm run electron:start</code> komutunu kullanın.
          </p>
        </div>
      </main>
    );
  }

  const isMacElectron = vaultInfo?.platform === 'darwin';
  const isHomeView = workspaceView === 'home';
  const activeMedia: VaultFileMeta | null = activePdf ?? activeImage;
  const activeFilePath = activeNote?.path ?? activeMedia?.path ?? null;
  const activeIsPlainText = activeNote ? isPlainTextNote(activeNote.name) : false;

  const showRightSidebar = !isHomeView && !activeMedia && layout.rightSidebarOpen;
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

  const openLightbox = useCallback((src: string, alt: string) => {
    setLightbox({ src, alt });
  }, []);

  return (
    <div className="flex h-full w-full overflow-hidden bg-[#FAF9F6] text-[#1A1918] dark:bg-[#121316] dark:text-[#ECEAE4]">
      {/* Left Collapsible & Resizable Sidebar */}
      {layout.leftSidebarOpen && (
        <>
          <LeftSidebar
            width={effectiveLeftWidth}
            vaultInfo={vaultInfo}
            tree={tree}
            activeNotePath={activeFilePath}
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
            onRequestRename={(node) =>
              setNameDialog({
                open: true,
                mode: 'rename',
                targetFolder: '',
                renameNode: node,
              })
            }
            onRequestDuplicate={(node) => void handleDuplicateNote(node)}
            onMoveEntry={(src, dst) => void handleMoveEntry(src, dst)}
            onRequestDelete={(node) => setDeleteTarget(node)}
            onTogglePin={(p) => void handleTogglePin(p)}
            onSelectVaultFolder={() => void handleSelectVaultFolder()}
            onResetPortableVault={() => void handleResetPortableVault()}
            onRevealEntry={handleRevealEntry}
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
          activeMedia={activeMedia}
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
          exporting={exporting}
          isMacElectron={isMacElectron}
          onOpenHome={() => void openHomeScreen()}
          onRefreshVault={() => void refreshVault()}
          onManualSave={() => void handleManualSave()}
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
            if (activeFilePath) void handleTogglePin(activeFilePath);
          }}
          onRenameActiveNote={handleRenameActiveNote}
          onExportPdf={() => void handleExportPdf()}
          onExportHtml={() => void handleExportHtml()}
          onCopyMarkdown={handleCopyMarkdown}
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
            <div className="flex flex-1 flex-col items-center justify-center gap-3 text-sm text-[#8A857D] dark:text-[#7D7A73]">
              <NotisLogo className="h-9 w-9 animate-pulse" />
              <span>Yerel kasa yükleniyor…</span>
            </div>
          ) : isHomeView ? (
            <HomeScreen
              vaultInfo={vaultInfo}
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
              onRequestDelete={(node) => setDeleteTarget(node)}
              onRevealVault={() => handleRevealEntry('')}
              onOpenLightbox={openLightbox}
            />
          ) : activeImage ? (
            <ImageViewer file={activeImage} onRevealInFolder={handleRevealEntry} />
          ) : activePdf ? (
            <PdfViewer
              file={activePdf}
              onSavePdf={handleSavePdf}
              onSavePdfAs={handleSavePdfAs}
              onRevealInFolder={handleRevealEntry}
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
                className="mt-5 flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]"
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
                  editorFontSize={layout.editorFontSize}
                  readerWidth={layout.readerWidth}
                  showFormattingToolbar={layout.formattingToolbarOpen}
                  showLineNumbers={layout.lineNumbersVisible}
                  isSplit={layout.viewMode === 'split'}
                  splitWidthPercent={layout.viewMode === 'split' ? effectiveSplitRatio : undefined}
                  textareaRef={textareaRef}
                  onChange={handleContentChange}
                  onCursorChange={(line, column) => setCursor({ line, column })}
                  onEditorScroll={layout.viewMode === 'split' ? syncFromEditor : undefined}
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
                  content={deferredContent}
                  isPlainText={activeIsPlainText}
                  fontSize={layout.editorFontSize}
                  readerWidth={layout.readerWidth}
                  isSplit={layout.viewMode === 'split'}
                  splitWidthPercent={
                    layout.viewMode === 'split' ? 100 - effectiveSplitRatio : undefined
                  }
                  containerRef={readerContainerRef}
                  highlightQuery={inNoteSearchOpen ? inNoteQuery : ''}
                  highlightCaseSensitive={inNoteCaseSensitive}
                  activeHighlightIndex={inNoteSearchOpen ? inNoteMatchIndex : -1}
                  onReaderScroll={layout.viewMode === 'split' ? syncFromReader : undefined}
                  onToggleTask={handleToggleTask}
                  onClickWikiLink={(target) => void handleOpenOrCreateWikiLink(target)}
                  onOpenLightbox={openLightbox}
                  onCopyCodeSuccess={() => showToast('success', 'Kod panoya kopyalandı.')}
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
            onToggleScrollSync={() =>
              updateLayout((prev) => ({
                ...prev,
                scrollSync: !prev.scrollSync,
              }))
            }
            onToggleFocusMode={toggleFocusMode}
            onChangeEditorFont={(font: EditorFont) => updateLayout({ editorFont: font })}
            onChangeReaderWidth={(width: ReaderWidth) => updateLayout({ readerWidth: width })}
            onChangeFontSize={(size: number) =>
              updateLayout({ editorFontSize: clampFontSize(size) })
            }
            onOpenShortcuts={() => setShortcutsOpen(true)}
          />
        </>
      )}

      {/* Command Palette, Lightbox, Shortcuts, Toasts & Dialogs */}
      <CommandPalette
        open={commandPaletteOpen}
        tree={tree}
        theme={layout.theme}
        hasActiveNote={Boolean(activeNote)}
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
        onExportPdf={() => void handleExportPdf()}
        onExportHtml={() => void handleExportHtml()}
        onSelectVaultFolder={() => void handleSelectVaultFolder()}
        onRevealVault={() => handleRevealEntry('')}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />

      <NamePromptDialog
        open={nameDialog.open}
        mode={nameDialog.mode}
        targetFolder={nameDialog.targetFolder}
        initialValue={nameDialog.renameNode?.title ?? ''}
        renameTargetType={nameDialog.renameNode?.type ?? 'file'}
        onCancel={() => setNameDialog((prev) => ({ ...prev, open: false }))}
        onSubmit={handleNameDialogSubmit}
      />

      <DeleteConfirmDialog
        target={deleteTarget}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
      />

      <ShortcutsModal
        open={shortcutsOpen}
        isMac={isMacElectron}
        onClose={() => setShortcutsOpen(false)}
      />

      <ImageLightbox
        src={lightbox.src}
        alt={lightbox.alt}
        onClose={() => setLightbox({ src: null, alt: '' })}
      />

      <ToastNotice toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
