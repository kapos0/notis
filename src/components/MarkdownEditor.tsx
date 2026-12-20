import React, { useMemo, useRef, useState } from 'react';
import {
  Bold,
  CheckSquare,
  Code,
  FileCode2,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  ImagePlus,
  Italic,
  Link,
  Link2,
  List,
  ListOrdered,
  MessageSquareText,
  Minus,
  Quote,
  Strikethrough,
  Superscript,
  Table,
} from 'lucide-react';
import type { EditorFont, ReaderWidth } from '../types/notis';
import {
  applyMarkdownFormat,
  handleEditorIndent,
  handleSmartMarkdownEnter,
  insertImageMarkdown,
  type FormatAction,
  type FormatResult,
} from '../utils/markdown';

interface MarkdownEditorProps {
  content: string;
  isPlainText?: boolean;
  editorFont: EditorFont;
  editorFontSize: number;
  readerWidth?: ReaderWidth;
  showFormattingToolbar: boolean;
  showLineNumbers: boolean;
  isSplit: boolean;
  splitWidthPercent?: number;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  onChange: (nextContent: string) => void;
  onCursorChange: (line: number, column: number) => void;
  onEditorScroll?: (fraction: number) => void;
  onUploadImageFile: (file: File) => Promise<{ relativePath: string; fileName: string } | null>;
  onPickNativeImage?: () => Promise<{ relativePath: string; fileName: string } | null>;
}

const FONT_FAMILY_CLASS_MAP: Record<EditorFont, string> = {
  mono: 'font-code',
  sans: 'font-ui',
  serif: 'font-editorial',
};

type ToolbarGroup = Array<{
  action: FormatAction;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}>;

const TOOLBAR_GROUPS: ToolbarGroup[] = [
  [
    { action: 'h1', label: 'Başlık 1', icon: Heading1 },
    { action: 'h2', label: 'Başlık 2', icon: Heading2 },
    { action: 'h3', label: 'Başlık 3', icon: Heading3 },
  ],
  [
    { action: 'bold', label: 'Kalın (Ctrl+B)', icon: Bold },
    { action: 'italic', label: 'İtalik (Ctrl+I)', icon: Italic },
    { action: 'strike', label: 'Üstü çizili', icon: Strikethrough },
    { action: 'highlight', label: 'Vurgula (==metin==)', icon: Highlighter },
    { action: 'code', label: 'Satır içi kod', icon: Code },
  ],
  [
    { action: 'ul', label: 'Madde listesi', icon: List },
    { action: 'ol', label: 'Numaralı liste', icon: ListOrdered },
    { action: 'task', label: 'Görev listesi', icon: CheckSquare },
  ],
  [
    { action: 'quote', label: 'Alıntı', icon: Quote },
    { action: 'callout', label: 'Bilgi kutusu ([!NOTE])', icon: MessageSquareText },
    { action: 'codeblock', label: 'Kod bloğu', icon: FileCode2 },
    { action: 'hr', label: 'Yatay ayırıcı', icon: Minus },
  ],
  [
    { action: 'link', label: 'Web bağlantısı ekle', icon: Link },
    { action: 'wikilink', label: 'Not bağlantısı ([[Not]])', icon: Link2 },
    { action: 'table', label: 'Tablo ekle', icon: Table },
    { action: 'footnote', label: 'Dipnot ekle', icon: Superscript },
  ],
];

/**
 * Applies a minimal substring edit through Chromium's native insertText command
 * so Ctrl+Z / Ctrl+Shift+Z undo history stays completely intact after formatting actions.
 */
function applyEditPreservingUndo(
  el: HTMLTextAreaElement,
  prevText: string,
  result: FormatResult,
  onFallbackChange: (next: string) => void,
): void {
  const nextText = result.content;
  if (prevText === nextText) {
    el.focus();
    el.setSelectionRange(result.selectionStart, result.selectionEnd);
    return;
  }

  let prefixLen = 0;
  const minLen = Math.min(prevText.length, nextText.length);
  while (prefixLen < minLen && prevText.charCodeAt(prefixLen) === nextText.charCodeAt(prefixLen)) {
    prefixLen += 1;
  }

  let suffixLen = 0;
  while (
    suffixLen < minLen - prefixLen &&
    prevText.charCodeAt(prevText.length - 1 - suffixLen) ===
      nextText.charCodeAt(nextText.length - 1 - suffixLen)
  ) {
    suffixLen += 1;
  }

  const replaceStart = prefixLen;
  const replaceEnd = prevText.length - suffixLen;
  const inserted = nextText.slice(prefixLen, nextText.length - suffixLen);

  const prevScrollTop = el.scrollTop;
  el.focus();
  el.setSelectionRange(replaceStart, replaceEnd);

  let appliedNatively = false;
  try {
    appliedNatively = document.execCommand('insertText', false, inserted);
  } catch {
    appliedNatively = false;
  }

  if (!appliedNatively || el.value !== nextText) {
    onFallbackChange(nextText);
  }

  requestAnimationFrame(() => {
    el.focus();
    el.setSelectionRange(result.selectionStart, result.selectionEnd);
    el.scrollTop = prevScrollTop;
  });
}

export const MarkdownEditor: React.FC<MarkdownEditorProps> = ({
  content,
  isPlainText = false,
  editorFont,
  editorFontSize,
  readerWidth = 'wide',
  showFormattingToolbar,
  showLineNumbers,
  isSplit,
  splitWidthPercent,
  textareaRef,
  onChange,
  onCursorChange,
  onEditorScroll,
  onUploadImageFile,
  onPickNativeImage,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lineNumbersRef = useRef<HTMLDivElement>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [draggingFile, setDraggingFile] = useState(false);

  const lineCount = useMemo(() => Math.max(1, content.split('\n').length), [content]);

  const computedFontSize = editorFont === 'serif' ? editorFontSize + 1.5 : editorFont === 'mono' ? Math.max(12, editorFontSize - 1) : editorFontSize;
  const computedLineHeight = Math.round(computedFontSize * 1.75 * 10) / 10;

  const updateCursorMetrics = (el: HTMLTextAreaElement) => {
    const pos = el.selectionStart ?? 0;
    const before = el.value.slice(0, pos);
    const lines = before.split('\n');
    onCursorChange(lines.length, lines[lines.length - 1].length + 1);
  };

  const applyFormatResult = (result: FormatResult) => {
    const el = textareaRef.current;
    if (!el) {
      onChange(result.content);
      return;
    }
    applyEditPreservingUndo(el, content, result, onChange);
    requestAnimationFrame(() => {
      updateCursorMetrics(el);
    });
  };

  const runFormat = (action: FormatAction) => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const result = applyMarkdownFormat(content, start, end, action);
    applyFormatResult(result);
  };

  const insertSavedAsset = (asset: { relativePath: string; fileName: string }) => {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? content.length;
    const end = el?.selectionEnd ?? content.length;
    const altBase = asset.fileName.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
    const result = insertImageMarkdown(content, start, end, altBase, asset.relativePath);
    applyFormatResult(result);
  };

  const handleImageButtonClick = async () => {
    if (onPickNativeImage) {
      setUploadingImage(true);
      try {
        const asset = await onPickNativeImage();
        if (asset) insertSavedAsset(asset);
      } finally {
        setUploadingImage(false);
      }
      return;
    }
    fileInputRef.current?.click();
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingImage(true);
    try {
      const asset = await onUploadImageFile(file);
      if (asset) insertSavedAsset(asset);
    } finally {
      setUploadingImage(false);
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (isPlainText) return;
    const items = Array.from(e.clipboardData?.items ?? []);
    const imageItem = items.find((item) => item.type.startsWith('image/'));
    if (!imageItem) return;
    const file = imageItem.getAsFile();
    if (!file) return;
    e.preventDefault();
    setUploadingImage(true);
    try {
      const asset = await onUploadImageFile(file);
      if (asset) insertSavedAsset(asset);
    } finally {
      setUploadingImage(false);
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLTextAreaElement>) => {
    setDraggingFile(false);
    if (isPlainText) return;
    const files = Array.from(e.dataTransfer?.files ?? []);
    const imageFile = files.find((f) => f.type.startsWith('image/'));
    if (!imageFile) return;
    e.preventDefault();
    setUploadingImage(true);
    try {
      const asset = await onUploadImageFile(imageFile);
      if (asset) insertSavedAsset(asset);
    } finally {
      setUploadingImage(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const mod = e.metaKey || e.ctrlKey;
    const key = e.key.toLowerCase();

    if (!isPlainText && mod && !e.shiftKey && !e.altKey && key === 'b') {
      e.preventDefault();
      runFormat('bold');
      return;
    }
    if (!isPlainText && mod && !e.shiftKey && !e.altKey && key === 'i') {
      e.preventDefault();
      runFormat('italic');
      return;
    }
    if (!isPlainText && e.key === 'Enter' && !mod && !e.shiftKey && !e.altKey) {
      const el = e.currentTarget;
      const smart = handleSmartMarkdownEnter(content, el.selectionStart, el.selectionEnd);
      if (smart) {
        e.preventDefault();
        applyFormatResult(smart);
        return;
      }
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.currentTarget;
      const result = handleEditorIndent(content, el.selectionStart, el.selectionEnd, e.shiftKey);
      applyFormatResult(result);
    }
  };

  return (
    <div
      data-testid="markdown-editor"
      style={isSplit && typeof splitWidthPercent === 'number' ? { flexBasis: `${splitWidthPercent}%` } : undefined}
      className={`flex h-full min-h-0 min-w-0 flex-col bg-[#FFFFFF] dark:bg-[#121316] ${
        isSplit && typeof splitWidthPercent === 'number' ? 'shrink-0 grow-0' : 'flex-1 basis-0'
      }`}
    >
      {/* Hidden local file input for image uploads into centralized assets/ folder */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        aria-label="Görsel dosyası seç"
        onChange={(e) => void handleFileInputChange(e)}
        className="hidden"
      />

      {/* Complete Modular Markdown Formatting Toolbar (Markdown files only) */}
      {!isPlainText && showFormattingToolbar && (
        <div
          role="toolbar"
          aria-label="Markdown biçimlendirme çubuğu"
          className="flex shrink-0 flex-wrap items-center gap-0.5 border-b border-[#E6E3DC] bg-[#FAF9F6] px-3 py-1.5 dark:border-[#262932] dark:bg-[#15171C]"
        >
          {TOOLBAR_GROUPS.map((group, groupIdx) => (
            <React.Fragment key={groupIdx}>
              {groupIdx > 0 && (
                <span
                  aria-hidden="true"
                  className="mx-1 h-4 w-px shrink-0 bg-[#E2DFD7] dark:bg-[#2A2E38]"
                />
              )}
              {group.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.action}
                    type="button"
                    onClick={() => runFormat(item.action)}
                    aria-label={item.label}
                    title={item.label}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#5C5852] transition-colors hover:bg-[#ECE9E2] hover:text-[#1A1918] focus-visible:outline-2 focus-visible:outline-[#1D4ED8] dark:text-[#A39F96] dark:hover:bg-[#222630] dark:hover:text-[#F6F4EF]"
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                );
              })}
            </React.Fragment>
          ))}

          <span
            aria-hidden="true"
            className="mx-1 h-4 w-px shrink-0 bg-[#E2DFD7] dark:bg-[#2A2E38]"
          />

          <button
            type="button"
            disabled={uploadingImage}
            onClick={() => void handleImageButtonClick()}
            aria-label="Resim ekle"
            title="Resim ekle (tek assets/ klasörüne kaydedilir)"
            className="flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 text-xs font-medium text-[#5C5852] transition-colors hover:bg-[#ECE9E2] hover:text-[#1A1918] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#1D4ED8] dark:text-[#A39F96] dark:hover:bg-[#222630] dark:hover:text-[#F6F4EF]"
          >
            <ImagePlus className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden xl:inline">{uploadingImage ? 'Ekleniyor…' : 'Resim'}</span>
          </button>
        </div>
      )}

      {/* Editor Surface */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {draggingFile && !isPlainText && (
          <div className="pointer-events-none absolute inset-3 z-20 flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#1D4ED8] bg-[#1D4ED8]/8 backdrop-blur-[1px] dark:border-[#60A5FA] dark:bg-[#60A5FA]/10">
            <ImagePlus className="mb-2 h-7 w-7 text-[#1D4ED8] dark:text-[#60A5FA]" />
            <p className="text-sm font-semibold text-[#1D4ED8] dark:text-[#93C5FD]">
              Görseli buraya bırakın
            </p>
            <p className="mt-0.5 text-xs text-[#5C5852] dark:text-[#A39F96]">
              Otomatik olarak kasa içi assets/ klasörüne kaydedilecek
            </p>
          </div>
        )}

        <div
          className={`mx-auto flex h-full w-full ${
            isSplit || readerWidth === 'full'
              ? 'max-w-none'
              : readerWidth === 'narrow'
                ? 'max-w-[78ch]'
                : 'max-w-[1200px]'
          }`}
        >
          {showLineNumbers && (
            <div
              ref={lineNumbersRef}
              aria-hidden="true"
              style={{ lineHeight: `${computedLineHeight}px` }}
              className="font-code hidden h-full shrink-0 overflow-hidden select-none border-r border-[#F0EDE6] py-8 pr-3 pl-4 text-right text-xs tabular-nums text-[#B0AAA0] sm:block dark:border-[#1E2129] dark:text-[#515564]"
            >
              {Array.from({ length: lineCount }, (_, idx) => (
                <div key={idx}>{idx + 1}</div>
              ))}
            </div>
          )}

          <textarea
            ref={textareaRef}
            value={content}
            aria-label={isPlainText ? 'Düz metin not düzenleyici' : 'Markdown not düzenleyici'}
            placeholder={
              isPlainText
                ? 'Düz metin (.txt) belgenizi yazmaya başlayın…'
                : 'Markdown ile yazmaya başlayın… (Görsel eklemek için yapıştırabilir veya sürükleyip bırakabilirsiniz)'
            }
            spellCheck
            style={{
              fontSize: `${computedFontSize}px`,
              lineHeight: `${computedLineHeight}px`,
            }}
            onChange={(e) => {
              onChange(e.target.value);
              updateCursorMetrics(e.target);
            }}
            onScroll={(e) => {
              const target = e.currentTarget;
              if (lineNumbersRef.current) {
                lineNumbersRef.current.scrollTop = target.scrollTop;
              }
              if (onEditorScroll) {
                const maxScroll = target.scrollHeight - target.clientHeight;
                if (maxScroll > 0) {
                  onEditorScroll(target.scrollTop / maxScroll);
                }
              }
            }}
            onClick={(e) => updateCursorMetrics(e.currentTarget)}
            onKeyUp={(e) => updateCursorMetrics(e.currentTarget)}
            onKeyDown={handleKeyDown}
            onPaste={(e) => void handlePaste(e)}
            onDragOver={(e) => {
              if (!isPlainText && e.dataTransfer?.types.includes('Files')) {
                e.preventDefault();
                if (!draggingFile) setDraggingFile(true);
              }
            }}
            onDragLeave={() => {
              if (draggingFile) setDraggingFile(false);
            }}
            onDrop={(e) => void handleDrop(e)}
            className={`h-full w-full flex-1 resize-none bg-transparent px-6 py-8 text-[#1A1918] placeholder-[#A8A298] outline-none sm:px-10 dark:text-[#ECEAE4] dark:placeholder-[#575A66] ${FONT_FAMILY_CLASS_MAP[editorFont]}`}
          />
        </div>
      </div>
    </div>
  );
};
