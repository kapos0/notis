import React, { useEffect, useRef, useState } from 'react';
import type { VaultNode } from '../types/notis';
import type { NoteExtension } from '../utils/vaultTree';

interface NamePromptDialogProps {
  open: boolean;
  mode: 'note' | 'folder' | 'rename';
  targetFolder: string;
  initialValue?: string;
  renameTargetType?: 'file' | 'folder';
  onCancel: () => void;
  onSubmit: (name: string) => Promise<void>;
}

export const NamePromptDialog: React.FC<NamePromptDialogProps> = ({
  open,
  mode,
  targetFolder,
  initialValue = '',
  renameTargetType = 'file',
  onCancel,
  onSubmit,
}) => {
  const [name, setName] = useState('');
  const [format, setFormat] = useState<NoteExtension>('.md');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setName(mode === 'rename' ? initialValue : '');
      setFormat('.md');
      setError(null);
      setSubmitting(false);
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        if (mode === 'rename') {
          inputRef.current?.select();
        }
      });
    }
  }, [open, mode, initialValue]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  const isNote = mode === 'note';
  const isRename = mode === 'rename';

  const titleText = isRename
    ? renameTargetType === 'folder'
      ? 'Klasörü Yeniden Adlandır'
      : 'Notu Yeniden Adlandır'
    : isNote
      ? 'Yeni Not Oluştur'
      : 'Yeni Klasör';

  const subtitleText = isRename
    ? renameTargetType === 'folder'
      ? 'Klasör disk üzerinde yeniden adlandırılır ve içindeki sabitlenen not yolları güncellenir.'
      : 'Notun adı disk üzerinde güncellenir (uzantı korunur).'
    : targetFolder
      ? `Konum: ${targetFolder}/`
      : isNote
        ? `Not doğrudan kasa klasörüne ${format} dosyası olarak kaydedilir.`
        : 'Klasör doğrudan kasa dizininde oluşturulur.';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError(
        isRename
          ? 'Lütfen geçerli bir yeni ad girin.'
          : isNote
            ? 'Lütfen bir not başlığı girin.'
            : 'Lütfen bir klasör adı girin.',
      );
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const hasExplicitExt = /\.(md|txt)$/i.test(trimmed);
      const finalName = isNote && !hasExplicitExt ? `${trimmed}${format}` : trimmed;
      await onSubmit(finalName);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'İşlem tamamlanamadı.');
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="notis-name-dialog-title"
      onClick={onCancel}
      className="animate-notis-fade fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 backdrop-blur-[2px]"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="animate-notis-modal w-full max-w-md rounded-2xl border border-[#DDD9CE] bg-[#FAF9F6] p-5 shadow-2xl dark:border-[#2C303C] dark:bg-[#181A1F]"
      >
        <h2
          id="notis-name-dialog-title"
          className="text-base font-semibold text-[#1A1918] dark:text-[#F6F4EF]"
        >
          {titleText}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[#5C5852] dark:text-[#A39F96]">
          {subtitleText}
        </p>

        <div className="mt-4">
          <label
            htmlFor="notis-entry-name-input"
            className="mb-1.5 block text-xs font-medium text-[#43403B] dark:text-[#C7C3BA]"
          >
            {isRename ? 'Yeni ad' : isNote ? 'Not adı' : 'Klasör adı'}
          </label>
          <input
            id="notis-entry-name-input"
            ref={inputRef}
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError(null);
            }}
            placeholder={
              isRename
                ? 'Yeni ad…'
                : isNote
                  ? 'Örn: Toplantı Notları'
                  : 'Örn: Arşiv'
            }
            className="h-9.5 w-full rounded-lg border border-[#DDD9CE] bg-white px-3 text-sm text-[#1A1918] outline-none transition-colors focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 dark:border-[#2C303C] dark:bg-[#121316] dark:text-[#ECEAE4] dark:focus:border-[#60A5FA] dark:focus:ring-[#60A5FA]/15"
          />
          {error && (
            <p role="alert" className="mt-1.5 text-xs text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
        </div>

        {isNote && (
          <div className="mt-3.5">
            <span className="mb-1.5 block text-xs font-medium text-[#43403B] dark:text-[#C7C3BA]">
              Dosya biçimi
            </span>
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#E2DFD7] bg-[#F3F1EC] p-0.5 dark:border-[#2A2E38] dark:bg-[#121316]">
              {(
                [
                  { id: '.md', label: 'Markdown (.md)' },
                  { id: '.txt', label: 'Düz Metin (.txt)' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFormat(opt.id)}
                  aria-pressed={format === opt.id}
                  className={`rounded-md py-1.5 text-center text-xs font-medium transition-colors ${
                    format === opt.id
                      ? 'bg-white text-[#1A1918] shadow-xs dark:bg-[#262932] dark:text-[#F6F4EF]'
                      : 'text-[#5C5852] hover:text-[#1A1918] dark:text-[#A39F96] dark:hover:text-[#ECEAE4]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-[#DDD9CE] px-3.5 py-1.5 text-xs font-medium text-[#5C5852] transition-colors hover:bg-[#ECE9E2] hover:text-[#1A1918] dark:border-[#2C303C] dark:text-[#A39F96] dark:hover:bg-[#232732] dark:hover:text-[#ECEAE4]"
          >
            Vazgeç
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-[#1D4ED8] px-4 py-1.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[#1E40AF] disabled:opacity-60 dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]"
          >
            {submitting ? 'Kaydediliyor…' : isRename ? 'Yeniden Adlandır' : 'Oluştur'}
          </button>
        </div>
      </form>
    </div>
  );
};

interface DeleteConfirmDialogProps {
  target: VaultNode | null;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}

export const DeleteConfirmDialog: React.FC<DeleteConfirmDialogProps> = ({
  target,
  onCancel,
  onConfirm,
}) => {
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setDeleting(false);
  }, [target]);

  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [target, onCancel]);

  if (!target) return null;

  const isFolder = target.type === 'folder';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="notis-delete-dialog-title"
      onClick={onCancel}
      className="animate-notis-fade fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-notis-modal w-full max-w-md rounded-2xl border border-[#DDD9CE] bg-[#FAF9F6] p-5 shadow-2xl dark:border-[#2C303C] dark:bg-[#181A1F]"
      >
        <h2
          id="notis-delete-dialog-title"
          className="text-base font-semibold text-[#1A1918] dark:text-[#F6F4EF]"
        >
          {isFolder ? 'Klasörü Sil' : 'Notu Sil'}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#5C5852] dark:text-[#A39F96]">
          <strong className="font-semibold text-[#1A1918] dark:text-[#ECEAE4]">
            {target.name}
          </strong>{' '}
          {isFolder
            ? 'klasörü ve içindeki tüm dosyalar sistem Çöp Kutusuna taşınacak.'
            : 'dosyası sistem Çöp Kutusuna taşınacak.'}
        </p>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-[#DDD9CE] px-3.5 py-1.5 text-xs font-medium text-[#5C5852] transition-colors hover:bg-[#ECE9E2] hover:text-[#1A1918] dark:border-[#2C303C] dark:text-[#A39F96] dark:hover:bg-[#232732] dark:hover:text-[#ECEAE4]"
          >
            Vazgeç
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={() => {
              setDeleting(true);
              void onConfirm();
            }}
            className="rounded-lg bg-red-600 px-4 py-1.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-red-700 disabled:opacity-60"
          >
            {deleting ? 'Siliniyor…' : 'Çöp Kutusuna Taşı'}
          </button>
        </div>
      </div>
    </div>
  );
};
