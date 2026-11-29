import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bold,
  CheckSquare,
  ChevronDown,
  Code,
  Download,
  FileCode2,
  FileStack,
  FileText,
  GitFork,
  Heading2,
  Italic,
  Link2,
  List,
  Quote,
  Table,
} from 'lucide-react';
import type { EditorViewMode, VaultItem } from '../types/vault';
import {
  exportMarkdownAsHtml,
  exportMarkdownAsPdf,
} from '../utils/exportUtils';
import {
  countWordsAndChars,
  getDocumentStats,
  renderMarkdownToSafeHtml,
  toggleCheckboxAtIndex,
} from '../utils/markdownUtils';
import { downloadFileLocally } from '../utils/vaultStorage';

interface MarkdownWorkspaceProps {
  fileName: string;
  filePath: string;
  content: string;
  viewMode: EditorViewMode;
  vaultMarkdownFiles: VaultItem[];
  onChangeContent: (nextContent: string) => void;
  onOpenWikiLink: (targetName: string) => void;
  onConvertToMindMap: () => void;
  onOpenTemplatesModal: (mode?: 'browse' | 'create') => void;
  onError?: (message: string) => void;
  jumpHeadingSignal: { id: string; seq: number } | null;
}

const TOOLBAR_BTN_CLASS =
  'rounded-md p-1.5 text-zinc-600 hover:bg-zinc-200/80 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-zinc-100';

export const MarkdownWorkspace: React.FC<MarkdownWorkspaceProps> = React.memo(({
  fileName,
  content,
  viewMode,
  vaultMarkdownFiles,
  onChangeContent,
  onOpenWikiLink,
  onConvertToMindMap,
  onOpenTemplatesModal,
  onError,
  jumpHeadingSignal,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const [wikiSuggest, setWikiSuggest] = useState<{
    query: string;
    startIdx: number;
    endIdx: number;
  } | null>(null);
  const [activeSuggestIdx, setActiveSuggestIdx] = useState(0);
  const [selectedText, setSelectedText] = useState('');
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(e.target as Node)
      ) {
        setExportMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [exportMenuOpen]);

  const deferredContent = useDeferredValue(content);
  const renderedHtml = useMemo(
    () => renderMarkdownToSafeHtml(deferredContent),
    [deferredContent]
  );
  const stats = useMemo(() => getDocumentStats(content), [content]);
  const selectionStats = useMemo(
    () => (selectedText.trim() ? countWordsAndChars(selectedText) : null),
    [selectedText]
  );

  const matchingNotes = useMemo(() => {
    if (!wikiSuggest) return [];
    const q = wikiSuggest.query.toLocaleLowerCase('tr-TR');
    return vaultMarkdownFiles
      .filter((f) => f.name.toLocaleLowerCase('tr-TR').includes(q))
      .slice(0, 6);
  }, [wikiSuggest, vaultMarkdownFiles]);

  useEffect(() => {
    if (!jumpHeadingSignal || !previewRef.current) return;
    const target = previewRef.current.querySelector(
      `[id="${CSS.escape(jumpHeadingSignal.id)}"]`
    );
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [jumpHeadingSignal]);

  const wrapSelection = (before: string, after = '', placeholder = '') => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = content.slice(start, end) || placeholder;
    const next =
      content.slice(0, start) + before + selected + after + content.slice(end);
    onChangeContent(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursorStart = start + before.length;
      const cursorEnd = cursorStart + selected.length;
      el.setSelectionRange(cursorStart, cursorEnd);
    });
  };

  const insertLinePrefix = (prefix: string) => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const lineStart = content.lastIndexOf('\n', start - 1) + 1;
    const next = content.slice(0, lineStart) + prefix + content.slice(lineStart);
    onChangeContent(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + prefix.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const detectWikiTrigger = (value: string, cursorPos: number) => {
    const beforeCursor = value.slice(0, cursorPos);
    const openIdx = beforeCursor.lastIndexOf('[[');
    if (openIdx === -1) {
      setWikiSuggest(null);
      return;
    }
    const between = beforeCursor.slice(openIdx + 2);
    if (between.includes(']]') || between.includes('\n')) {
      setWikiSuggest(null);
      return;
    }
    setWikiSuggest({
      query: between,
      startIdx: openIdx,
      endIdx: cursorPos,
    });
    setActiveSuggestIdx(0);
  };

  const applyWikiSuggestion = (noteName: string) => {
    if (!wikiSuggest) return;
    const el = textareaRef.current;
    const insertion = `[[${noteName}]]`;
    const next =
      content.slice(0, wikiSuggest.startIdx) +
      insertion +
      content.slice(wikiSuggest.endIdx);
    onChangeContent(next);
    const newCursor = wikiSuggest.startIdx + insertion.length;
    setWikiSuggest(null);
    requestAnimationFrame(() => {
      if (el) {
        el.focus();
        el.setSelectionRange(newCursor, newCursor);
      }
    });
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (wikiSuggest && matchingNotes.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveSuggestIdx((i) => (i + 1) % matchingNotes.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveSuggestIdx((i) => (i - 1 + matchingNotes.length) % matchingNotes.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        applyWikiSuggestion(matchingNotes[activeSuggestIdx].name);
        return;
      }
      if (e.key === 'Escape') {
        setWikiSuggest(null);
        return;
      }
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = content.slice(0, start) + '  ' + content.slice(end);
      onChangeContent(next);
      requestAnimationFrame(() => {
        el.setSelectionRange(start + 2, start + 2);
      });
    }
  };

  const handlePreviewClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const wikiBtn = target.closest<HTMLElement>('[data-wikilink]');
    if (wikiBtn) {
      e.preventDefault();
      const targetName = wikiBtn.getAttribute('data-wikilink');
      if (targetName) {
        onOpenWikiLink(targetName);
      }
      return;
    }

    if (target instanceof HTMLInputElement && target.type === 'checkbox') {
      const idxAttr = target.getAttribute('data-task-index');
      if (idxAttr !== null) {
        const idx = Number(idxAttr);
        if (Number.isInteger(idx)) {
          onChangeContent(toggleCheckboxAtIndex(content, idx));
        }
      }
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-white dark:bg-[#131416]">
      {/* Compact Formatting Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-[#FAFAFB] px-4 py-1.5 dark:border-zinc-800/90 dark:bg-[#16171A]">
        <div className="flex flex-wrap items-center gap-0.5">
          {viewMode !== 'preview' && (
            <>
              <button
                type="button"
                onClick={() => insertLinePrefix('## ')}
                aria-label="Başlık ekle"
                title="Alt Başlık (##)"
                className={TOOLBAR_BTN_CLASS}
              >
                <Heading2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => wrapSelection('**', '**', 'kalın metin')}
                aria-label="Kalın yap"
                title="Kalın (**metin**)"
                className={TOOLBAR_BTN_CLASS}
              >
                <Bold className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => wrapSelection('*', '*', 'italik metin')}
                aria-label="İtalik yap"
                title="İtalik (*metin*)"
                className={TOOLBAR_BTN_CLASS}
              >
                <Italic className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertLinePrefix('- ')}
                aria-label="Madde listesi ekle"
                title="Liste (- )"
                className={TOOLBAR_BTN_CLASS}
              >
                <List className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertLinePrefix('- [ ] ')}
                aria-label="Görev kutusu ekle"
                title="Yapılacak (- [ ])"
                className={TOOLBAR_BTN_CLASS}
              >
                <CheckSquare className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => wrapSelection('`', '`', 'kod')}
                aria-label="Kod ekle"
                title="Satır içi kod"
                className={TOOLBAR_BTN_CLASS}
              >
                <Code className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertLinePrefix('> ')}
                aria-label="Alıntı ekle"
                title="Alıntı (> )"
                className={TOOLBAR_BTN_CLASS}
              >
                <Quote className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => wrapSelection('[[', ']]', 'Not Adı')}
                aria-label="Not bağlantısı ekle"
                title="Wiki Bağlantısı ([[Not Adı]])"
                className={TOOLBAR_BTN_CLASS}
              >
                <Link2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  wrapSelection(
                    '\n| Sütun 1 | Sütun 2 |\n| --- | --- |\n| Değer 1 | Değer 2 |\n',
                    ''
                  )
                }
                aria-label="Tablo ekle"
                title="Tablo Ekle"
                className={TOOLBAR_BTN_CLASS}
              >
                <Table className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenTemplatesModal('browse')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 transition-colors hover:border-indigo-500/50 hover:text-indigo-600 dark:border-zinc-800 dark:bg-[#1E2025] dark:text-zinc-200 dark:hover:border-indigo-400/50 dark:hover:text-indigo-300 whitespace-nowrap"
          >
            <FileStack className="h-3.5 w-3.5 text-indigo-500" />
            <span>Şablonlar</span>
          </button>

          <button
            type="button"
            onClick={onConvertToMindMap}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 transition-colors hover:border-indigo-500/50 hover:text-indigo-600 dark:border-zinc-800 dark:bg-[#1E2025] dark:text-zinc-200 dark:hover:border-indigo-400/50 dark:hover:text-indigo-300 whitespace-nowrap"
          >
            <GitFork className="h-3.5 w-3.5 text-amber-500" />
            <span>Zihin Haritasına Dönüştür</span>
          </button>

          <div ref={exportMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setExportMenuOpen((o) => !o)}
              aria-haspopup="menu"
              aria-expanded={exportMenuOpen}
              disabled={isExportingPdf}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 transition-colors hover:text-zinc-900 disabled:opacity-60 dark:border-zinc-800 dark:bg-[#1E2025] dark:text-zinc-200 dark:hover:text-white whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isExportingPdf ? 'PDF Hazırlanıyor...' : 'Dışa Aktar'}</span>
              <ChevronDown className="h-3 w-3 opacity-70" />
            </button>

            {exportMenuOpen && (
              <div
                role="menu"
                aria-label="Dışa aktarma biçimleri"
                className="absolute right-0 top-full z-30 mt-1.5 w-52 rounded-xl border border-zinc-200 bg-white p-1 shadow-xl dark:border-zinc-700 dark:bg-[#1D1E23]"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={async () => {
                    setExportMenuOpen(false);
                    try {
                      setIsExportingPdf(true);
                      await exportMarkdownAsPdf(fileName, content);
                    } catch (err) {
                      onError?.(
                        err instanceof Error
                          ? err.message
                          : 'PDF dışa aktarma sırasında bir hata oluştu.'
                      );
                    } finally {
                      setIsExportingPdf(false);
                    }
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs text-zinc-700 transition-colors hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/10"
                >
                  <FileText className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                  <div className="min-w-0">
                    <div className="font-medium">PDF Belgesi (.pdf)</div>
                    <div className="text-[10px] text-zinc-400">
                      Paylaşıma ve baskıya hazır
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setExportMenuOpen(false);
                    exportMarkdownAsHtml(fileName, content);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs text-zinc-700 transition-colors hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/10"
                >
                  <FileCode2 className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                  <div className="min-w-0">
                    <div className="font-medium">HTML Sayfası (.html)</div>
                    <div className="text-[10px] text-zinc-400">
                      Biçimli tek web dosyası
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setExportMenuOpen(false);
                    downloadFileLocally(`${fileName}.md`, content);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs text-zinc-700 transition-colors hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/10"
                >
                  <Download className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                  <div className="min-w-0">
                    <div className="font-medium">Markdown (.md)</div>
                    <div className="text-[10px] text-zinc-400">
                      Ham kaynak dosyası
                    </div>
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Editor & Preview Split / Single Container */}
      <div className="relative flex flex-1 overflow-hidden">
        {(viewMode === 'edit' || viewMode === 'split') && (
          <div
            className={`relative flex h-full flex-col ${
              viewMode === 'split'
                ? 'w-1/2 border-r border-zinc-200 dark:border-zinc-800/90'
                : 'w-full'
            }`}
          >
            <textarea
              ref={textareaRef}
              value={content}
              aria-label={`${fileName} Markdown düzenleyici`}
              onChange={(e) => {
                onChangeContent(e.target.value);
                detectWikiTrigger(e.target.value, e.target.selectionStart);
              }}
              onSelect={(e) => {
                const el = e.currentTarget;
                setSelectedText(el.value.slice(el.selectionStart, el.selectionEnd));
              }}
              onClick={(e) => {
                detectWikiTrigger(e.currentTarget.value, e.currentTarget.selectionStart);
                setSelectedText(
                  e.currentTarget.value.slice(
                    e.currentTarget.selectionStart,
                    e.currentTarget.selectionEnd
                  )
                );
              }}
              onKeyDown={handleEditorKeyDown}
              placeholder="Markdown notunuzu buraya yazın... Başka notlara [[Not Adı]] ile bağlanın."
              spellCheck={false}
              className="h-full w-full flex-1 resize-none bg-transparent px-6 py-6 font-mono text-[14px] leading-relaxed text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-[#E8E9EC] dark:placeholder:text-zinc-600 md:px-10 md:py-8"
            />

            {/* Wikilink Autocomplete Popover */}
            {wikiSuggest && matchingNotes.length > 0 && (
              <div
                role="listbox"
                aria-label="Bağlanacak not önerileri"
                className="absolute bottom-11 left-8 z-30 w-64 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-xl dark:border-zinc-700 dark:bg-[#1D1E23]"
              >
                <div className="px-2 py-1 text-[11px] font-medium text-zinc-400">
                  Not Bağlantısı Ekle
                </div>
                {matchingNotes.map((note, idx) => (
                  <button
                    key={note.path}
                    type="button"
                    role="option"
                    aria-selected={idx === activeSuggestIdx}
                    onClick={() => applyWikiSuggestion(note.name)}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                      idx === activeSuggestIdx
                        ? 'bg-indigo-600 text-white'
                        : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/10'
                    }`}
                  >
                    <span className="truncate font-medium">{note.name}</span>
                    {note.folder && (
                      <span
                        className={`ml-2 truncate text-[10px] ${
                          idx === activeSuggestIdx ? 'text-indigo-100' : 'text-zinc-400'
                        }`}
                      >
                        {note.folder}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {(viewMode === 'preview' || viewMode === 'split') && (
          <div
            ref={previewRef}
            onClick={handlePreviewClick}
            data-testid="markdown-preview"
            className={`h-full overflow-y-auto px-6 py-6 md:px-10 md:py-8 ${
              viewMode === 'split' ? 'w-1/2' : 'w-full'
            }`}
          >
            {content.trim() ? (
              <div
                className="notis-prose mx-auto pb-12"
                dangerouslySetInnerHTML={{ __html: renderedHtml }}
              />
            ) : (
              <div className="mx-auto max-w-2xl py-12 text-sm text-zinc-400 dark:text-zinc-500">
                Bu not henüz boş. Düzenle görünümüne geçip yazmaya başlayabilirsiniz.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Live Document Statistics Bar */}
      <div
        data-testid="markdown-stats-bar"
        aria-label="Belge istatistikleri"
        className="flex items-center justify-between gap-4 border-t border-zinc-200 bg-[#FAFAFB] px-4 py-1.5 text-[11px] text-zinc-500 dark:border-zinc-800/90 dark:bg-[#16171A] dark:text-zinc-400 tabular-nums"
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span>
            <strong className="font-semibold text-zinc-800 dark:text-zinc-200">
              {stats.words}
            </strong>{' '}
            kelime
          </span>
          <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-700">
            ·
          </span>
          <span>
            <strong className="font-medium text-zinc-700 dark:text-zinc-300">
              {stats.chars}
            </strong>{' '}
            karakter
          </span>
          <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-700">
            ·
          </span>
          <span>
            <strong className="font-medium text-zinc-700 dark:text-zinc-300">
              {stats.lines}
            </strong>{' '}
            satır
          </span>
          <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-700">
            ·
          </span>
          <span>~{stats.readingMinutes} dk okuma</span>
          {selectionStats && (
            <>
              <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-700">
                ·
              </span>
              <span className="font-medium text-indigo-600 dark:text-indigo-400">
                Seçili: {selectionStats.words} kelime
              </span>
            </>
          )}
        </div>
        <span className="hidden sm:inline text-zinc-400 dark:text-zinc-500 whitespace-nowrap">
          [[Not Adı]] ile bağla · #etiket ekle
        </span>
      </div>
    </div>
  );
});
