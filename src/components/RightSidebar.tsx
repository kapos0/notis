import React from 'react';
import { ArrowUpRight, Hash, ListTree, SlidersHorizontal } from 'lucide-react';
import type { EditorFont, NoteDocument, VaultNode, WorkspaceLayout } from '../types/notis';
import type { DocumentStats, MarkdownHeading } from '../utils/markdown';
import { formatBytes, formatRelativeDateTr } from '../utils/vaultTree';

interface RightSidebarProps {
  activeNote: NoteDocument | null;
  headings: MarkdownHeading[];
  stats: DocumentStats;
  tags: string[];
  outgoingLinks: Array<{ target: string; matchedNode: VaultNode | null }>;
  backlinks: VaultNode[];
  layout: WorkspaceLayout;
  onJumpToHeading: (heading: MarkdownHeading) => void;
  onSelectTag: (tag: string) => void;
  onOpenNotePath: (path: string) => void;
  onCreateLinkedNote: (title: string) => void;
  onToggleFormattingToolbar: () => void;
  onToggleLineNumbers: () => void;
  onToggleFocusMode: () => void;
  onChangeEditorFont: (font: EditorFont) => void;
}

export const RightSidebar: React.FC<RightSidebarProps> = ({
  activeNote,
  headings,
  stats,
  tags,
  outgoingLinks,
  backlinks,
  layout,
  onJumpToHeading,
  onSelectTag,
  onOpenNotePath,
  onCreateLinkedNote,
  onToggleFormattingToolbar,
  onToggleLineNumbers,
  onToggleFocusMode,
  onChangeEditorFont,
}) => {
  const taskPercent =
    stats.tasksTotal > 0 ? Math.round((stats.tasksCompleted / stats.tasksTotal) * 100) : 0;

  return (
    <aside
      aria-label="Belge içindekiler ve modül ayarları"
      className="flex h-full w-64 shrink-0 flex-col overflow-y-auto border-l border-[#E6E3DC] bg-[#F3F1EC] select-none dark:border-[#262932] dark:bg-[#181A1F]"
    >
      {/* Table of Contents */}
      <section className="border-b border-[#E6E3DC] p-3.5 dark:border-[#262932]">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#5C5852] dark:text-[#A39F96]">
          <ListTree className="h-3.5 w-3.5 text-[#8A857D]" />
          <span>İçindekiler</span>
        </div>

        {headings.length === 0 ? (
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
                style={{ paddingLeft: `${Math.min(h.level - 1, 3) * 12}px` }}
                className="block w-full truncate rounded py-1 pr-1 text-left text-xs text-[#43403B] transition-colors hover:bg-[#E7E4DC] hover:text-[#1A1918] dark:text-[#B9B5AC] dark:hover:bg-[#232732] dark:hover:text-[#F6F4EF]"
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
            <div className="mt-3 pt-2.5 border-t border-[#E6E3DC] dark:border-[#262932]">
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="text-[#5C5852] dark:text-[#A39F96]">Görevler</span>
                <span className="font-code tabular-nums text-[#1A1918] dark:text-[#ECEAE4]">
                  {stats.tasksCompleted}/{stats.tasksTotal}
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

      {/* Document Tags & Links */}
      {(tags.length > 0 || outgoingLinks.length > 0 || backlinks.length > 0) && (
        <section className="border-b border-[#E6E3DC] p-3.5 dark:border-[#262932]">
          {tags.length > 0 && (
            <div className="mb-3">
              <div className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-[#5C5852] dark:text-[#A39F96]">
                <Hash className="h-3.5 w-3.5 text-[#8A857D]" />
                <span>Bu Nottaki Etiketler</span>
              </div>
              <div className="flex flex-wrap gap-x-2.5 gap-y-1 text-xs">
                {tags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => onSelectTag(tag)}
                    className="text-[#1D4ED8] hover:underline dark:text-[#60A5FA]"
                  >
                    #{tag}
                  </button>
                ))}
              </div>
            </div>
          )}

          {outgoingLinks.length > 0 && (
            <div className="mb-3">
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
                    className="flex w-full items-center justify-between rounded px-1.5 py-1 text-left text-xs text-[#43403B] transition-colors hover:bg-[#E7E4DC] dark:text-[#C7C3BA] dark:hover:bg-[#232732]"
                  >
                    <span className="truncate">{target}</span>
                    <ArrowUpRight className="h-3 w-3 shrink-0 text-[#8A857D]" />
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
                    className="flex w-full items-center justify-between rounded px-1.5 py-1 text-left text-xs text-[#43403B] transition-colors hover:bg-[#E7E4DC] dark:text-[#C7C3BA] dark:hover:bg-[#232732]"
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
      <section className="p-3.5">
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
            <span>Odak modu</span>
            <input
              type="checkbox"
              checked={layout.focusMode}
              onChange={onToggleFocusMode}
              className="h-3.5 w-3.5 accent-[#1D4ED8]"
            />
          </label>

          <div className="pt-2">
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
        </div>
      </section>
    </aside>
  );
};
