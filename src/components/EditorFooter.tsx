import React from 'react';
import { Type } from 'lucide-react';
import type { ViewMode } from '../types/notis';
import type { DocumentStats } from '../utils/markdown';

interface EditorFooterProps {
  stats: DocumentStats;
  cursor: { line: number; column: number };
  saveState: 'saved' | 'saving' | 'dirty';
  viewMode: ViewMode;
  isPlainText?: boolean;
  formattingToolbarOpen: boolean;
  onToggleFormattingToolbar: () => void;
}

export const EditorFooter: React.FC<EditorFooterProps> = React.memo(({
  stats,
  cursor,
  saveState,
  viewMode,
  isPlainText = false,
  formattingToolbarOpen,
  onToggleFormattingToolbar,
}) => {
  const saveLabel =
    saveState === 'saving' ? 'Kaydediliyor…' : saveState === 'dirty' ? 'Değişiklik var' : 'Kaydedildi';

  return (
    <footer className="flex h-8 shrink-0 items-center justify-between gap-4 border-t border-[#E6E3DC] bg-[#FAF9F6] px-4 text-xs text-[#6E6A63] select-none dark:border-[#262932] dark:bg-[#121316] dark:text-[#8E8A82]">
      <div className="flex items-center gap-2 overflow-hidden whitespace-nowrap">
        <span className="font-code tabular-nums">{stats.words} kelime</span>
        <span aria-hidden="true">·</span>
        <span className="font-code hidden tabular-nums sm:inline">{stats.characters} karakter</span>
        <span className="hidden sm:inline" aria-hidden="true">
          ·
        </span>
        <span className="font-code tabular-nums">{stats.readingMinutes} dk okuma</span>
        {!isPlainText && stats.tasksTotal > 0 && (
          <>
            <span aria-hidden="true">·</span>
            <span className="font-code tabular-nums">
              {stats.tasksCompleted}/{stats.tasksTotal} görev
            </span>
          </>
        )}
      </div>

      <div className="flex items-center gap-3 whitespace-nowrap">
        {viewMode !== 'read' && (
          <>
            {!isPlainText && (
              <button
                type="button"
                onClick={onToggleFormattingToolbar}
                aria-pressed={formattingToolbarOpen}
                className="flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-[#5C5852] transition-colors hover:bg-[#ECE9E2] hover:text-[#1A1918] dark:text-[#A39F96] dark:hover:bg-[#1E2128] dark:hover:text-[#ECEAE4]"
              >
                <Type className="h-3 w-3" />
                <span className="hidden md:inline">
                  {formattingToolbarOpen ? 'Araç çubuğunu gizle' : 'Araç çubuğunu göster'}
                </span>
              </button>
            )}
            <span className="font-code hidden tabular-nums sm:inline">
              St {cursor.line}, Stn {cursor.column}
            </span>
          </>
        )}
        <span className="font-medium text-[#5C5852] dark:text-[#A39F96]">{saveLabel}</span>
      </div>
    </footer>
  );
});
