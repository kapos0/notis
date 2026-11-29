import React from 'react';
import { FolderOpen, HardDrive, Monitor, X } from 'lucide-react';
import { isElectronRuntime } from '../utils/vaultStorage';

interface VaultInfoModalProps {
  isOpen: boolean;
  vaultPath: string;
  fileCount: number;
  onChooseElectronFolder: () => void;
  onClose: () => void;
}

export const VaultInfoModal: React.FC<VaultInfoModalProps> = ({
  isOpen,
  vaultPath,
  fileCount,
  onChooseElectronFolder,
  onClose,
}) => {
  if (!isOpen) return null;
  const inElectron = isElectronRuntime();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="vault-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 text-zinc-900 shadow-2xl dark:border-zinc-800 dark:bg-[#1B1C20] dark:text-zinc-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <HardDrive className="h-5 w-5 text-indigo-500" />
            <h2 id="vault-modal-title" className="text-base font-semibold">
              Yerel Depolama &amp; Electron Masaüstü
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Pencereyi kapat"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-white/10 dark:hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-sm text-zinc-600 dark:text-zinc-300">
          <p>
            Notis tamamen <strong>hesapsız ve çevrimdışı</strong> çalışır. Tüm notlarınız gerçek{' '}
            <code className="font-mono text-xs">.md</code> dosyaları, zihin haritalarınız ise{' '}
            <code className="font-mono text-xs">.mindmap.json</code> dosyaları olarak doğrudan yerel
            diskinizde saklanır.
          </p>

          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-[#131416]">
            <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Aktif Yerel Kasa Klasörü ({fileCount} dosya)
            </div>
            <div className="mt-1 break-all font-mono text-xs text-zinc-800 dark:text-zinc-200">
              {vaultPath || './vault'}
            </div>
            {inElectron && (
              <button
                type="button"
                onClick={onChooseElectronFolder}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                Farklı Klasör Seç
              </button>
            )}
          </div>

          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-[#131416]">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
              <Monitor className="h-3.5 w-3.5 text-indigo-500" />
              <span>Electron Masaüstü Penceresinde Çalıştırma</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              Proje kökündeki <code className="font-mono">electron/main.cjs</code> ve{' '}
              <code className="font-mono">electron/preload.cjs</code> dosyaları Electron IPC
              köprüsünü içerir. Bilgisayarınızda <code className="font-mono">npm i -D electron</code>{' '}
              kurduktan sonra <code className="font-mono">npm run build &amp;&amp; npx electron electron/main.cjs</code>{' '}
              komutuyla doğrudan yerel masaüstü uygulaması olarak başlatabilirsiniz.
            </p>
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            Tamam
          </button>
        </div>
      </div>
    </div>
  );
};
