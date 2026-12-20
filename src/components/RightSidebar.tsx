import React from 'react';
import { ArrowUpRight, Keyboard, ListTree, Minus, Plus, SlidersHorizontal } from 'lucide-react';
import type { EditorFont, NoteDocument, ReaderWidth, VaultNode, WorkspaceLayout } from '../types/notis';
import type { DocumentStats, MarkdownHeading } from '../utils/markdown';
import { formatBytes, formatRelativeDateTr, isPlainTextNote } from '../utils/vaultTree';

interface RightSidebarProps {
  width: number;
  activeNote: NoteDocument | null;
  headings: MarkdownHeading[];
  stats: DocumentStats;
  outgoingLinks: Array<{ target: string; matchedNode: VaultNode | null }>;
  backlinks: VaultNode[];
  layout: WorkspaceLayout;
  onJumpToHeading: (heading: MarkdownHeading) => void;
  onOpenNotePath: (path: string) => void;
  onCreateLinkedNote: (title: string) => void;
  onToggleFormattingToolbar: () => void;
  onToggleLineNumbers: () => void;
  onToggleScrollSync: () => void;
  onToggleFocusMode: () => void;
  onChangeEditorFont: (font: EditorFont) => void;
  onChangeReaderWidth: (width: ReaderWidth) => void;
  onChangeFontSize: (nextSize: number) => void;
  onOpenShortcuts: () => void;
}

export const RightSidebar: React.FC<RightSidebarProps> = React.memo(({
  width,
  activeNote,
  headings,
  stats,
  outgoingLinks,
  backlinks,
  layout,
  onJumpToHeading,
  onOpenNotePath,
  onCreateLinkedNote,
  onToggleFormattingToolbar,
  onToggleLineNumbers,
  onToggleScrollSync,
  onToggleFocusMode,
  onChangeEditorFont,
  onChangeReaderWidth,
  onChangeFontSize,
  onOpenShortcuts,
}) => {
  const isPlainText = activeNote ? isPlainTextNote(activeNote.name) : false;
  const taskPercent =
    stats.tasksTotal > 0 ? Math.round((stats.tasksCompleted / stats.tasksTotal) * 100) : 0;

  return (
    <aside
      aria-label="Belge içindekiler ve modül ayarları"
      data-testid="right-sidebar"
      style={{ width: `${width}px` }}
      className="flex h-full shrink-0 flex-col overflow-y-auto bg-[#F3F1EC] select-none dark:bg-[#181A1F]"
    >
      {/* Table of Contents */}
      <section className="border-b border-[#E6E3DC] p-3.5 dark:border-[#262932]">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#5C5852] dark:text-[#A39F96]">
          <ListTree className="h-3.5 w-3.5 text-[#8A857D]" />
          <span>İçindekiler</span>
        </div>

        {isPlainText ? (
          <p className="text-xs text-[#8A857D] dark:text-[#7D7A73]">
            Düz metin (<span className="font-code">.txt</span>) belgeleri satır bazlı görüntülenir.
          </p>
        ) : headings.length === 0 ? (
          <p className="text-xs text-[#8A857D] dark:text-[#7D7A73]">
            Başlık eklemek için <span className="font-code">#</span> kullanın.
          </p>
        ) : (
          <nav aria-label="Başlık listesi" className="space-y-0.5">
            {headings.map((h) => (
              <button
                key={`${h.id}-${h.line}`}
                type="button"
                onClick={() => onJumpToHeading(h)}
                style={{ paddingLeft: `${Math.min(h.level - 1, 3) * 12 + 6}px` }}
                className="block w-full truncate rounded-md py-1 pr-1.5 text-left text-xs text-[#43403B] transition-colors hover:bg-[#E7E4DC] hover:text-[#1A1918] dark:text-[#B9B5AC] dark:hover:bg-[#232732] dark:hover:text-[#F6F4EF]"
              >
                {h.text}
              </button>
            ))}
          </nav>
        )}
      </section>

      {/* Document Properties */}
      {activeNote && (
        <section className="border-b border-[#E6E3DC] p-3.5 dark:border-[#262932]">
          <h2 className="mb-2.5 text-xs font-semibold text-[#5C5852] dark:text-[#A39F96]">
            Belge Bilgisi
          </h2>
          <dl className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#8A857D] dark:text-[#7D7A73]">Dosya</dt>
              <dd className="font-code truncate text-right text-[#1A1918] dark:text-[#ECEAE4]">
                {activeNote.name}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#8A857D] dark:text-[#7D7A73]">Biçim</dt>
              <dd className="font-code text-[#1A1918] dark:text-[#ECEAE4]">
                {isPlainText ? 'Düz Metin (.txt)' : 'Markdown (.md)'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#8A857D] dark:text-[#7D7A73]">Kelime</dt>
              <dd className="font-code tabular-nums text-[#1A1918] dark:text-[#ECEAE4]">
                {stats.words}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#8A857D] dark:text-[#7D7A73]">Okuma süresi</dt>
              <dd className="font-code tabular-nums text-[#1A1918] dark:text-[#ECEAE4]">
                {stats.readingMinutes} dk
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#8A857D] dark:text-[#7D7A73]">Boyut</dt>
              <dd className="font-code tabular-nums text-[#1A1918] dark:text-[#ECEAE4]">
                {formatBytes(activeNote.size)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#8A857D] dark:text-[#7D7A73]">Güncelleme</dt>
              <dd className="font-code tabular-nums text-[#1A1918] dark:text-[#ECEAE4]">
                {formatRelativeDateTr(activeNote.updatedAt)}
              </dd>
            </div>
          </dl>

          {stats.tasksTotal > 0 && (
            <div className="mt-3 border-t border-[#E6E3DC] pt-2.5 dark:border-[#262932]">
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="text-[#5C5852] dark:text-[#A39F96]">Görevler</span>
                <span className="font-code tabular-nums text-[#1A1918] dark:text-[#ECEAE4]">
                  {stats.tasksCompleted}/{stats.tasksTotal} ({taskPercent}%)
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E2DFD7] dark:bg-[#262932]">
                <div
                  className="h-full rounded-full bg-[#1D4ED8] transition-all duration-200 dark:bg-[#60A5FA]"
                  style={{ width: `${taskPercent}%` }}
                />
              </div>
            </div>
          )}
        </section>
      )}

      {/* Document Links */}
      {(outgoingLinks.length > 0 || backlinks.length > 0) && (
        <section className="border-b border-[#E6E3DC] p-3.5 dark:border-[#262932]">
          {outgoingLinks.length > 0 && (
            <div className={backlinks.length > 0 ? 'mb-3' : ''}>
              <div className="mb-1.5 text-xs font-semibold text-[#5C5852] dark:text-[#A39F96]">
                Bağlantılı Notlar
              </div>
              <div className="space-y-1">
                {outgoingLinks.map(({ target, matchedNode }) => (
                  <button
                    key={target}
                    type="button"
                    onClick={() =>
                      matchedNode ? onOpenNotePath(matchedNode.path) : onCreateLinkedNote(target)
                    }
                    className="flex w-full items-center justify-between gap-2 rounded-md px-1.5 py-1 text-left text-xs text-[#43403B] transition-colors hover:bg-[#E7E4DC] dark:text-[#C7C3BA] dark:hover:bg-[#232732]"
                  >
                    <span className="truncate">{target}</span>
                    {matchedNode ? (
                      <ArrowUpRight className="h-3 w-3 shrink-0 text-[#8A857D]" />
                    ) : (
                      <span className="shrink-0 rounded bg-[#1D4ED8]/10 px-1.5 py-0.5 text-[10px] font-medium text-[#1D4ED8] dark:bg-[#60A5FA]/15 dark:text-[#93C5FD]">
                        Oluştur
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {backlinks.length > 0 && (
            <div>
              <div className="mb-1.5 text-xs font-semibold text-[#5C5852] dark:text-[#A39F96]">
                Geri Bağlantılar ({backlinks.length})
              </div>
              <div className="space-y-1">
                {backlinks.map((node) => (
                  <button
                    key={node.path}
                    type="button"
                    onClick={() => onOpenNotePath(node.path)}
                    className="flex w-full items-center justify-between gap-2 rounded-md px-1.5 py-1 text-left text-xs text-[#43403B] transition-colors hover:bg-[#E7E4DC] dark:text-[#C7C3BA] dark:hover:bg-[#232732]"
                  >
                    <span className="truncate">{node.title}</span>
                    <ArrowUpRight className="h-3 w-3 shrink-0 text-[#8A857D]" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Modular Workspace Controls */}
      <section className="flex-1 p-3.5">
        <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-[#5C5852] dark:text-[#A39F96]">
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#8A857D]" />
          <span>Modüler Düzen</span>
        </div>

        <div className="space-y-2 text-xs">
          <label className="flex cursor-pointer items-center justify-between py-0.5 text-[#43403B] dark:text-[#C7C3BA]">
            <span>Biçimlendirme çubuğu</span>
            <input
              type="checkbox"
              checked={layout.formattingToolbarOpen}
              onChange={onToggleFormattingToolbar}
              className="h-3.5 w-3.5 accent-[#1D4ED8]"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between py-0.5 text-[#43403B] dark:text-[#C7C3BA]">
            <span>Satır numaraları</span>
            <input
              type="checkbox"
              checked={layout.lineNumbersVisible}
              onChange={onToggleLineNumbers}
              className="h-3.5 w-3.5 accent-[#1D4ED8]"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between py-0.5 text-[#43403B] dark:text-[#C7C3BA]">
            <span>Eşzamanlı kaydırma</span>
            <input
              type="checkbox"
              checked={layout.scrollSync}
              onChange={onToggleScrollSync}
              className="h-3.5 w-3.5 accent-[#1D4ED8]"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between py-0.5 text-[#43403B] dark:text-[#C7C3BA]">
            <span>Odak modu</span>
            <input
              type="checkbox"
              checked={layout.focusMode}
              onChange={onToggleFocusMode}
              className="h-3.5 w-3.5 accent-[#1D4ED8]"
            />
          </label>

          <div className="pt-2">
            <div className="mb-1.5 flex items-center justify-between text-[#8A857D] dark:text-[#7D7A73]">
              <span>Yazı boyutu</span>
              <span className="font-code tabular-nums text-[#1A1918] dark:text-[#ECEAE4]">
                {layout.editorFontSize}px
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1 rounded-md border border-[#E2DFD7] bg-[#FAF9F6] p-0.5 dark:border-[#2A2E38] dark:bg-[#121316]">
              <button
                type="button"
                disabled={layout.editorFontSize <= 12}
                onClick={() => onChangeFontSize(Math.max(12, layout.editorFontSize - 1))}
                aria-label="Yazı boyutunu küçült"
                title="Küçült (Ctrl+-)"
                className="flex items-center justify-center rounded py-1 text-[#5C5852] transition-colors hover:bg-[#ECE9E2] hover:text-[#1A1918] disabled:opacity-40 dark:text-[#A39F96] dark:hover:bg-[#232732] dark:hover:text-[#F6F4EF]"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onChangeFontSize(15)}
                title="Varsayılana sıfırla (Ctrl+0)"
                className="rounded py-1 text-center text-[11px] font-medium text-[#5C5852] transition-colors hover:bg-[#ECE9E2] hover:text-[#1A1918] dark:text-[#A39F96] dark:hover:bg-[#232732] dark:hover:text-[#F6F4EF]"
              >
                Normal
              </button>
              <button
                type="button"
                disabled={layout.editorFontSize >= 22}
                onClick={() => onChangeFontSize(Math.min(22, layout.editorFontSize + 1))}
                aria-label="Yazı boyutunu büyüt"
                title="Büyüt (Ctrl++)"
                className="flex items-center justify-center rounded py-1 text-[#5C5852] transition-colors hover:bg-[#ECE9E2] hover:text-[#1A1918] disabled:opacity-40 dark:text-[#A39F96] dark:hover:bg-[#232732] dark:hover:text-[#F6F4EF]"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="pt-1.5">
            <div className="mb-1.5 text-[#8A857D] dark:text-[#7D7A73]">Yazma yazı tipi</div>
            <div className="grid grid-cols-3 gap-1 rounded-md border border-[#E2DFD7] bg-[#FAF9F6] p-0.5 dark:border-[#2A2E38] dark:bg-[#121316]">
              {(
                [
                  { id: 'mono', label: 'Mono' },
                  { id: 'sans', label: 'Sans' },
                  { id: 'serif', label: 'Serif' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeEditorFont(item.id)}
                  aria-pressed={layout.editorFont === item.id}
                  className={`rounded py-1 text-center text-[11px] font-medium transition-colors ${
                    layout.editorFont === item.id
                      ? 'bg-[#E7E4DC] text-[#1A1918] dark:bg-[#262932] dark:text-[#F6F4EF]'
                      : 'text-[#5C5852] hover:text-[#1A1918] dark:text-[#A39F96] dark:hover:text-[#ECEAE4]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-1.5">
            <div className="mb-1.5 text-[#8A857D] dark:text-[#7D7A73]">Sayfa genişliği</div>
            <div className="grid grid-cols-3 gap-1 rounded-md border border-[#E2DFD7] bg-[#FAF9F6] p-0.5 dark:border-[#2A2E38] dark:bg-[#121316]">
              {(
                [
                  { id: 'narrow', label: 'Dar' },
                  { id: 'wide', label: 'Geniş' },
                  { id: 'full', label: 'Tam' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeReaderWidth(item.id)}
                  aria-pressed={layout.readerWidth === item.id}
                  className={`rounded py-1 text-center text-[11px] font-medium transition-colors ${
                    layout.readerWidth === item.id
                      ? 'bg-[#E7E4DC] text-[#1A1918] dark:bg-[#262932] dark:text-[#F6F4EF]'
                      : 'text-[#5C5852] hover:text-[#1A1918] dark:text-[#A39F96] dark:hover:text-[#ECEAE4]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-3">
            <button
              type="button"
              onClick={onOpenShortcuts}
              className="flex w-full items-center justify-between rounded-md border border-[#E2DFD7] bg-[#FAF9F6] px-2.5 py-1.5 text-[11.5px] font-medium text-[#5C5852] transition-colors hover:bg-[#EAE7DF] hover:text-[#1A1918] dark:border-[#2A2E38] dark:bg-[#121316] dark:text-[#A39F96] dark:hover:bg-[#232732] dark:hover:text-[#F6F4EF]"
            >
              <span className="flex items-center gap-1.5">
                <Keyboard className="h-3.5 w-3.5 text-[#8A857D]" />
                <span>Klavye Kısayolları</span>
              </span>
              <kbd className="font-code text-[10px] text-[#8A857D]">Ctrl+/</kbd>
            </button>
          </div>
        </div>
      </section>
    </aside>
  );
});
