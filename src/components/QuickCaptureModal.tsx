import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, CheckSquare, Inbox, X, Zap } from 'lucide-react';
import {
  buildQuickCaptureTarget,
  formatLocalDateKey,
  type QuickCaptureMode,
} from '../utils/quickCaptureUtils';

interface QuickCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmitCapture: (params: {
    mode: QuickCaptureMode;
    text: string;
    title: string;
    isTask: boolean;
    openAfterSave: boolean;
  }) => Promise<void>;
}

export const QuickCaptureModal: React.FC<QuickCaptureModalProps> = ({
  isOpen,
  onClose,
  onSubmitCapture,
}) => {
  const [mode, setMode] = useState<QuickCaptureMode>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('notis-quick-capture-mode');
      if (saved === 'daily' || saved === 'inbox') return saved;
    }
    return 'daily';
  });
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [isTask, setIsTask] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('notis-quick-capture-mode', mode);
    }
  }, [mode]);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      requestAnimationFrame(() => {
        textareaRef.current?.focus();
      });
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const targetPreview = useMemo(() => {
    const today = formatLocalDateKey(new Date());
    if (mode === 'daily') {
      return `Günlükler/${today}.md`;
    }
    const cleanTitle = title.trim();
    return cleanTitle
      ? `Gelen Kutusu/${buildQuickCaptureTarget({ mode: 'inbox', title: cleanTitle, text: 'x' }).name}.md`
      : `Gelen Kutusu/Hızlı Not ${today} ....md`;
  }, [mode, title]);

  if (!isOpen) return null;

  const handleSave = async (openAfterSave: boolean) => {
    const trimmed = text.trim();
    if (!trimmed) {
      setError('Lütfen kaydetmek için kısa bir not yazın.');
      textareaRef.current?.focus();
      return;
    }

    try {
      setIsSaving(true);
      setError(null);
      await onSubmitCapture({
        mode,
        text: trimmed,
        title: title.trim(),
        isTask,
        openAfterSave,
      });
      setText('');
      setTitle('');
      setIsTask(false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Hızlı not kaydedilemedi.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-capture-title"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-4 pt-[12vh] backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-5 text-zinc-900 shadow-2xl dark:border-zinc-800 dark:bg-[#191A1F] dark:text-zinc-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-indigo-500" />
            <h2 id="quick-capture-title" className="text-sm font-semibold">
              Hızlı Not Al
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Hızlı not penceresini kapat"
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-white/10 dark:hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Destination Selector */}
        <div
          role="group"
          aria-label="Hedef konum seçimi"
          className="mt-3.5 grid grid-cols-2 gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-[#121317]"
        >
          <button
            type="button"
            onClick={() => setMode('daily')}
            aria-pressed={mode === 'daily'}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'daily'
                ? 'bg-white text-zinc-900 shadow-xs dark:bg-[#23252D] dark:text-zinc-100'
                : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            <Calendar className="h-3.5 w-3.5 text-indigo-500" />
            <span>Günün Notuna Ekle</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('inbox')}
            aria-pressed={mode === 'inbox'}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'inbox'
                ? 'bg-white text-zinc-900 shadow-xs dark:bg-[#23252D] dark:text-zinc-100'
                : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            <Inbox className="h-3.5 w-3.5 text-amber-500" />
            <span>Gelen Kutusuna Kaydet</span>
          </button>
        </div>

        {/* Optional Title for Inbox mode */}
        {mode === 'inbox' && (
          <div className="mt-3">
            <label
              htmlFor="quick-capture-note-title"
              className="mb-1 block text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
            >
              Dosya Başlığı (isteğe bağlı)
            </label>
            <input
              id="quick-capture-note-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Boş bırakırsanız tarih-saat ile adlandırılır..."
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-zinc-800 dark:bg-[#121317] dark:text-zinc-100 dark:placeholder:text-zinc-500"
            />
          </div>
        )}

        {/* Capture Textarea */}
        <div className="mt-3">
          <label htmlFor="quick-capture-textarea" className="sr-only">
            Hızlı not içeriği
          </label>
          <textarea
            id="quick-capture-textarea"
            ref={textareaRef}
            rows={4}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                handleSave(false);
              }
            }}
            placeholder="Aklınızdaki fikri, bağlantıyı veya görevi yazın... (#etiket veya [[Not Adı]] ekleyebilirsiniz)"
            className="w-full resize-none rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 font-mono text-[13px] leading-relaxed text-zinc-900 placeholder:font-sans placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-zinc-800 dark:bg-[#121317] dark:text-zinc-100 dark:placeholder:text-zinc-500"
          />
        </div>

        {/* Options & Target File Path */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-zinc-600 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={isTask}
              onChange={(e) => setIsTask(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-indigo-600"
            />
            <CheckSquare className="h-3.5 w-3.5 text-zinc-400" />
            <span>Görev olarak ekle</span>
          </label>

          <span className="truncate font-mono text-[11px] text-zinc-400 dark:text-zinc-500">
            {targetPreview}
          </span>
        </div>

        {error && (
          <p role="alert" className="mt-2 text-xs text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}

        {/* Footer Actions */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-3.5 dark:border-zinc-800">
          <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
            Ctrl+Enter ile kaydet · Ctrl+J ile aç
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSave(true)}
              className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-[#23252D] dark:text-zinc-200 dark:hover:bg-[#2C2F3A] whitespace-nowrap"
            >
              Kaydet ve Aç
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSave(false)}
              className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-500 disabled:opacity-50 whitespace-nowrap"
            >
              {isSaving ? 'Kaydediliyor...' : 'Kaydet'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
