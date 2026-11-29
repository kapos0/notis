import React, { useEffect, useRef } from 'react';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';

interface InNoteSearchBarProps {
  open: boolean;
  query: string;
  caseSensitive: boolean;
  matchCount: number;
  activeMatchIndex: number;
  onQueryChange: (q: string) => void;
  onToggleCaseSensitive: () => void;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
}

export const InNoteSearchBar: React.FC<InNoteSearchBarProps> = ({
  open,
  query,
  caseSensitive,
  matchCount,
  activeMatchIndex,
  onQueryChange,
  onToggleCaseSensitive,
  onPrev,
  onNext,
  onClose,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }
  }, [open]);

  if (!open) return null;

  const counterText = !query.trim()
    ? '0 / 0'
    : matchCount === 0
      ? 'Sonuç yok'
      : `${activeMatchIndex + 1} / ${matchCount}`;

  return (
    <div
      role="search"
      aria-label="Aktif not içinde ara"
      className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#E6E3DC] bg-[#F5F3EE] px-4 py-1.5 dark:border-[#262932] dark:bg-[#17191F]"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <Search className="h-3.5 w-3.5 shrink-0 text-[#8A857D]" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              onClose();
            } else if (e.key === 'Enter') {
              e.preventDefault();
              if (e.shiftKey) onPrev();
              else onNext();
            }
          }}
          placeholder="Bu not içinde ara…"
          aria-label="Bu not içinde ara"
          className="h-7 min-w-[180px] flex-1 bg-transparent text-xs text-[#1A1918] placeholder-[#8A857D] outline-none dark:text-[#ECEAE4] dark:placeholder-[#6E6B64]"
        />
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <span className="font-code min-w-[60px] text-right text-[11px] tabular-nums text-[#6E6A63] dark:text-[#8E8A82]">
          {counterText}
        </span>

        <button
          type="button"
          onClick={onToggleCaseSensitive}
          aria-pressed={caseSensitive}
          aria-label="Büyük/küçük harf duyarlı arama"
          title="Büyük/küçük harf duyarlı"
          className={`font-code flex h-6 items-center justify-center rounded px-1.5 text-[11px] font-medium transition-colors ${
            caseSensitive
              ? 'bg-[#1D4ED8] text-white dark:bg-[#2563EB]'
              : 'text-[#5C5852] hover:bg-[#E7E4DC] dark:text-[#A39F96] dark:hover:bg-[#252934]'
          }`}
        >
          Aa
        </button>

        <button
          type="button"
          onClick={onPrev}
          disabled={matchCount === 0}
          aria-label="Önceki eşleşme"
          title="Önceki eşleşme (Shift+Enter)"
          className="flex h-6 w-6 items-center justify-center rounded text-[#5C5852] transition-colors hover:bg-[#E7E4DC] disabled:opacity-40 dark:text-[#A39F96] dark:hover:bg-[#252934]"
        >
          <ChevronUp className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onNext}
          disabled={matchCount === 0}
          aria-label="Sonraki eşleşme"
          title="Sonraki eşleşme (Enter)"
          className="flex h-6 w-6 items-center justify-center rounded text-[#5C5852] transition-colors hover:bg-[#E7E4DC] disabled:opacity-40 dark:text-[#A39F96] dark:hover:bg-[#252934]"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="Not içi aramayı kapat"
          title="Kapat (ESC)"
          className="flex h-6 w-6 items-center justify-center rounded text-[#5C5852] transition-colors hover:bg-[#E7E4DC] dark:text-[#A39F96] dark:hover:bg-[#252934]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
