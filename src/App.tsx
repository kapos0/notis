import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Columns2,
  Eye,
  FilePlus2,
  FileStack,
  FileText,
  GitFork,
  Loader2,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRight,
  PenLine,
  X,
  Zap,
} from 'lucide-react';
import { MarkdownWorkspace } from './components/MarkdownWorkspace';
import { MindMapWorkspace } from './components/MindMapWorkspace';
import { NoteTemplatesModal } from './components/NoteTemplatesModal';
import { QuickCaptureModal } from './components/QuickCaptureModal';
import { RightInspector } from './components/RightInspector';
import { Sidebar } from './components/Sidebar';
import { VaultInfoModal } from './components/VaultInfoModal';
import type {
  BacklinkMatch,
  EditorViewMode,
  MindMapData,
  VaultFileType,
  VaultItem,
} from './types/vault';
import {
  extractHeadings,
  extractTags,
  extractWikiLinks,
  getNoteSnippetForLink,
} from './utils/markdownUtils';
import {
  createInitialMindMap,
  markdownToMindMap,
  mindMapToMarkdown,
  parseMindMapJson,
} from './utils/mindMapUtils';
import {
  buildQuickCaptureTarget,
  type QuickCaptureMode,
} from './utils/quickCaptureUtils';
import {
  applyNoteTemplate,
  buildCustomTemplateTarget,
  buildTemplateList,
  type NoteTemplate,
} from './utils/templateUtils';
import {
  chooseElectronVaultFolder,
  createVaultFolder,
  deleteVaultFile,
  fetchVaultIndex,
  isElectronRuntime,
  openElectronVaultInExplorer,
  renameVaultFile,
  saveVaultFile,
} from './utils/vaultStorage';

const upsertVaultItem = (prev: VaultItem[], nextItem: VaultItem): VaultItem[] => {
  const exists = prev.some((f) => f.path === nextItem.path);
  return (exists
    ? prev.map((f) => (f.path === nextItem.path ? nextItem : f))
    : [...prev, nextItem]
  ).sort((a, b) => a.path.localeCompare(b.path, 'tr'));
};

export default function App() {
  const [vaultPath, setVaultPath] = useState<string>('');
  const [files, setFiles] = useState<VaultItem[]>([]);
  const [folders, setFolders] = useState<string[]>([]);
  const [contentsByPath, setContentsByPath] = useState<Record<string, string>>({});
  const [openTabs, setOpenTabs] = useState<string[]>([]);
  const [activePath, setActivePath] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<'saving' | 'saved' | 'error'>('saved');
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | VaultFileType>('all');
  const [viewMode, setViewMode] = useState<EditorViewMode>('split');

  const [showSidebar, setShowSidebar] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('notis-sidebar-open');
      if (saved === 'false') return false;
    }
    return true;
  });
  const [showMobileSidebar, setShowMobileSidebar] = useState(false);
  const [showRightPanel, setShowRightPanel] = useState(true);
  const [showVaultModal, setShowVaultModal] = useState(false);
  const [showQuickCapture, setShowQuickCapture] = useState(false);
  const [templatesModal, setTemplatesModal] = useState<{
    isOpen: boolean;
    initialMode: 'browse' | 'create';
  }>({ isOpen: false, initialMode: 'browse' });
  const [quickCaptureNotice, setQuickCaptureNotice] = useState<string | null>(null);
  const [jumpHeadingSignal, setJumpHeadingSignal] = useState<{
    id: string;
    seq: number;
  } | null>(null);

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('notis-theme');
      if (saved === 'light' || saved === 'dark') return saved;
    }
    return 'dark';
  });

  const saveTimersRef = useRef<Map<string, number>>(new Map());
  const pendingSavesRef = useRef<Map<string, string>>(new Map());

  const clearPendingSaveTimer = useCallback((filePath: string) => {
    const timer = saveTimersRef.current.get(filePath);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      saveTimersRef.current.delete(filePath);
    }
    pendingSavesRef.current.delete(filePath);
  }, []);

  const flushPendingSaves = useCallback(async () => {
    const pendingEntries = Array.from(pendingSavesRef.current.entries());
    if (pendingEntries.length === 0) return;

    saveTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    saveTimersRef.current.clear();
    pendingSavesRef.current.clear();

    setSaveState('saving');
    try {
      await Promise.all(
        pendingEntries.map(async ([filePath, content]) => {
          const savedItem = await saveVaultFile(filePath, content);
          setFiles((prev) =>
            prev.map((f) =>
              f.path === filePath
                ? { ...f, updatedAt: savedItem.updatedAt, size: savedItem.size }
                : f
            )
          );
        })
      );
      if (saveTimersRef.current.size === 0) {
        setSaveState('saved');
        setLastSavedAt(new Date());
      }
    } catch (err) {
      pendingEntries.forEach(([filePath, content]) => {
        pendingSavesRef.current.set(filePath, content);
      });
      setSaveState('error');
      setErrorMessage(err instanceof Error ? err.message : 'Kaydetme hatası.');
    }
  }, []);

  useEffect(() => {
    const timers = saveTimersRef.current;
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void flushPendingSaves();
      }
    };
    const handleBeforeUnload = () => {
      if (pendingSavesRef.current.size === 0) return;
      void flushPendingSaves();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, [flushPendingSaves]);

  useEffect(() => {
    window.localStorage.setItem('notis-sidebar-open', String(showSidebar));
  }, [showSidebar]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem('notis-theme', theme);
  }, [theme]);

  // Global shortcuts: Quick Capture (Ctrl/Cmd+J or Alt+N), Save (Ctrl/Cmd+S), Sidebar Toggle (Ctrl/Cmd+B)
  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (((e.ctrlKey || e.metaKey) && key === 'j') || (e.altKey && key === 'n')) {
        e.preventDefault();
        setShowQuickCapture(true);
      } else if ((e.ctrlKey || e.metaKey) && key === 's') {
        e.preventDefault();
        void flushPendingSaves();
      } else if ((e.ctrlKey || e.metaKey) && key === 'b') {
        e.preventDefault();
        if (window.innerWidth < 768) {
          setShowMobileSidebar((prev) => !prev);
        } else {
          setShowSidebar((prev) => !prev);
        }
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, [flushPendingSaves]);

  const applyVaultData = useCallback(
    (data: {
      vaultPath: string;
      files: VaultItem[];
      folders: string[];
      contentsByPath: Record<string, string>;
    }) => {
      setVaultPath(data.vaultPath);
      setFiles(data.files);
      setFolders(data.folders);
      setContentsByPath(data.contentsByPath);

      setActivePath((prev) => {
        if (prev && data.files.some((f) => f.path === prev)) return prev;
        const welcome = data.files.find((f) => f.path === 'Hoş Geldiniz.md');
        const initial = welcome?.path || data.files[0]?.path || null;
        if (initial) {
          setOpenTabs((tabs) => (tabs.includes(initial) ? tabs : [...tabs, initial]));
        }
        return initial;
      });
    },
    []
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        setIsLoading(true);
        const data = await fetchVaultIndex();
        if (!active) return;
        applyVaultData(data);
        setErrorMessage(null);
      } catch (err) {
        if (!active) return;
        setErrorMessage(
          err instanceof Error ? err.message : 'Yerel not kasası yüklenemedi.'
        );
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [applyVaultData]);

  const openFileInTab = useCallback((filePath: string) => {
    setOpenTabs((prev) => (prev.includes(filePath) ? prev : [...prev, filePath]));
    setActivePath(filePath);
  }, []);

  const closeTab = (filePath: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setOpenTabs((prev) => {
      const next = prev.filter((p) => p !== filePath);
      if (activePath === filePath) {
        const idx = prev.indexOf(filePath);
        const fallback = next[Math.min(idx, next.length - 1)] || null;
        setActivePath(fallback);
      }
      return next;
    });
  };

  const handleChangeContent = useCallback(
    (nextContent: string) => {
      if (!activePath) return;
      const targetPath = activePath;
      setContentsByPath((prev) => ({ ...prev, [targetPath]: nextContent }));
      setSaveState('saving');

      clearPendingSaveTimer(targetPath);
      pendingSavesRef.current.set(targetPath, nextContent);

      const timer = window.setTimeout(async () => {
        saveTimersRef.current.delete(targetPath);
        pendingSavesRef.current.delete(targetPath);
        try {
          const savedItem = await saveVaultFile(targetPath, nextContent);
          setFiles((prev) =>
            prev.map((f) =>
              f.path === targetPath
                ? { ...f, updatedAt: savedItem.updatedAt, size: savedItem.size }
                : f
            )
          );
          if (saveTimersRef.current.size === 0) {
            setSaveState('saved');
            setLastSavedAt(new Date());
          }
        } catch (err) {
          pendingSavesRef.current.set(targetPath, nextContent);
          setSaveState('error');
          setErrorMessage(err instanceof Error ? err.message : 'Kaydetme hatası.');
        }
      }, 320);

      saveTimersRef.current.set(targetPath, timer);
    },
    [activePath, clearPendingSaveTimer]
  );

  const deferredContentsByPath = useDeferredValue(contentsByPath);

  const templates = useMemo(
    () => buildTemplateList(files, deferredContentsByPath),
    [deferredContentsByPath, files]
  );

  const handleCreateFile = useCallback(
    async (
      rawName: string,
      type: VaultFileType,
      folder = '',
      templateId?: string
    ) => {
      const sanitized = rawName.replace(/[\\/:*?"<>|]/g, '-').trim();
      if (!sanitized) return;

      const ext = type === 'mindmap' ? '.mindmap.json' : '.md';
      const baseName = sanitized.endsWith(ext)
        ? sanitized.slice(0, -ext.length)
        : sanitized;
      const relPath = folder ? `${folder}/${baseName}${ext}` : `${baseName}${ext}`;

      if (files.some((f) => f.path.toLocaleLowerCase('tr-TR') === relPath.toLocaleLowerCase('tr-TR'))) {
        openFileInTab(relPath);
        return;
      }

      let initialContent: string;
      if (type === 'mindmap') {
        initialContent = JSON.stringify(createInitialMindMap(baseName), null, 2);
      } else {
        const selectedTemplate = templateId
          ? templates.find((t) => t.id === templateId)
          : undefined;
        initialContent = selectedTemplate
          ? applyNoteTemplate(selectedTemplate.content, { title: baseName })
          : `# ${baseName}\n\n`;
      }

      try {
        const saved = await saveVaultFile(relPath, initialContent);
        const newItem: VaultItem = {
          path: relPath,
          name: saved.name || baseName,
          folder,
          type,
          updatedAt: saved.updatedAt,
          size: saved.size,
        };
        setFiles((prev) => upsertVaultItem(prev, newItem));
        if (folder && !folders.includes(folder)) {
          setFolders((prev) => [...prev, folder].sort((a, b) => a.localeCompare(b, 'tr')));
        }
        setContentsByPath((prev) => ({ ...prev, [relPath]: initialContent }));
        openFileInTab(relPath);
        setSaveState('saved');
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Dosya oluşturulamadı.');
      }
    },
    [files, folders, openFileInTab, templates]
  );

  const handleCreateNoteFromTemplate = useCallback(
    async (noteTitle: string, template: NoteTemplate) => {
      const sanitized = noteTitle.replace(/[\\/:*?"<>|]/g, '-').trim() || template.name;
      let candidateName = sanitized;
      let counter = 2;
      while (
        files.some(
          (f) => f.path.toLocaleLowerCase('tr-TR') === `${candidateName}.md`.toLocaleLowerCase('tr-TR')
        )
      ) {
        candidateName = `${sanitized} ${counter++}`;
      }
      const initialContent = applyNoteTemplate(template.content, {
        title: candidateName,
      });
      const relPath = `${candidateName}.md`;
      const saved = await saveVaultFile(relPath, initialContent);
      setFiles((prev) =>
        upsertVaultItem(prev, {
          path: relPath,
          name: saved.name || candidateName,
          folder: '',
          type: 'markdown',
          updatedAt: saved.updatedAt,
          size: saved.size,
        })
      );
      setContentsByPath((prev) => ({ ...prev, [relPath]: initialContent }));
      openFileInTab(relPath);
      setSaveState('saved');
    },
    [files, openFileInTab]
  );

  const handleSaveCustomTemplate = useCallback(
    async (name: string, content: string): Promise<string> => {
      const target = buildCustomTemplateTarget(name, content);
      clearPendingSaveTimer(target.relPath);
      const saved = await saveVaultFile(target.relPath, target.content);

      setFolders((prev) =>
        prev.includes(target.folder)
          ? prev
          : [...prev, target.folder].sort((a, b) => a.localeCompare(b, 'tr'))
      );
      setFiles((prev) =>
        upsertVaultItem(prev, {
          path: target.relPath,
          name: saved.name || target.name,
          folder: target.folder,
          type: 'markdown',
          updatedAt: saved.updatedAt,
          size: saved.size,
        })
      );
      setContentsByPath((prev) => ({ ...prev, [target.relPath]: target.content }));
      setSaveState('saved');
      return target.relPath;
    },
    [clearPendingSaveTimer]
  );

  const handleCreateFolder = useCallback(async (folderPath: string) => {
    const cleaned = folderPath.replace(/[\\:*?"<>|]/g, '-').trim();
    if (!cleaned) return;
    try {
      await createVaultFolder(cleaned);
      setFolders((prev) =>
        prev.includes(cleaned)
          ? prev
          : [...prev, cleaned].sort((a, b) => a.localeCompare(b, 'tr'))
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Klasör oluşturulamadı.');
    }
  }, []);

  const handleRenameFile = useCallback(
    async (oldPath: string, newDisplayName: string) => {
      const item = files.find((f) => f.path === oldPath);
      if (!item) return;
      const sanitized = newDisplayName.replace(/[\\/:*?"<>|]/g, '-').trim();
      if (!sanitized || sanitized === item.name) return;

      clearPendingSaveTimer(oldPath);
      const ext = item.type === 'mindmap' ? '.mindmap.json' : '.md';
      const newPath = item.folder ? `${item.folder}/${sanitized}${ext}` : `${sanitized}${ext}`;
      try {
        await renameVaultFile(oldPath, newPath);

        setFiles((prev) =>
          prev
            .map((f) =>
              f.path === oldPath ? { ...f, path: newPath, name: sanitized } : f
            )
            .sort((a, b) => a.path.localeCompare(b.path, 'tr'))
        );
        setContentsByPath((prev) => {
          const next = { ...prev };
          next[newPath] = next[oldPath] || '';
          delete next[oldPath];
          return next;
        });
        setOpenTabs((prev) => prev.map((p) => (p === oldPath ? newPath : p)));
        setActivePath((prev) => (prev === oldPath ? newPath : prev));
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Dosya yeniden adlandırılamadı.');
      }
    },
    [clearPendingSaveTimer, files]
  );

  const handleDeleteFile = useCallback(
    async (filePath: string) => {
      clearPendingSaveTimer(filePath);
      try {
        await deleteVaultFile(filePath);
        setFiles((prev) => prev.filter((f) => f.path !== filePath));
        setContentsByPath((prev) => {
          const next = { ...prev };
          delete next[filePath];
          return next;
        });
        setOpenTabs((prev) => {
          const next = prev.filter((p) => p !== filePath);
          setActivePath((curr) => (curr === filePath ? next[0] || null : curr));
          return next;
        });
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Dosya silinemedi.');
      }
    },
    [clearPendingSaveTimer]
  );

  const handleOpenWikiLink = useCallback(
    async (targetName: string) => {
      const normalized = targetName.toLocaleLowerCase('tr-TR').replace(/\.md$/, '');
      const existing = files.find((f) => {
        if (f.type !== 'markdown') return false;
        const byName = f.name.toLocaleLowerCase('tr-TR') === normalized;
        const byPath =
          f.path.replace(/\.md$/i, '').toLocaleLowerCase('tr-TR') === normalized;
        return byName || byPath;
      });

      if (existing) {
        openFileInTab(existing.path);
        return;
      }

      // Create missing linked note automatically just like Obsidian
      await handleCreateFile(targetName, 'markdown', '');
    },
    [files, handleCreateFile, openFileInTab]
  );

  const handleConvertNoteToMindMap = async () => {
    if (!activePath) return;
    const item = files.find((f) => f.path === activePath);
    if (!item || item.type !== 'markdown') return;

    const mdContent = contentsByPath[activePath] || '';
    const mapData = markdownToMindMap(item.name, mdContent);
    const folder = 'Zihin Haritaları';
    const targetPath = `${folder}/${item.name}.mindmap.json`;
    const serialized = JSON.stringify(mapData, null, 2);

    try {
      const saved = await saveVaultFile(targetPath, serialized);
      if (!folders.includes(folder)) {
        setFolders((prev) => [...prev, folder].sort((a, b) => a.localeCompare(b, 'tr')));
      }
      setFiles((prev) =>
        upsertVaultItem(prev, {
          path: targetPath,
          name: saved.name || item.name,
          folder,
          type: 'mindmap',
          updatedAt: saved.updatedAt,
          size: saved.size,
        })
      );
      setContentsByPath((prev) => ({ ...prev, [targetPath]: serialized }));
      openFileInTab(targetPath);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Zihin haritası oluşturulamadı.');
    }
  };

  const handleExportMindMapToMarkdown = async (data: MindMapData) => {
    if (!activePath) return;
    const item = files.find((f) => f.path === activePath);
    const baseName = item ? `${item.name} Notu` : 'Zihin Haritası Notu';
    const mdContent = mindMapToMarkdown(item?.name || 'Zihin Haritası', data);
    const targetPath = `${baseName}.md`;

    try {
      const saved = await saveVaultFile(targetPath, mdContent);
      setFiles((prev) =>
        upsertVaultItem(prev, {
          path: targetPath,
          name: saved.name || baseName,
          folder: '',
          type: 'markdown',
          updatedAt: saved.updatedAt,
          size: saved.size,
        })
      );
      setContentsByPath((prev) => ({ ...prev, [targetPath]: mdContent }));
      openFileInTab(targetPath);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Markdown notuna aktarılamadı.');
    }
  };

  const handleChooseElectronFolder = async () => {
    try {
      await flushPendingSaves();
      const data = await chooseElectronVaultFolder();
      if (data) {
        setOpenTabs([]);
        setActivePath(null);
        applyVaultData(data);
        setShowVaultModal(false);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Klasör seçilemedi.');
    }
  };

  const handleOpenElectronVaultFolder = async () => {
    try {
      await openElectronVaultInExplorer();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Klasör açılamadı.');
    }
  };

  const handleQuickCaptureSubmit = async (params: {
    mode: QuickCaptureMode;
    text: string;
    title: string;
    isTask: boolean;
    openAfterSave: boolean;
  }) => {
    const initialTarget = buildQuickCaptureTarget({
      mode: params.mode,
      text: params.text,
      title: params.title,
      isTask: params.isTask,
    });

    const existingContent = contentsByPath[initialTarget.relPath];
    const finalTarget = existingContent
      ? buildQuickCaptureTarget({
          mode: params.mode,
          text: params.text,
          title: params.title,
          isTask: params.isTask,
          existingContent,
        })
      : initialTarget;

    clearPendingSaveTimer(finalTarget.relPath);

    const saved = await saveVaultFile(finalTarget.relPath, finalTarget.content);

    setFolders((prev) =>
      prev.includes(finalTarget.folder)
        ? prev
        : [...prev, finalTarget.folder].sort((a, b) => a.localeCompare(b, 'tr'))
    );

    setFiles((prev) =>
      upsertVaultItem(prev, {
        path: finalTarget.relPath,
        name: saved.name || finalTarget.name,
        folder: finalTarget.folder,
        type: 'markdown',
        updatedAt: saved.updatedAt,
        size: saved.size,
      })
    );

    setContentsByPath((prev) => ({
      ...prev,
      [finalTarget.relPath]: finalTarget.content,
    }));

    setSaveState('saved');
    setQuickCaptureNotice(`${finalTarget.relPath} konumuna eklendi`);
    window.setTimeout(() => {
      setQuickCaptureNotice((current) =>
        current === `${finalTarget.relPath} konumuna eklendi` ? null : current
      );
    }, 3200);

    if (params.openAfterSave) {
      openFileInTab(finalTarget.relPath);
    }
  };

  // Search filter across filenames + full content + #tags
  const sidebarFiles = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('tr-TR');
    if (!q) return files;
    return files.filter((file) => {
      if (file.name.toLocaleLowerCase('tr-TR').includes(q)) return true;
      if (file.path.toLocaleLowerCase('tr-TR').includes(q)) return true;
      const body = (deferredContentsByPath[file.path] || '').toLocaleLowerCase('tr-TR');
      return body.includes(q);
    });
  }, [deferredContentsByPath, files, searchQuery]);

  const activeFile = useMemo(
    () => files.find((f) => f.path === activePath) ?? null,
    [files, activePath]
  );

  const activeContent = activePath ? contentsByPath[activePath] ?? '' : '';
  const deferredActiveContent = useDeferredValue(activeContent);

  const markdownFiles = useMemo(
    () => files.filter((f) => f.type === 'markdown'),
    [files]
  );

  const activeHeadings = useMemo(() => {
    if (!activeFile || activeFile.type !== 'markdown') return [];
    return extractHeadings(deferredActiveContent);
  }, [activeFile, deferredActiveContent]);

  const activeTags = useMemo(() => {
    if (!activeFile || activeFile.type !== 'markdown') return [];
    return extractTags(deferredActiveContent);
  }, [activeFile, deferredActiveContent]);

  const allVaultTags = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const file of markdownFiles) {
      const tags = extractTags(deferredContentsByPath[file.path] || '');
      for (const t of tags) {
        const norm = t.toLocaleLowerCase('tr-TR');
        if (!seen.has(norm)) {
          seen.add(norm);
          list.push(t);
        }
      }
    }
    return list.sort((a, b) => a.localeCompare(b, 'tr'));
  }, [deferredContentsByPath, markdownFiles]);

  const backlinks: BacklinkMatch[] = useMemo(() => {
    if (!activeFile) return [];
    const targetNameNorm = activeFile.name.toLocaleLowerCase('tr-TR');
    const targetPathNoExt = activeFile.path
      .replace(/\.(md|mindmap\.json)$/i, '')
      .toLocaleLowerCase('tr-TR');

    const matches: BacklinkMatch[] = [];
    for (const file of files) {
      if (file.path === activeFile.path) continue;
      const raw = deferredContentsByPath[file.path] || '';

      if (file.type === 'markdown') {
        const links = extractWikiLinks(raw);
        const hitsTarget = links.some((l) => {
          const ln = l.toLocaleLowerCase('tr-TR').replace(/\.md$/, '');
          return ln === targetNameNorm || ln === targetPathNoExt;
        });
        if (hitsTarget) {
          matches.push({
            sourcePath: file.path,
            sourceName: file.name,
            sourceType: 'markdown',
            snippet: getNoteSnippetForLink(raw, activeFile.name),
          });
        }
      } else if (file.type === 'mindmap') {
        const mm = parseMindMapJson(raw, file.name);
        const linkedNodes = mm.nodes.filter((n) => n.notePath === activeFile.path);
        if (linkedNodes.length > 0) {
          matches.push({
            sourcePath: file.path,
            sourceName: file.name,
            sourceType: 'mindmap',
            snippet: `Bağlı düğüm: ${linkedNodes.map((n) => n.label).join(', ')}`,
          });
        }
      }
    }
    return matches;
  }, [activeFile, deferredContentsByPath, files]);

  const handleToggleTheme = useCallback(
    () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')),
    []
  );
  const handleOpenVaultModal = useCallback(() => setShowVaultModal(true), []);
  const handleToggleSidebar = useCallback(() => setShowSidebar((s) => !s), []);
  const handleCloseMobileSidebar = useCallback(() => setShowMobileSidebar(false), []);
  const handleOpenTemplatesModal = useCallback(
    (initialMode: 'browse' | 'create' = 'browse') =>
      setTemplatesModal({ isOpen: true, initialMode }),
    []
  );
  const handleCloseTemplatesModal = useCallback(
    () => setTemplatesModal((prev) => ({ ...prev, isOpen: false })),
    []
  );
  const handleJumpToHeading = useCallback(
    (id: string) => {
      if (viewMode === 'edit') setViewMode('split');
      setJumpHeadingSignal((prev) => ({ id, seq: (prev?.seq || 0) + 1 }));
    },
    [viewMode]
  );
  const handleSelectTag = useCallback(
    (tag: string) => setSearchQuery(`#${tag}`),
    []
  );
  const handleCloseRightPanel = useCallback(() => setShowRightPanel(false), []);
  const handleInsertTemplateIntoActive = useCallback(
    (templateContent: string) => {
      if (!activeFile || activeFile.type !== 'markdown') return;
      const trimmed = activeContent.trim();
      const isDefaultEmptyHeading = /^#\s+[^\n]+$/.test(trimmed);
      const next =
        !trimmed || isDefaultEmptyHeading
          ? templateContent
          : `${activeContent.replace(/\s+$/, '')}\n\n${templateContent}`;
      handleChangeContent(next);
    },
    [activeContent, activeFile, handleChangeContent]
  );

  const lastSavedLabel = useMemo(() => {
    if (!lastSavedAt) return null;
    return lastSavedAt.toLocaleTimeString('tr-TR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }, [lastSavedAt]);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#F8F9FA] text-zinc-900 dark:bg-[#131416] dark:text-[#ECECEE]">
      <Sidebar
        files={sidebarFiles}
        folders={folders}
        activePath={activePath}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        typeFilter={typeFilter}
        onTypeFilterChange={setTypeFilter}
        onSelectFile={openFileInTab}
        onCreateFile={handleCreateFile}
        onCreateFolder={handleCreateFolder}
        onRenameFile={handleRenameFile}
        onDeleteFile={handleDeleteFile}
        templates={templates}
        onOpenTemplatesModal={handleOpenTemplatesModal}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onOpenVaultModal={handleOpenVaultModal}
        isCollapsed={!showSidebar}
        onToggleCollapse={handleToggleSidebar}
        isOpenMobile={showMobileSidebar}
        onCloseMobile={handleCloseMobileSidebar}
      />

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Bar + Tabs */}
        <header className="flex flex-col border-b border-zinc-200 bg-[#F4F5F7] dark:border-zinc-800/90 dark:bg-[#18191C]">
          <div className="flex items-center justify-between gap-2 px-3 py-1.5">
            {/* Left Sidebar Toggles + Tab Strip */}
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowMobileSidebar((prev) => !prev)}
                aria-label="Kasa menüsünü aç veya kapat"
                aria-expanded={showMobileSidebar}
                className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-200 md:hidden dark:hover:bg-white/10"
              >
                <Menu className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleToggleSidebar}
                aria-label={showSidebar ? 'Sol paneli gizle' : 'Sol paneli aç'}
                aria-expanded={showSidebar}
                title={showSidebar ? 'Sol Paneli Kapat (Ctrl+B)' : 'Sol Paneli Aç (Ctrl+B)'}
                data-testid="sidebar-toggle-button"
                className={`hidden rounded-md p-1.5 transition-colors md:inline-flex ${
                  showSidebar
                    ? 'text-zinc-500 hover:bg-zinc-200 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-zinc-100'
                    : 'bg-indigo-500/15 text-indigo-600 hover:bg-indigo-500/25 dark:text-indigo-300'
                }`}
              >
                {showSidebar ? (
                  <PanelLeftClose className="h-4 w-4" />
                ) : (
                  <PanelLeftOpen className="h-4 w-4" />
                )}
              </button>

              {/* Open File Tabs */}
              <div
                role="tablist"
                aria-label="Açık sekmeler"
                className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
              >
                {openTabs.map((tabPath) => {
                  const tabItem = files.find((f) => f.path === tabPath);
                  if (!tabItem) return null;
                  const isActive = tabPath === activePath;
                  return (
                    <div
                      key={tabPath}
                      role="tab"
                      aria-selected={isActive}
                      className={`group flex max-w-[190px] shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                        isActive
                          ? 'border-zinc-300 bg-white font-medium text-zinc-900 shadow-2xs dark:border-zinc-700/80 dark:bg-[#131416] dark:text-zinc-100'
                          : 'border-transparent text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-white/5 dark:hover:text-zinc-200'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActivePath(tabPath)}
                        className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                      >
                        {tabItem.type === 'mindmap' ? (
                          <GitFork className="h-3 w-3 shrink-0 text-amber-500" />
                        ) : (
                          <FileText className="h-3 w-3 shrink-0 text-indigo-500" />
                        )}
                        <span className="truncate">{tabItem.name}</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => closeTab(tabPath, e)}
                        aria-label={`${tabItem.name} sekmesini kapat`}
                        className="rounded p-0.5 text-zinc-400 opacity-70 hover:bg-zinc-200 hover:text-zinc-900 hover:opacity-100 dark:hover:bg-white/10 dark:hover:text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right Controls: Auto-Save Indicator, Quick Capture, View Switch, Inspector Toggle */}
            <div className="flex shrink-0 items-center gap-2">
              {quickCaptureNotice ? (
                <span className="hidden text-[11px] font-medium text-indigo-600 dark:text-indigo-400 lg:inline whitespace-nowrap">
                  {quickCaptureNotice}
                </span>
              ) : (
                activeFile && (
                  <button
                    type="button"
                    onClick={() => void flushPendingSaves()}
                    role="status"
                    aria-live="polite"
                    data-testid="autosave-indicator"
                    title={
                      saveState === 'saving'
                        ? 'Değişiklikler otomatik olarak kaydediliyor...'
                        : saveState === 'error'
                        ? 'Kaydetme başarısız oldu. Tekrar denemek için tıklayın.'
                        : lastSavedLabel
                        ? `Otomatik kayıt aktif · Son kayıt: ${lastSavedLabel} (Anında kaydet: Ctrl+S)`
                        : isElectronRuntime()
                        ? 'Otomatik kayıt aktif · Yerel diske kaydedildi (Ctrl+S)'
                        : 'Otomatik kayıt aktif · Yerel kasaya kaydedildi (Ctrl+S)'
                    }
                    className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      saveState === 'saving'
                        ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                        : saveState === 'error'
                        ? 'bg-rose-500/15 text-rose-700 hover:bg-rose-500/25 dark:text-rose-300'
                        : 'text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-white/5 dark:hover:text-zinc-200'
                    }`}
                  >
                    {saveState === 'saving' ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-500" />
                        <span className="hidden sm:inline">Kaydediliyor...</span>
                      </>
                    ) : saveState === 'error' ? (
                      <>
                        <AlertCircle className="h-3.5 w-3.5 text-rose-500" />
                        <span className="hidden sm:inline">Kaydedilemedi · Tekrar dene</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                        <span className="hidden sm:inline">
                          Otomatik kaydedildi
                          {lastSavedLabel && (
                            <span className="hidden xl:inline text-zinc-400 dark:text-zinc-500 tabular-nums">
                              {' '}· {lastSavedLabel}
                            </span>
                          )}
                        </span>
                      </>
                    )}
                  </button>
                )
              )}

              <button
                type="button"
                onClick={() => setShowQuickCapture(true)}
                aria-label="Hızlı Not Al"
                title="Hızlı Not Al (Ctrl+J)"
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition-colors hover:border-indigo-500/50 hover:text-indigo-600 dark:border-zinc-700/80 dark:bg-[#23252C] dark:text-zinc-200 dark:hover:border-indigo-400/50 dark:hover:text-indigo-300 whitespace-nowrap shrink-0"
              >
                <Zap className="h-3 w-3 text-indigo-500" />
                <span>Hızlı Not</span>
              </button>

              {activeFile?.type === 'markdown' && (
                <div
                  role="group"
                  aria-label="Görünüm modu"
                  className="flex items-center rounded-lg border border-zinc-200 bg-zinc-100 p-0.5 dark:border-zinc-800 dark:bg-[#131416]"
                >
                  <button
                    type="button"
                    onClick={() => setViewMode('edit')}
                    aria-pressed={viewMode === 'edit'}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      viewMode === 'edit'
                        ? 'bg-white text-zinc-900 shadow-xs dark:bg-[#23252C] dark:text-zinc-100'
                        : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                    }`}
                  >
                    <PenLine className="h-3 w-3" />
                    <span className="hidden sm:inline">Düzenle</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('split')}
                    aria-pressed={viewMode === 'split'}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      viewMode === 'split'
                        ? 'bg-white text-zinc-900 shadow-xs dark:bg-[#23252C] dark:text-zinc-100'
                        : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                    }`}
                  >
                    <Columns2 className="h-3 w-3" />
                    <span className="hidden sm:inline">Bölünmüş</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('preview')}
                    aria-pressed={viewMode === 'preview'}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      viewMode === 'preview'
                        ? 'bg-white text-zinc-900 shadow-xs dark:bg-[#23252C] dark:text-zinc-100'
                        : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                    }`}
                  >
                    <Eye className="h-3 w-3" />
                    <span className="hidden sm:inline">Önizleme</span>
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowRightPanel((r) => !r)}
                aria-label={showRightPanel ? 'Sayfa bilgisini gizle' : 'Sayfa bilgisini göster'}
                title="Sayfa Bilgisi & Geri Bağlantılar"
                className={`rounded-md p-1.5 transition-colors ${
                  showRightPanel
                    ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                    : 'text-zinc-500 hover:bg-zinc-200 dark:text-zinc-400 dark:hover:bg-white/10'
                }`}
              >
                <PanelRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Error Banner if filesystem fails */}
        {errorMessage && (
          <div
            role="alert"
            className="flex items-center justify-between border-b border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-700 dark:text-rose-300"
          >
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="underline hover:no-underline"
            >
              Kapat
            </button>
          </div>
        )}

        {/* Active Workspace + Right Inspector */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <main className="min-w-0 flex-1 overflow-hidden">
            {isLoading ? (
              <div className="flex h-full items-center justify-center text-sm text-zinc-400">
                Yerel not kasası yükleniyor...
              </div>
            ) : !activeFile ? (
              <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                <h1 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
                  Notis Çalışma Alanı
                </h1>
                <p className="mt-2 max-w-md text-sm text-zinc-500 dark:text-zinc-400">
                  Sol menüden bir not veya zihin haritası seçin ya da hemen yeni bir tane
                  oluşturun. Tüm dosyalarınız yerel diskinizde saklanır.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleCreateFile('Yeni Not', 'markdown', '')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500"
                  >
                    <FilePlus2 className="h-4 w-4" />
                    Yeni Not Oluştur
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenTemplatesModal('browse')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-[#1E2025] dark:text-zinc-200 dark:hover:bg-[#272A31]"
                  >
                    <FileStack className="h-4 w-4 text-indigo-500" />
                    Not Şablonları
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleCreateFile('Yeni Harita', 'mindmap', 'Zihin Haritaları')
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-[#1E2025] dark:text-zinc-200 dark:hover:bg-[#272A31]"
                  >
                    <GitFork className="h-4 w-4 text-amber-500" />
                    Yeni Zihin Haritası
                  </button>
                </div>
              </div>
            ) : activeFile.type === 'markdown' ? (
              <MarkdownWorkspace
                key={activeFile.path}
                fileName={activeFile.name}
                filePath={activeFile.path}
                content={activeContent}
                viewMode={viewMode}
                vaultMarkdownFiles={markdownFiles}
                onChangeContent={handleChangeContent}
                onOpenWikiLink={handleOpenWikiLink}
                onConvertToMindMap={handleConvertNoteToMindMap}
                onOpenTemplatesModal={handleOpenTemplatesModal}
                onError={setErrorMessage}
                jumpHeadingSignal={jumpHeadingSignal}
              />
            ) : (
              <MindMapWorkspace
                key={activeFile.path}
                fileName={activeFile.name}
                content={activeContent}
                vaultMarkdownFiles={markdownFiles}
                onChangeContent={handleChangeContent}
                onOpenNotePath={openFileInTab}
                onExportToMarkdown={handleExportMindMapToMarkdown}
              />
            )}
          </main>

          {showRightPanel && activeFile && (
            <div className="hidden h-full lg:flex">
              <RightInspector
                activeType={activeFile.type}
                headings={activeHeadings}
                backlinks={backlinks}
                activeTags={activeTags}
                allVaultTags={allVaultTags}
                onJumpToHeading={handleJumpToHeading}
                onOpenFile={openFileInTab}
                onSelectTag={handleSelectTag}
                onClose={handleCloseRightPanel}
              />
            </div>
          )}
        </div>
      </div>

      <VaultInfoModal
        isOpen={showVaultModal}
        vaultPath={vaultPath}
        fileCount={files.length}
        onChooseElectronFolder={handleChooseElectronFolder}
        onOpenVaultInExplorer={handleOpenElectronVaultFolder}
        onClose={() => setShowVaultModal(false)}
      />

      <QuickCaptureModal
        isOpen={showQuickCapture}
        onClose={() => setShowQuickCapture(false)}
        onSubmitCapture={handleQuickCaptureSubmit}
      />

      <NoteTemplatesModal
        isOpen={templatesModal.isOpen}
        initialMode={templatesModal.initialMode}
        templates={templates}
        activeMarkdownTitle={
          activeFile?.type === 'markdown' ? activeFile.name : null
        }
        activeMarkdownContent={
          activeFile?.type === 'markdown' ? activeContent : null
        }
        onClose={handleCloseTemplatesModal}
        onCreateNoteFromTemplate={handleCreateNoteFromTemplate}
        onInsertTemplateIntoActive={handleInsertTemplateIntoActive}
        onSaveCustomTemplate={handleSaveCustomTemplate}
        onDeleteCustomTemplate={handleDeleteFile}
      />
    </div>
  );
}
