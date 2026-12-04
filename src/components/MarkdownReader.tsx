import React, { useEffect, useMemo } from 'react';
import { resolveVaultAssetUrl } from '../services/vaultClient';
import { renderMarkdownToHtml, renderPlainTextToHtml } from '../utils/markdown';

interface MarkdownReaderProps {
  content: string;
  isPlainText?: boolean;
  isSplit: boolean;
  splitWidthPercent?: number;
  containerRef: React.RefObject<HTMLDivElement | null>;
  highlightQuery?: string;
  highlightCaseSensitive?: boolean;
  activeHighlightIndex?: number;
  onToggleTask: (taskIndex: number) => void;
  onClickWikiLink: (target: string) => void;
}

export const MarkdownReader: React.FC<MarkdownReaderProps> = ({
  content,
  isPlainText = false,
  isSplit,
  splitWidthPercent,
  containerRef,
  highlightQuery,
  highlightCaseSensitive,
  activeHighlightIndex,
  onToggleTask,
  onClickWikiLink,
}) => {
  const renderedHtml = useMemo(
    () =>
      isPlainText
        ? renderPlainTextToHtml(content, {
            highlightQuery,
            highlightCaseSensitive,
            activeHighlightIndex,
          })
        : renderMarkdownToHtml(content, {
            resolveAssetUrl: resolveVaultAssetUrl,
            highlightQuery,
            highlightCaseSensitive,
            activeHighlightIndex,
          }),
    [content, isPlainText, highlightQuery, highlightCaseSensitive, activeHighlightIndex],
  );

  // Smoothly scroll active in-note search highlight into view
  useEffect(() => {
    if (!highlightQuery || activeHighlightIndex === undefined || activeHighlightIndex < 0) return;
    const container = containerRef.current;
    if (!container) return;
    const activeMark = container.querySelector<HTMLElement>(
      `mark[data-search-hit="${activeHighlightIndex}"]`,
    );
    if (activeMark) {
      activeMark.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightQuery, activeHighlightIndex, containerRef, renderedHtml]);

  const handleInteraction = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isPlainText) return;
    const target = e.target as HTMLElement | null;
    if (!target) return;

    if (target instanceof HTMLInputElement && target.classList.contains('notis-task-checkbox')) {
      const idxAttr = target.getAttribute('data-task-index');
      if (idxAttr !== null) {
        const parsed = Number.parseInt(idxAttr, 10);
        if (!Number.isNaN(parsed)) {
          onToggleTask(parsed);
        }
      }
      return;
    }

    const wikiBtn = target.closest<HTMLElement>('[data-wikilink]');
    if (wikiBtn) {
      const linkTarget = wikiBtn.getAttribute('data-wikilink');
      if (linkTarget) {
        e.preventDefault();
        onClickWikiLink(linkTarget);
      }
    }
  };

  return (
    <div
      ref={containerRef}
      data-testid="markdown-reader"
      style={isSplit && typeof splitWidthPercent === 'number' ? { flexBasis: `${splitWidthPercent}%` } : undefined}
      className={`h-full min-h-0 min-w-0 overflow-y-auto bg-[#FAF9F6] dark:bg-[#121316] ${
        isSplit && typeof splitWidthPercent === 'number' ? 'shrink-0 grow-0' : 'flex-1 basis-0'
      }`}
    >
      {isPlainText ? (
        <article
          aria-label="Düz metin okuyucu önizlemesi"
          className={`mx-auto px-6 py-9 sm:px-12 ${
            isSplit ? 'max-w-[74ch]' : 'max-w-[78ch] py-12'
          }`}
        >
          {renderedHtml ? (
            <pre
              className="notis-plaintext font-code m-0 whitespace-pre-wrap break-words text-[14px] leading-[1.78] text-[#1A1918] dark:text-[#ECEAE4]"
              dangerouslySetInnerHTML={{ __html: renderedHtml }}
            />
          ) : (
            <p className="text-sm italic text-[#8A857D]">
              Bu metin belgesi henüz boş. Yazma moduna geçerek içerik ekleyebilirsiniz.
            </p>
          )}
        </article>
      ) : (
        <article
          aria-label="Markdown okuyucu önizlemesi"
          onClick={handleInteraction}
          className={`notis-prose mx-auto px-6 py-9 sm:px-12 ${
            isSplit ? 'max-w-[66ch]' : 'max-w-[68ch] py-12'
          }`}
          dangerouslySetInnerHTML={{
            __html:
              renderedHtml ||
              '<p class="text-[#8A857D] italic">Bu not henüz boş. Yazma moduna geçerek içerik ekleyebilirsiniz.</p>',
          }}
        />
      )}
    </div>
  );
};
