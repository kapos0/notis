import React, { useEffect, useMemo } from 'react';
import { resolveVaultAssetUrl } from '../services/vaultClient';
import type { ReaderWidth } from '../types/notis';
import { renderMarkdownToHtml, renderPlainTextToHtml } from '../utils/markdown';

interface MarkdownReaderProps {
  content: string;
  isPlainText?: boolean;
  fontSize?: number;
  readerWidth?: ReaderWidth;
  isSplit: boolean;
  splitWidthPercent?: number;
  containerRef: React.RefObject<HTMLDivElement | null>;
  highlightQuery?: string;
  highlightCaseSensitive?: boolean;
  activeHighlightIndex?: number;
  onReaderScroll?: (fraction: number) => void;
  onToggleTask: (taskIndex: number) => void;
  onClickWikiLink: (target: string) => void;
  onOpenLightbox?: (src: string, alt: string) => void;
  onCopyCodeSuccess?: () => void;
}

export const MarkdownReader: React.FC<MarkdownReaderProps> = React.memo(({
  content,
  isPlainText = false,
  fontSize = 15,
  readerWidth = 'wide',
  isSplit,
  splitWidthPercent,
  containerRef,
  highlightQuery,
  highlightCaseSensitive,
  activeHighlightIndex,
  onReaderScroll,
  onToggleTask,
  onClickWikiLink,
  onOpenLightbox,
  onCopyCodeSuccess,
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

    // 1. Interactive task checkboxes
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

    // 2. Copy code block button
    const copyBtn = target.closest<HTMLButtonElement>('[data-copy-code]');
    if (copyBtn) {
      e.preventDefault();
      const block = copyBtn.closest('.notis-code-block');
      const codeText = block?.querySelector('pre code')?.textContent ?? '';
      if (codeText && navigator.clipboard) {
        void navigator.clipboard.writeText(codeText).then(() => {
          const prevText = copyBtn.textContent;
          copyBtn.textContent = 'Kopyalandı ✓';
          onCopyCodeSuccess?.();
          window.setTimeout(() => {
            if (copyBtn.isConnected) {
              copyBtn.textContent = prevText || 'Kopyala';
            }
          }, 1600);
        });
      }
      return;
    }

    // 3. Clickable image lightbox
    if (target instanceof HTMLImageElement && target.hasAttribute('data-lightbox-src')) {
      const src = target.getAttribute('data-lightbox-src');
      const alt = target.getAttribute('data-lightbox-alt') || target.alt || '';
      if (src && onOpenLightbox) {
        e.preventDefault();
        onOpenLightbox(src, alt);
      }
      return;
    }

    // 4. Internal anchor links (footnotes & headings)
    const anchor = target.closest<HTMLAnchorElement>('a[href^="#"]');
    if (anchor && containerRef.current) {
      const hash = anchor.getAttribute('href')?.slice(1);
      if (hash) {
        const dest = containerRef.current.querySelector<HTMLElement>(`#${CSS.escape(hash)}`);
        if (dest) {
          e.preventDefault();
          dest.scrollIntoView({ behavior: 'smooth', block: 'center' });
          return;
        }
      }
    }

    // 5. WikiLinks
    const wikiBtn = target.closest<HTMLElement>('[data-wikilink]');
    if (wikiBtn) {
      const linkTarget = wikiBtn.getAttribute('data-wikilink');
      if (linkTarget) {
        e.preventDefault();
        onClickWikiLink(linkTarget);
      }
    }
  };

  const readerFontPx = Math.max(14, fontSize + 2);

  const widthClass = isSplit
    ? 'w-full max-w-none px-4 py-6 @sm:px-6 @md:px-8 @xl:px-10'
    : readerWidth === 'narrow'
      ? 'w-full max-w-[74ch] px-5 py-8 @md:px-8 @2xl:px-10 @2xl:py-11'
      : readerWidth === 'full'
        ? 'w-full max-w-none px-5 py-8 @md:px-8 @2xl:px-12 @5xl:px-16 @5xl:py-11'
        : 'w-full max-w-[1200px] px-5 py-8 @md:px-8 @2xl:px-12 @5xl:px-16 @5xl:py-11';

  return (
    <div
      ref={containerRef}
      data-testid="markdown-reader"
      style={
        isSplit && typeof splitWidthPercent === 'number'
          ? { flexBasis: `${splitWidthPercent}%` }
          : undefined
      }
      onScroll={(e) => {
        if (!onReaderScroll) return;
        const target = e.currentTarget;
        const maxScroll = target.scrollHeight - target.clientHeight;
        if (maxScroll > 0) {
          onReaderScroll(target.scrollTop / maxScroll);
        }
      }}
      className={`@container h-full min-h-0 min-w-0 overflow-y-auto bg-[#FAF9F6] dark:bg-[#121316] ${
        isSplit && typeof splitWidthPercent === 'number' ? 'shrink-0 grow-0' : 'flex-1 basis-0'
      }`}
    >
      {isPlainText ? (
        <article
          aria-label="Düz metin okuyucu önizlemesi"
          className={`mx-auto ${widthClass}`}
        >
          {renderedHtml ? (
            <pre
              style={{ fontSize: `${Math.max(12, fontSize - 1)}px` }}
              className="notis-plaintext font-code m-0 whitespace-pre-wrap break-words leading-[1.78] text-[#1A1918] dark:text-[#ECEAE4]"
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
          style={{ '--notis-reader-size': `${readerFontPx}px` } as React.CSSProperties}
          className={`notis-prose mx-auto ${widthClass}`}
          dangerouslySetInnerHTML={{
            __html:
              renderedHtml ||
              '<p class="text-[#8A857D] italic">Bu not henüz boş. Yazma moduna geçerek içerik ekleyebilirsiniz.</p>',
          }}
        />
      )}
    </div>
  );
});
