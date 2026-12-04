import React, { useEffect, useRef, useState } from 'react';
import type { VaultNode } from '../types/notis';
import type { NoteExtension } from '../utils/vaultTree';

interface NamePromptDialogProps {
  open: boolean;
  mode: 'note' | 'folder';
  targetFolder: string;
  onCancel: () => void;
  onSubmit: (name: string) => Promise<void>;
}

export const NamePromptDialog: React.FC<NamePromptDialogProps> = ({
  open,
  mode,
  targetFolder,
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
      setName('');
      setFormat('.md');
      setError(null);
      setSubmitting(false);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError(isNote ? 'Lütfen bir not başlığı girin.' : 'Lütfen bir klasör adı girin.');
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-4 backdrop-blur-[1px]"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-[#DDD9CE] bg-[#FAF9F6] p-5 shadow-xl dark:border-[#2C303C] dark:bg-[#181A1F]"
      >
        <h2
          id="notis-name-dialog-title"
          className="text-base font-semibold text-[#1A1918] dark:text-[#F6F4EF]"
        >
          {isNote ? 'Yeni Not Oluştur' : 'Yeni Klasör'}
        </h2>
        <p className="mt-1 text-xs text-[#5C5852] dark:text-[#A39F96]">
          {targetFolder
            ? `Konum: ${targetFolder}/`
            : isNote
              ? `Not doğrudan kasa klasörüne ${format} dosyası olarak kaydedilir.`
              : 'Klasör doğrudan kasa dizininde oluşturulur.'}
        </p>

        <div className="mt-4">
          <label
            htmlFor="notis-entry-name-input"
            className="mb-1.5 block text-xs font-medium text-[#43403B] dark:text-[#C7C3BA]"
          >
            {isNote ? 'Not adı' : 'Klasör adı'}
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
            placeholder={isNote ? 'Örn: Toplantı Notları' : 'Örn: Arşiv'}
            className="h-9 w-full rounded-md border border-[#DDD9CE] bg-white px-3 text-sm text-[#1A1918] outline-none focus:border-[#1D4ED8] dark:border-[#2C303C] dark:bg-[#121316] dark:text-[#ECEAE4] dark:focus:border-[#60A5FA]"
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
            <div className="grid grid-cols-2 gap-1.5 rounded-md border border-[#E2DFD7] bg-[#F3F1EC] p-0.5 dark:border-[#2A2E38] dark:bg-[#121316]">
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
                  className={`rounded py-1.5 text-center text-xs font-medium transition-colors ${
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
            className="rounded-md border border-[#DDD9CE] px-3.5 py-1.5 text-xs font-medium text-[#5C5852] transition-colors hover:bg-[#ECE9E2] hover:text-[#1A1918] dark:border-[#2C303C] dark:text-[#A39F96] dark:hover:bg-[#232732] dark:hover:text-[#ECEAE4]"
          >
            Vazgeç
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-md bg-[#1D4ED8] px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-60 dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]"
          >
            {submitting ? 'Oluşturuluyor…' : 'Oluştur'}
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-4 backdrop-blur-[1px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-[#DDD9CE] bg-[#FAF9F6] p-5 shadow-xl dark:border-[#2C303C] dark:bg-[#181A1F]"
      >
        <h2
          id="notis-delete-dialog-title"
          className="text-base font-semibold text-[#1A1918] dark:text-[#F6F4EF]"
        >
          {isFolder ? 'Klasörü Sil' : 'Notu Sil'}
        </h2>
        <p className="mt-2 text-sm text-[#5C5852] dark:text-[#A39F96]">
          <strong className="font-semibold text-[#1A1918] dark:text-[#ECEAE4]">
            {target.name}
          </strong>{' '}
          {isFolder
            ? 'klasörü ve içindeki tüm dosyalar cihazdan kalıcı olarak silinecek.'
            : 'dosyası cihazdan kalıcı olarak silinecek.'}
        </p>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-[#DDD9CE] px-3.5 py-1.5 text-xs font-medium text-[#5C5852] transition-colors hover:bg-[#ECE9E2] hover:text-[#1A1918] dark:border-[#2C303C] dark:text-[#A39F96] dark:hover:bg-[#232732] dark:hover:text-[#ECEAE4]"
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
            className="rounded-md bg-red-600 px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-60"
          >
            {deleting ? 'Siliniyor…' : 'Kalıcı Olarak Sil'}
          </button>
        </div>
      </div>
    </div>
  );
};
