import React from 'react';
import { ArrowUpLeft, FileText, GitFork, Hash, ListTree, X } from 'lucide-react';
import type { BacklinkMatch, VaultFileType } from '../types/vault';
import type { HeadingItem } from '../utils/markdownUtils';

interface RightInspectorProps {
  activeType: VaultFileType | null;
  headings: HeadingItem[];
  backlinks: BacklinkMatch[];
  activeTags: string[];
  allVaultTags: string[];
  onJumpToHeading: (headingId: string) => void;
  onOpenFile: (path: string) => void;
  onSelectTag: (tag: string) => void;
  onClose: () => void;
}

export const RightInspector: React.FC<RightInspectorProps> = React.memo(({
  activeType,
  headings,
  backlinks,
  activeTags,
  allVaultTags,
  onJumpToHeading,
  onOpenFile,
  onSelectTag,
  onClose,
}) => {
  return (
    <aside
      aria-label="Bağlantılar ve Anahat"
      className="flex h-full w-64 shrink-0 flex-col border-l border-zinc-200 bg-[#F7F8FA] text-zinc-800 dark:border-zinc-800/90 dark:bg-[#18191C] dark:text-zinc-200"
    >
      <div className="flex items-center justify-between border-b border-zinc-200 px-3.5 py-2.5 dark:border-zinc-800/90">
        <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
          Sayfa Bilgisi
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Sağ paneli kapat"
          className="rounded p-1 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700 dark:hover:bg-white/10 dark:hover:text-zinc-200"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-zinc-200 dark:divide-zinc-800/80">
        {/* Outline (for Markdown) */}
        {activeType === 'markdown' && (
          <section className="p-3.5">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              <ListTree className="h-3.5 w-3.5" />
              <span>Anahat</span>
              <span className="ml-auto text-[11px] font-normal tabular-nums text-zinc-400">
                {headings.length}
              </span>
            </div>
            {headings.length === 0 ? (
              <p className="text-xs text-zinc-400 dark:text-zinc-500">
                Başlık eklemek için <code className="font-mono">#</code> kullanın.
              </p>
            ) : (
              <ul className="space-y-1">
                {headings.map((h) => (
                  <li key={h.id}>
                    <button
                      type="button"
                      onClick={() => onJumpToHeading(h.id)}
                      style={{ paddingLeft: `${(h.level - 1) * 10 + 6}px` }}
                      className="w-full rounded py-1 pr-2 text-left text-xs text-zinc-600 transition-colors hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/5 dark:hover:text-zinc-100 truncate"
                    >
                      {h.text}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* Backlinks */}
        <section className="p-3.5">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            <ArrowUpLeft className="h-3.5 w-3.5" />
            <span>Geri Bağlantılar</span>
            <span className="ml-auto text-[11px] font-normal tabular-nums text-zinc-400">
              {backlinks.length}
            </span>
          </div>
          {backlinks.length === 0 ? (
            <p className="text-xs text-zinc-400 dark:text-zinc-500">
              Bu dosyaya bağlantı veren başka bir not veya zihin haritası yok.
            </p>
          ) : (
            <div className="space-y-2">
              {backlinks.map((bl) => (
                <button
                  key={`${bl.sourcePath}-${bl.snippet}`}
                  type="button"
                  onClick={() => onOpenFile(bl.sourcePath)}
                  className="block w-full rounded-lg border border-zinc-200 bg-white p-2 text-left transition-colors hover:border-indigo-500/50 dark:border-zinc-800 dark:bg-[#131416] dark:hover:border-indigo-400/50"
                >
                  <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-200">
                    {bl.sourceType === 'mindmap' ? (
                      <GitFork className="h-3 w-3 shrink-0 text-amber-500" />
                    ) : (
                      <FileText className="h-3 w-3 shrink-0 text-indigo-500" />
                    )}
                    <span className="truncate">{bl.sourceName}</span>
                  </div>
                  {bl.snippet && (
                    <p className="mt-1 line-clamp-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                      {bl.snippet}
                    </p>
                  )}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Tags */}
        <section className="p-3.5">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            <Hash className="h-3.5 w-3.5" />
            <span>Etiketler</span>
          </div>
          {activeTags.length > 0 && (
            <div className="mb-2.5 text-xs text-zinc-700 dark:text-zinc-300">
              <span className="text-[11px] text-zinc-400">Bu notta: </span>
              {activeTags.map((tag, idx) => (
                <React.Fragment key={tag}>
                  {idx > 0 && <span className="mx-1 text-zinc-400">·</span>}
                  <button
                    type="button"
                    onClick={() => onSelectTag(tag)}
                    className="font-medium text-sky-600 hover:underline dark:text-sky-400"
                  >
                    #{tag}
                  </button>
                </React.Fragment>
              ))}
            </div>
          )}
          {allVaultTags.length === 0 ? (
            <p className="text-xs text-zinc-400 dark:text-zinc-500">
              Kasada henüz etiket yok.
            </p>
          ) : (
            <div className="flex flex-wrap gap-x-2.5 gap-y-1 text-xs">
              {allVaultTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onSelectTag(tag)}
                  className="text-zinc-600 hover:text-indigo-600 hover:underline dark:text-zinc-400 dark:hover:text-indigo-400"
                >
                  #{tag}
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </aside>
  );
});
