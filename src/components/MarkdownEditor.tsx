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
import type { EditorFont } from '../types/notis';
import { applyMarkdownFormat, insertImageMarkdown, type FormatAction } from '../utils/markdown';

interface MarkdownEditorProps {
  content: string;
  isPlainText?: boolean;
  editorFont: EditorFont;
  showFormattingToolbar: boolean;
  showLineNumbers: boolean;
  isSplit: boolean;
  splitWidthPercent?: number;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  onChange: (nextContent: string) => void;
  onCursorChange: (line: number, column: number) => void;
  onUploadImageFile: (file: File) => Promise<{ relativePath: string; fileName: string } | null>;
  onPickNativeImage?: () => Promise<{ relativePath: string; fileName: string } | null>;
}

const FONT_CLASS_MAP: Record<EditorFont, string> = {
  mono: 'font-code text-[14px] leading-[24.5px]',
  sans: 'font-ui text-[15px] leading-[26.25px]',
  serif: 'font-editorial text-[17px] leading-[30.25px]',
};

const LINE_HEIGHT_CLASS_MAP: Record<EditorFont, string> = {
  mono: 'leading-[24.5px]',
  sans: 'leading-[26.25px]',
  serif: 'leading-[30.25px]',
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
    { action: 'callout', label: 'Bilgi kutusu', icon: MessageSquareText },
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

export const MarkdownEditor: React.FC<MarkdownEditorProps> = ({
  content,
  isPlainText = false,
  editorFont,
  showFormattingToolbar,
  showLineNumbers,
  isSplit,
  splitWidthPercent,
  textareaRef,
  onChange,
  onCursorChange,
  onUploadImageFile,
  onPickNativeImage,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lineNumbersRef = useRef<HTMLDivElement>(null);
  const [uploadingImage, setUploadingImage] = useState(false);

  const lineCount = useMemo(() => Math.max(1, content.split('\n').length), [content]);

  const updateCursorMetrics = (el: HTMLTextAreaElement) => {
    const pos = el.selectionStart ?? 0;
    const before = el.value.slice(0, pos);
    const lines = before.split('\n');
    onCursorChange(lines.length, lines[lines.length - 1].length + 1);
  };

  const runFormat = (action: FormatAction) => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const result = applyMarkdownFormat(content, start, end, action);
    onChange(result.content);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(result.selectionStart, result.selectionEnd);
      updateCursorMetrics(el);
    });
  };

  const insertSavedAsset = (asset: { relativePath: string; fileName: string }) => {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? content.length;
    const end = el?.selectionEnd ?? content.length;
    const altBase = asset.fileName.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
    const result = insertImageMarkdown(content, start, end, altBase, asset.relativePath);
    onChange(result.content);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.setSelectionRange(result.selectionStart, result.selectionEnd);
      updateCursorMetrics(el);
    });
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
    if (mod && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      runFormat('bold');
      return;
    }
    if (mod && e.key.toLowerCase() === 'i') {
      e.preventDefault();
      runFormat('italic');
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = `${content.slice(0, start)}  ${content.slice(end)}`;
      onChange(next);
      requestAnimationFrame(() => {
        el.setSelectionRange(start + 2, start + 2);
        updateCursorMetrics(el);
      });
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
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#5C5852] transition-colors hover:bg-[#ECE9E2] hover:text-[#1A1918] focus-visible:outline-2 focus-visible:outline-[#1D4ED8] dark:text-[#A39F96] dark:hover:bg-[#222630] dark:hover:text-[#F6F4EF]"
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
            className="flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded px-2 text-xs font-medium text-[#5C5852] transition-colors hover:bg-[#ECE9E2] hover:text-[#1A1918] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#1D4ED8] dark:text-[#A39F96] dark:hover:bg-[#222630] dark:hover:text-[#F6F4EF]"
          >
            <ImagePlus className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden xl:inline">{uploadingImage ? 'Ekleniyor…' : 'Resim'}</span>
          </button>
        </div>
      )}

      {/* Editor Surface */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div
          className={`mx-auto flex h-full w-full ${
            isSplit ? 'max-w-none' : 'max-w-[74ch]'
          }`}
        >
          {showLineNumbers && (
            <div
              ref={lineNumbersRef}
              aria-hidden="true"
              className="font-code hidden h-full shrink-0 overflow-hidden select-none border-r border-[#F0EDE6] py-8 pr-3 pl-4 text-right text-xs tabular-nums text-[#B0AAA0] sm:block dark:border-[#1E2129] dark:text-[#515564]"
            >
              {Array.from({ length: lineCount }, (_, idx) => (
                <div key={idx} className={LINE_HEIGHT_CLASS_MAP[editorFont]}>
                  {idx + 1}
                </div>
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
            onChange={(e) => {
              onChange(e.target.value);
              updateCursorMetrics(e.target);
            }}
            onScroll={(e) => {
              if (lineNumbersRef.current) {
                lineNumbersRef.current.scrollTop = e.currentTarget.scrollTop;
              }
            }}
            onClick={(e) => updateCursorMetrics(e.currentTarget)}
            onKeyUp={(e) => updateCursorMetrics(e.currentTarget)}
            onKeyDown={handleKeyDown}
            onPaste={(e) => void handlePaste(e)}
            onDragOver={(e) => {
              if (e.dataTransfer?.types.includes('Files')) {
                e.preventDefault();
              }
            }}
            onDrop={(e) => void handleDrop(e)}
            className={`h-full w-full flex-1 resize-none bg-transparent px-6 py-8 text-[#1A1918] placeholder-[#A8A298] outline-none sm:px-10 dark:text-[#ECEAE4] dark:placeholder-[#575A66] ${FONT_CLASS_MAP[editorFont]}`}
          />
        </div>
      </div>
    </div>
  );
};
