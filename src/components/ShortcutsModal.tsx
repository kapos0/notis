import React, { useEffect } from 'react';
import { Keyboard, X } from 'lucide-react';

interface ShortcutsModalProps {
  open: boolean;
  isMac: boolean;
  onClose: () => void;
}

const GROUPS = [
  {
    title: 'Dosya & Gezinme',
    items: [
      { keys: 'Mod + N', desc: 'Yeni not oluştur (.md / .txt)' },
      { keys: 'Mod + Shift + N', desc: 'Yeni klasör oluştur' },
      { keys: 'Mod + S', desc: 'Notu anında kaydet' },
      { keys: 'Mod + K', desc: 'Hızlı arama ve komut paleti' },
      { keys: 'Mod + F', desc: 'Aktif not içinde ara' },
      { keys: 'Mod + Shift + H', desc: 'Ana ekrana dön' },
      { keys: 'Mod + R / F5', desc: 'Kasayı diskten yenile' },
    ],
  },
  {
    title: 'Görünüm & Paneller',
    items: [
      { keys: 'Mod + 1 / 2 / 3', desc: 'Yazma / Bölünmüş / Okuyucu modu' },
      { keys: 'Mod + E', desc: 'Görünüm modları arasında geçiş' },
      { keys: 'Mod + \\', desc: 'Sol dosya panelini aç / kapat' },
      { keys: 'Mod + Shift + I', desc: 'Sağ içindekiler panelini aç / kapat' },
      { keys: 'Mod + Shift + F', desc: 'Odak (Zen) modunu aç / kapat' },
      { keys: 'Mod + + / - / 0', desc: 'Yazı boyutunu büyüt / küçült / sıfırla' },
    ],
  },
  {
    title: 'Markdown Düzenleyici',
    items: [
      { keys: 'Mod + B', desc: 'Kalın metin (**metin**)' },
      { keys: 'Mod + I', desc: 'İtalik metin (*metin*)' },
      { keys: 'Tab / Shift + Tab', desc: 'Girinti ekle / azalt' },
      { keys: 'Enter', desc: 'Listeleri, görevleri ve alıntıları otomatik sürdür' },
      { keys: 'Mod + /', desc: 'Bu kısayol penceresini aç / kapat' },
    ],
  },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ open, isMac, onClose }) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const modLabel = isMac ? '⌘' : 'Ctrl';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="notis-shortcuts-title"
      onClick={onClose}
      className="animate-notis-fade fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-notis-modal w-full max-w-2xl overflow-hidden rounded-2xl border border-[#DDD9CE] bg-[#FAF9F6] shadow-2xl dark:border-[#2C303C] dark:bg-[#181A1F]"
      >
        <div className="flex items-center justify-between border-b border-[#E6E3DC] px-5 py-3.5 dark:border-[#262932]">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-[#1D4ED8] dark:text-[#60A5FA]" />
            <h2
              id="notis-shortcuts-title"
              className="text-sm font-semibold text-[#1A1918] dark:text-[#F6F4EF]"
            >
              Klavye Kısayolları
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#8A857D] transition-colors hover:bg-[#ECE9E2] hover:text-[#1A1918] dark:hover:bg-[#232732] dark:hover:text-[#F6F4EF]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid max-h-[70vh] grid-cols-1 gap-5 overflow-y-auto p-5 md:grid-cols-2">
          {GROUPS.map((group) => (
            <div key={group.title} className="space-y-2">
              <h3 className="text-[11px] font-semibold tracking-wider text-[#8A857D] uppercase dark:text-[#7D7A73]">
                {group.title}
              </h3>
              <div className="space-y-1.5">
                {group.items.map((item) => (
                  <div
                    key={item.keys}
                    className="flex items-center justify-between gap-3 rounded-lg bg-white/70 px-2.5 py-1.5 text-xs dark:bg-[#121316]/70"
                  >
                    <span className="text-[#43403B] dark:text-[#C7C3BA]">{item.desc}</span>
                    <kbd className="font-code shrink-0 rounded border border-[#E2DFD7] bg-[#FAF9F6] px-1.5 py-0.5 text-[10.5px] font-medium text-[#5C5852] dark:border-[#2A2E38] dark:bg-[#1E212A] dark:text-[#B9B5AC]">
                      {item.keys.replace(/Mod/g, modLabel)}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
