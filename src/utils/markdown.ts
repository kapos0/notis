import DOMPurify from 'dompurify';
import { Marked } from 'marked';

export interface MarkdownHeading {
  id: string;
  level: number;
  text: string;
  line: number;
}

export interface DocumentStats {
  words: number;
  characters: number;
  paragraphs: number;
  readingMinutes: number;
  tasksCompleted: number;
  tasksTotal: number;
}

export type FormatAction =
  | 'bold'
  | 'italic'
  | 'strike'
  | 'highlight'
  | 'code'
  | 'codeblock'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'quote'
  | 'callout'
  | 'ul'
  | 'ol'
  | 'task'
  | 'link'
  | 'wikilink'
  | 'table'
  | 'footnote'
  | 'hr';

export interface FormatResult {
  content: string;
  selectionStart: number;
  selectionEnd: number;
}

export interface InNoteMatch {
  start: number;
  end: number;
  line: number;
}

const TURKISH_MAP: Record<string, string> = {
  ç: 'c',
  ğ: 'g',
  ı: 'i',
  İ: 'i',
  ö: 'o',
  ş: 's',
  ü: 'u',
  Ç: 'c',
  Ğ: 'g',
  Ö: 'o',
  Ş: 's',
  Ü: 'u',
};

const CALLOUT_LABELS: Record<string, { type: string; label: string }> = {
  NOTE: { type: 'note', label: 'Not' },
  TIP: { type: 'tip', label: 'İpucu' },
  IMPORTANT: { type: 'important', label: 'Önemli' },
  WARNING: { type: 'warning', label: 'Uyarı' },
  CAUTION: { type: 'caution', label: 'Dikkat' },
};

export function slugifyHeading(text: string): string {
  const mapped = text.replace(/[çğıİöşüÇĞÖŞÜ]/g, (ch) => TURKISH_MAP[ch] ?? ch);
  return (
    mapped
      .toLowerCase()
      .replace(/[`*_~[\]()]/g, '')
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-') || 'bolum'
  );
}

function createSlugTracker() {
  const counts = new Map<string, number>();
  return (text: string): string => {
    const base = slugifyHeading(text);
    const seen = counts.get(base) ?? 0;
    counts.set(base, seen + 1);
    return seen === 0 ? base : `${base}-${seen + 1}`;
  };
}

export function extractHeadings(markdown: string): MarkdownHeading[] {
  const lines = markdown.split(/\r?\n/);
  const headings: MarkdownHeading[] = [];
  const nextSlug = createSlugTracker();
  let inFence = false;
  let fenceChar = '';

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (!inFence) {
        inFence = true;
        fenceChar = marker;
      } else if (marker === fenceChar) {
        inFence = false;
        fenceChar = '';
      }
      continue;
    }
    if (inFence) continue;

    const match = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (match) {
      const level = match[1].length;
      const rawText = match[2]
        .replace(/\*\*(.*?)\*\*/g, '$1')
        .replace(/\*(.*?)\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .trim();
      headings.push({
        id: nextSlug(rawText),
        level,
        text: rawText,
        line: i + 1,
      });
    }
  }

  return headings;
}

export function extractWikiLinks(markdown: string): string[] {
  const stripped = markdown
    .replace(/```[\s\S]*?```/g, '')
    .replace(/~~~[\s\S]*?~~~/g, '')
    .replace(/`[^`]*`/g, '');
  const matches = stripped.matchAll(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g);
  const links = new Set<string>();
  for (const match of matches) {
    const target = match[1].trim();
    if (target) links.add(target);
  }
  return Array.from(links);
}

export function computeDocumentStats(markdown: string): DocumentStats {
  const trimmed = markdown.trim();
  if (!trimmed) {
    return {
      words: 0,
      characters: 0,
      paragraphs: 0,
      readingMinutes: 0,
      tasksCompleted: 0,
      tasksTotal: 0,
    };
  }

  const lines = markdown.split(/\r?\n/);
  let inFence = false;
  let fenceChar = '';
  let tasksTotal = 0;
  let tasksCompleted = 0;

  for (const line of lines) {
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (!inFence) {
        inFence = true;
        fenceChar = marker;
      } else if (marker === fenceChar) {
        inFence = false;
        fenceChar = '';
      }
      continue;
    }
    if (inFence) continue;

    const taskMatch = line.match(/^\s*[-*+]\s+\[([ xX])\]\s+/);
    if (taskMatch) {
      tasksTotal += 1;
      if (taskMatch[1].toLowerCase() === 'x') {
        tasksCompleted += 1;
      }
    }
  }

  const plainForWords = trimmed
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`~|[\]()-]/g, ' ')
    .trim();

  const words = plainForWords ? plainForWords.split(/\s+/).filter(Boolean).length : 0;
  const paragraphs = trimmed
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean).length;

  return {
    words,
    characters: markdown.length,
    paragraphs,
    readingMinutes: words > 0 ? Math.max(1, Math.ceil(words / 200)) : 0,
    tasksCompleted,
    tasksTotal,
  };
}

export function toggleTaskAtIndex(markdown: string, targetIndex: number): string {
  if (targetIndex < 0) return markdown;
  const lines = markdown.split(/\r?\n/);
  let inFence = false;
  let fenceChar = '';
  let currentTaskIdx = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (!inFence) {
        inFence = true;
        fenceChar = marker;
      } else if (marker === fenceChar) {
        inFence = false;
        fenceChar = '';
      }
      continue;
    }
    if (inFence) continue;

    const taskMatch = line.match(/^(\s*[-*+]\s+\[)([ xX])(\]\s+.*)$/);
    if (taskMatch) {
      if (currentTaskIdx === targetIndex) {
        const nextMark = taskMatch[2].toLowerCase() === 'x' ? ' ' : 'x';
        lines[i] = `${taskMatch[1]}${nextMark}${taskMatch[3]}`;
        return lines.join('\n');
      }
      currentTaskIdx += 1;
    }
  }

  return markdown;
}

export function applyMarkdownFormat(
  content: string,
  selectionStart: number,
  selectionEnd: number,
  action: FormatAction,
): FormatResult {
  const before = content.slice(0, selectionStart);
  const selected = content.slice(selectionStart, selectionEnd);
  const after = content.slice(selectionEnd);

  const wrapInline = (prefix: string, suffix: string, placeholder: string): FormatResult => {
    // Toggle OFF if selection is immediately surrounded by prefix/suffix
    if (selected && before.endsWith(prefix) && after.startsWith(suffix)) {
      const next = `${before.slice(0, -prefix.length)}${selected}${after.slice(suffix.length)}`;
      return {
        content: next,
        selectionStart: selectionStart - prefix.length,
        selectionEnd: selectionEnd - prefix.length,
      };
    }
    // Toggle OFF if selection itself includes prefix/suffix
    if (
      selected.length > prefix.length + suffix.length &&
      selected.startsWith(prefix) &&
      selected.endsWith(suffix)
    ) {
      const unwrapped = selected.slice(prefix.length, -suffix.length);
      return {
        content: `${before}${unwrapped}${after}`,
        selectionStart,
        selectionEnd: selectionStart + unwrapped.length,
      };
    }

    const inner = selected || placeholder;
    const next = `${before}${prefix}${inner}${suffix}${after}`;
    return {
      content: next,
      selectionStart: selectionStart + prefix.length,
      selectionEnd: selectionStart + prefix.length + inner.length,
    };
  };

  const applyHeading = (level: 1 | 2 | 3, placeholder: string): FormatResult => {
    const prefix = `${'#'.repeat(level)} `;
    const lineStart = before.lastIndexOf('\n') + 1;
    const lineEndIdx = content.indexOf('\n', selectionEnd);
    const lineEnd = lineEndIdx === -1 ? content.length : lineEndIdx;
    const block = content.slice(lineStart, lineEnd);

    if (!block.trim()) {
      const inserted = `${prefix}${placeholder}`;
      const next = `${content.slice(0, lineStart)}${inserted}${content.slice(lineEnd)}`;
      return {
        content: next,
        selectionStart: lineStart + prefix.length,
        selectionEnd: lineStart + inserted.length,
      };
    }

    const transformed = block
      .split('\n')
      .map((line) => {
        if (line.startsWith(prefix)) {
          return line.slice(prefix.length);
        }
        const strippedHeading = line.replace(/^#{1,6}\s+/, '');
        return `${prefix}${strippedHeading}`;
      })
      .join('\n');

    const next = `${content.slice(0, lineStart)}${transformed}${content.slice(lineEnd)}`;
    return {
      content: next,
      selectionStart: lineStart,
      selectionEnd: lineStart + transformed.length,
    };
  };

  const prefixLines = (prefix: string, placeholder: string, numbered = false): FormatResult => {
    const lineStart = before.lastIndexOf('\n') + 1;
    const lineEndIdx = content.indexOf('\n', selectionEnd);
    const lineEnd = lineEndIdx === -1 ? content.length : lineEndIdx;
    const block = content.slice(lineStart, lineEnd);

    if (!block.trim()) {
      const inserted = `${prefix}${placeholder}`;
      const next = `${content.slice(0, lineStart)}${inserted}${content.slice(lineEnd)}`;
      return {
        content: next,
        selectionStart: lineStart + prefix.length,
        selectionEnd: lineStart + inserted.length,
      };
    }

    const lines = block.split('\n');
    const transformed = numbered
      ? lines
          .map((line, i) => (/^\d+\.\s+/.test(line) ? line.replace(/^\d+\.\s+/, '') : `${i + 1}. ${line}`))
          .join('\n')
      : lines
          .map((line) => (line.startsWith(prefix) ? line.slice(prefix.length) : `${prefix}${line}`))
          .join('\n');

    const next = `${content.slice(0, lineStart)}${transformed}${content.slice(lineEnd)}`;
    return {
      content: next,
      selectionStart: lineStart,
      selectionEnd: lineStart + transformed.length,
    };
  };

  switch (action) {
    case 'bold':
      return wrapInline('**', '**', 'kalın metin');
    case 'italic':
      return wrapInline('*', '*', 'italik metin');
    case 'strike':
      return wrapInline('~~', '~~', 'üstü çizili');
    case 'highlight':
      return wrapInline('==', '==', 'vurgulu metin');
    case 'code':
      return wrapInline('`', '`', 'kod');
    case 'codeblock': {
      const inner = selected || '// kod bloğu';
      const lead = before.length > 0 && !before.endsWith('\n') ? '\n' : '';
      const trail = after.length > 0 && !after.startsWith('\n') ? '\n' : '';
      const block = `${lead}\`\`\`\n${inner}\n\`\`\`${trail}`;
      const start = selectionStart + lead.length + 4;
      return {
        content: `${before}${block}${after}`,
        selectionStart: start,
        selectionEnd: start + inner.length,
      };
    }
    case 'h1':
      return applyHeading(1, 'Başlık 1');
    case 'h2':
      return applyHeading(2, 'Başlık 2');
    case 'h3':
      return applyHeading(3, 'Başlık 3');
    case 'quote':
      return prefixLines('> ', 'Alıntı');
    case 'callout': {
      const inner = selected || 'Önemli not içeriği buraya yazılır.';
      const lead = before.length > 0 && !before.endsWith('\n') ? '\n\n' : '';
      const header = '> [!NOTE]\n> ';
      const block = `${lead}${header}${inner}\n`;
      const start = selectionStart + lead.length + header.length;
      return {
        content: `${before}${block}${after}`,
        selectionStart: start,
        selectionEnd: start + inner.length,
      };
    }
    case 'ul':
      return prefixLines('- ', 'Liste öğesi');
    case 'ol':
      return prefixLines('1. ', 'Sıralı öğe', true);
    case 'task':
      return prefixLines('- [ ] ', 'Yapılacak görev');
    case 'link': {
      const label = selected || 'bağlantı metni';
      const snippet = `[${label}](https://)`;
      return {
        content: `${before}${snippet}${after}`,
        selectionStart: selectionStart + label.length + 3,
        selectionEnd: selectionStart + snippet.length - 1,
      };
    }
    case 'wikilink': {
      const label = selected || 'Not Adı';
      const snippet = `[[${label}]]`;
      return {
        content: `${before}${snippet}${after}`,
        selectionStart: selectionStart + 2,
        selectionEnd: selectionStart + 2 + label.length,
      };
    }
    case 'table': {
      const lead = before.length > 0 && !before.endsWith('\n') ? '\n\n' : '';
      const table = `${lead}| Sütun 1 | Sütun 2 |\n| --- | --- |\n| Değer | Değer |\n`;
      const cursor = selectionStart + lead.length + 2;
      return {
        content: `${before}${table}${after}`,
        selectionStart: cursor,
        selectionEnd: cursor + 7,
      };
    }
    case 'footnote': {
      let maxNum = 0;
      for (const m of content.matchAll(/\[\^(\d+)\]/g)) {
        const val = Number.parseInt(m[1], 10);
        if (val > maxNum) maxNum = val;
      }
      const num = maxNum + 1;
      const marker = `[^${num}]`;
      const placeholder = 'Dipnot açıklaması';
      const def = `\n\n[^${num}]: ${placeholder}`;
      const next = `${before}${selected}${marker}${after}${def}`;
      const start = next.length - placeholder.length;
      return {
        content: next,
        selectionStart: start,
        selectionEnd: start + placeholder.length,
      };
    }
    case 'hr': {
      const lead = before.length > 0 && !before.endsWith('\n') ? '\n\n' : '';
      const snippet = `${lead}---\n\n`;
      const pos = selectionStart + snippet.length;
      return {
        content: `${before}${snippet}${after}`,
        selectionStart: pos,
        selectionEnd: pos,
      };
    }
  }
}

/**
 * Smart Enter continuation for Markdown lists, task checkboxes, ordered lists, and quotes.
 * Returns null if the current line does not have a continuable Markdown prefix.
 */
export function handleSmartMarkdownEnter(
  content: string,
  selectionStart: number,
  selectionEnd: number,
): FormatResult | null {
  if (selectionStart !== selectionEnd) return null;

  const lineStart = content.lastIndexOf('\n', selectionStart - 1) + 1;
  const lineUpToCursor = content.slice(lineStart, selectionStart);
  const lineEndIdx = content.indexOf('\n', selectionStart);
  const lineEnd = lineEndIdx === -1 ? content.length : lineEndIdx;
  const fullLine = content.slice(lineStart, lineEnd);

  // Task list: "- [ ] text" or "- [x] text"
  const taskMatch = lineUpToCursor.match(/^(\s*)([-*+])\s+\[[ xX]\]\s+(.*)$/);
  if (taskMatch) {
    const [, indent, bullet, body] = taskMatch;
    if (!body.trim() && fullLine.trim() === `${bullet} [ ]` || (!body.trim() && fullLine.trim().length <= 5)) {
      const next = `${content.slice(0, lineStart)}${content.slice(lineEnd)}`;
      return { content: next, selectionStart: lineStart, selectionEnd: lineStart };
    }
    const insertion = `\n${indent}${bullet} [ ] `;
    const pos = selectionStart + insertion.length;
    return {
      content: `${content.slice(0, selectionStart)}${insertion}${content.slice(selectionEnd)}`,
      selectionStart: pos,
      selectionEnd: pos,
    };
  }

  // Unordered list: "- text", "* text", "+ text"
  const ulMatch = lineUpToCursor.match(/^(\s*)([-*+])\s+(.*)$/);
  if (ulMatch) {
    const [, indent, bullet, body] = ulMatch;
    if (!body.trim() && fullLine.trim() === bullet) {
      const next = `${content.slice(0, lineStart)}${content.slice(lineEnd)}`;
      return { content: next, selectionStart: lineStart, selectionEnd: lineStart };
    }
    const insertion = `\n${indent}${bullet} `;
    const pos = selectionStart + insertion.length;
    return {
      content: `${content.slice(0, selectionStart)}${insertion}${content.slice(selectionEnd)}`,
      selectionStart: pos,
      selectionEnd: pos,
    };
  }

  // Ordered list: "1. text"
  const olMatch = lineUpToCursor.match(/^(\s*)(\d+)\.\s+(.*)$/);
  if (olMatch) {
    const [, indent, numStr, body] = olMatch;
    if (!body.trim() && fullLine.trim() === `${numStr}.`) {
      const next = `${content.slice(0, lineStart)}${content.slice(lineEnd)}`;
      return { content: next, selectionStart: lineStart, selectionEnd: lineStart };
    }
    const nextNum = Number.parseInt(numStr, 10) + 1;
    const insertion = `\n${indent}${nextNum}. `;
    const pos = selectionStart + insertion.length;
    return {
      content: `${content.slice(0, selectionStart)}${insertion}${content.slice(selectionEnd)}`,
      selectionStart: pos,
      selectionEnd: pos,
    };
  }

  // Blockquote: "> text"
  const quoteMatch = lineUpToCursor.match(/^(\s*>\s?)(.*)$/);
  if (quoteMatch) {
    const [, prefix, body] = quoteMatch;
    if (!body.trim() && fullLine.trim() === '>') {
      const next = `${content.slice(0, lineStart)}${content.slice(lineEnd)}`;
      return { content: next, selectionStart: lineStart, selectionEnd: lineStart };
    }
    const insertion = `\n${prefix}`;
    const pos = selectionStart + insertion.length;
    return {
      content: `${content.slice(0, selectionStart)}${insertion}${content.slice(selectionEnd)}`,
      selectionStart: pos,
      selectionEnd: pos,
    };
  }

  return null;
}

/**
 * Handles Tab and Shift+Tab indentation for single cursor and multi-line selections.
 */
export function handleEditorIndent(
  content: string,
  selectionStart: number,
  selectionEnd: number,
  outdent: boolean,
): FormatResult {
  const indentUnit = '  ';
  const hasMultiLine = content.slice(selectionStart, selectionEnd).includes('\n');

  if (!outdent && !hasMultiLine) {
    const next = `${content.slice(0, selectionStart)}${indentUnit}${content.slice(selectionEnd)}`;
    return {
      content: next,
      selectionStart: selectionStart + indentUnit.length,
      selectionEnd: selectionStart + indentUnit.length,
    };
  }

  const lineStart = content.lastIndexOf('\n', selectionStart - 1) + 1;
  const lineEndIdx = content.indexOf('\n', selectionEnd);
  const lineEnd = lineEndIdx === -1 ? content.length : lineEndIdx;
  const block = content.slice(lineStart, lineEnd);
  const lines = block.split('\n');

  let firstLineDelta = 0;
  let totalDelta = 0;
  const transformed = lines
    .map((line, idx) => {
      if (outdent) {
        if (line.startsWith(indentUnit)) {
          if (idx === 0) firstLineDelta = -indentUnit.length;
          totalDelta -= indentUnit.length;
          return line.slice(indentUnit.length);
        }
        if (line.startsWith(' ') || line.startsWith('\t')) {
          if (idx === 0) firstLineDelta = -1;
          totalDelta -= 1;
          return line.slice(1);
        }
        return line;
      }
      if (idx === 0) firstLineDelta = indentUnit.length;
      totalDelta += indentUnit.length;
      return `${indentUnit}${line}`;
    })
    .join('\n');

  return {
    content: `${content.slice(0, lineStart)}${transformed}${content.slice(lineEnd)}`,
    selectionStart: Math.max(lineStart, selectionStart + firstLineDelta),
    selectionEnd: Math.max(lineStart, selectionEnd + totalDelta),
  };
}

export function insertImageMarkdown(
  content: string,
  selectionStart: number,
  selectionEnd: number,
  altText: string,
  relativePath: string,
): FormatResult {
  const before = content.slice(0, selectionStart);
  const after = content.slice(selectionEnd);
  const cleanAlt = altText.replace(/[\[\]]/g, '').trim() || 'görsel';
  const lead = before.length > 0 && !before.endsWith('\n') ? '\n\n' : '';
  const trail = after.length > 0 && !after.startsWith('\n') ? '\n\n' : '\n';
  const snippet = `${lead}![${cleanAlt}](${relativePath})${trail}`;
  const pos = selectionStart + snippet.length;
  return {
    content: `${before}${snippet}${after}`,
    selectionStart: pos,
    selectionEnd: pos,
  };
}

export function findMatchesInText(
  content: string,
  query: string,
  caseSensitive = false,
): InNoteMatch[] {
  if (!query) return [];
  const haystack = caseSensitive ? content : content.toLocaleLowerCase('tr');
  const needle = caseSensitive ? query : query.toLocaleLowerCase('tr');
  if (!needle) return [];

  const matches: InNoteMatch[] = [];
  let line = 1;
  let lastScanPos = 0;
  let idx = haystack.indexOf(needle, 0);

  while (idx !== -1) {
    for (let i = lastScanPos; i < idx; i += 1) {
      if (content.charCodeAt(i) === 10) line += 1;
    }
    lastScanPos = idx;
    matches.push({ start: idx, end: idx + needle.length, line });
    idx = haystack.indexOf(needle, idx + Math.max(1, needle.length));
  }
  return matches;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function extractNoteExcerpt(content: string): string {
  const lines = content.replace(/^\uFEFF/, '').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (
      trimmed.startsWith('#') ||
      trimmed.startsWith('```') ||
      trimmed.startsWith('~~~') ||
      trimmed.startsWith('---') ||
      /^>\s*\[![A-Z]+\]/i.test(trimmed)
    ) {
      continue;
    }
    const plain = trimmed
      .replace(/^[-*+]\s+\[[ xX]\]\s+/, '')
      .replace(/^[-*+]\s+/, '')
      .replace(/^>\s*/, '')
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/\*(.*?)\*/g, '$1')
      .replace(/==(.*?)==/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, t: string, alias?: string) => alias || t)
      .trim();
    if (plain.length > 0) {
      return plain.length > 96 ? `${plain.slice(0, 96).trimEnd()}…` : plain;
    }
  }
  return 'Boş not';
}

export interface RenderMarkdownOptions {
  resolveAssetUrl?: (href: string) => string;
  highlightQuery?: string;
  highlightCaseSensitive?: boolean;
  activeHighlightIndex?: number;
}

const SAFE_DOMPURIFY_URI_REGEX =
  /^(?:(?:https?|mailto|notis-asset):|data:image\/(?:png|jpe?g|gif|webp|avif);base64,|#|[^a-z]|[a-z+.-]+(?:[^a-z+.-:]|$))/i;

const DOMPURIFY_CONFIG = {
  ADD_TAGS: ['button', 'input', 'mark', 'figure', 'figcaption', 'section', 'sup'],
  FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
  ADD_ATTR: [
    'data-task-index',
    'data-wikilink',
    'data-search-hit',
    'data-copy-code',
    'data-lightbox-src',
    'data-lightbox-alt',
    'data-callout',
    'checked',
    'type',
    'target',
    'rel',
    'aria-label',
    'id',
    'referrerpolicy',
    'loading',
  ],
  ALLOWED_URI_REGEXP: SAFE_DOMPURIFY_URI_REGEX,
};

export function renderPlainTextToHtml(
  text: string,
  options: Pick<
    RenderMarkdownOptions,
    'highlightQuery' | 'highlightCaseSensitive' | 'activeHighlightIndex'
  > = {},
): string {
  const normalized = text.replace(/^\uFEFF/, '');
  if (!normalized.trim()) return '';

  let html = escapeHtmlText(normalized);

  if (options.highlightQuery && options.highlightQuery.trim()) {
    html = highlightSearchInHtml(
      html,
      options.highlightQuery,
      Boolean(options.highlightCaseSensitive),
      options.activeHighlightIndex ?? -1,
    );
  }

  if (typeof window === 'undefined') {
    return html;
  }

  return DOMPurify.sanitize(html, DOMPURIFY_CONFIG);
}

export function renderMarkdownToHtml(
  markdown: string,
  options: RenderMarkdownOptions = {},
): string {
  const nextSlug = createSlugTracker();
  let taskIndex = 0;

  // Extract footnote definitions and transform [[WikiLink]], ==highlight==, and [^n] refs
  const { body: preprocessed, footnotes } = preprocessCustomSyntax(markdown);

  const instance = new Marked({
    gfm: true,
    breaks: true,
  });

  instance.use({
    renderer: {
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens);
        const plain = html.replace(/<[^>]+>/g, '');
        const id = nextSlug(plain);
        return `<h${depth} id="${escapeHtmlAttr(id)}">${html}</h${depth}>\n`;
      },
      checkbox({ checked }) {
        const idx = taskIndex;
        taskIndex += 1;
        return `<input type="checkbox" class="notis-task-checkbox" data-task-index="${idx}" ${
          checked ? 'checked' : ''
        } aria-label="Görev ${idx + 1}" /> `;
      },
      blockquote({ tokens }) {
        const innerHtml = this.parser.parse(tokens);
        const calloutMatch = innerHtml.match(
          /^<p>\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:<br\s*\/?>|\s*)([\s\S]*)/i,
        );
        if (calloutMatch) {
          const key = calloutMatch[1].toUpperCase();
          const info = CALLOUT_LABELS[key] ?? CALLOUT_LABELS.NOTE;
          const rest = calloutMatch[2].trim();
          const bodyHtml = rest.startsWith('</p>') ? rest.slice(4) : `<p>${rest}`;
          return `<div class="notis-callout notis-callout-${info.type}" data-callout="${info.type}"><div class="notis-callout-title">${info.label}</div><div class="notis-callout-body">${bodyHtml}</div></div>\n`;
        }
        return `<blockquote>${innerHtml}</blockquote>\n`;
      },
      code({ text, lang }) {
        const cleanLang = (lang ?? '').trim().split(/\s+/)[0] ?? '';
        const escapedCode = escapeHtmlText(text);
        const langLabel = cleanLang ? escapeHtmlText(cleanLang) : 'kod';
        const codeClass = cleanLang ? ` class="language-${escapeHtmlAttr(cleanLang)}"` : '';
        return `<div class="notis-code-block"><div class="notis-code-header"><span class="notis-code-lang">${langLabel}</span><button type="button" class="notis-code-copy" data-copy-code="1" aria-label="Kodu kopyala">Kopyala</button></div><pre><code${codeClass}>${escapedCode}</code></pre></div>\n`;
      },
      link({ href, title, tokens }) {
        const text = this.parser.parseInline(tokens);
        const safeHref = href && /^(https?:|mailto:|#)/i.test(href) ? href : '#';
        const titleAttr = title ? ` title="${escapeHtmlAttr(title)}"` : '';
        const externalAttrs = /^https?:/i.test(safeHref)
          ? ' target="_blank" rel="noopener noreferrer"'
          : '';
        return `<a href="${escapeHtmlAttr(safeHref)}"${titleAttr}${externalAttrs}>${text}</a>`;
      },
      image({ href, title, text }) {
        const rawHref = (href ?? '').trim();
        const isLocalAsset = /^(?:\.\.?\/)*assets\//.test(rawHref);
        const isAllowedUrl =
          isLocalAsset ||
          /^https?:\/\//i.test(rawHref) ||
          /^data:image\/(?:png|jpe?g|gif|webp|avif);base64,/i.test(rawHref);
        if (!isAllowedUrl) return '';

        const resolvedSrc =
          isLocalAsset && options.resolveAssetUrl ? options.resolveAssetUrl(rawHref) : rawHref;
        const alt = escapeHtmlAttr(text || 'Not görseli');
        const titleAttr = title ? ` title="${escapeHtmlAttr(title)}"` : '';
        const caption = text ? `<figcaption>${escapeHtmlAttr(text)}</figcaption>` : '';

        return `<figure class="notis-figure"><img src="${escapeHtmlAttr(
          resolvedSrc,
        )}" data-lightbox-src="${escapeHtmlAttr(resolvedSrc)}" data-lightbox-alt="${alt}" alt="${alt}"${titleAttr} referrerpolicy="no-referrer" loading="lazy" />${caption}</figure>`;
      },
    },
  });

  let rawHtml = instance.parse(preprocessed) as string;
  rawHtml = rawHtml.replace(/<table>([\s\S]*?)<\/table>/g, '<div class="notis-table-wrap"><table>$1</table></div>');

  if (footnotes.length > 0) {
    const itemsHtml = footnotes
      .map(
        ({ id, text }) =>
          `<li id="fn-${escapeHtmlAttr(id)}"><span>${escapeHtmlText(text)}</span> <a href="#fnref-${escapeHtmlAttr(id)}" class="notis-fn-back" aria-label="Dipnota dön">↩</a></li>`,
      )
      .join('');
    rawHtml += `\n<section class="notis-footnotes" aria-label="Dipnotlar"><ol>${itemsHtml}</ol></section>`;
  }

  if (options.highlightQuery && options.highlightQuery.trim()) {
    rawHtml = highlightSearchInHtml(
      rawHtml,
      options.highlightQuery,
      Boolean(options.highlightCaseSensitive),
      options.activeHighlightIndex ?? -1,
    );
  }

  if (typeof window === 'undefined') {
    return rawHtml;
  }

  return DOMPurify.sanitize(rawHtml, DOMPURIFY_CONFIG);
}

function highlightTextSegment(
  segment: string,
  query: string,
  caseSensitive: boolean,
  activeIndex: number,
  counterRef: { value: number },
): string {
  const needle = caseSensitive ? query : query.toLocaleLowerCase('tr');
  if (!needle) return segment;
  const haystack = caseSensitive ? segment : segment.toLocaleLowerCase('tr');

  // Guard against rare length-changing Unicode case folding
  if (!caseSensitive && haystack.length !== segment.length) {
    const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escapedQuery, 'gi');
    return segment.replace(regex, (matched) => {
      const idx = counterRef.value;
      counterRef.value += 1;
      const cls =
        idx === activeIndex ? 'notis-search-hit notis-search-hit-active' : 'notis-search-hit';
      return `<mark class="${cls}" data-search-hit="${idx}">${matched}</mark>`;
    });
  }

  let out = '';
  let cursor = 0;
  let matchIdx = haystack.indexOf(needle, cursor);
  while (matchIdx !== -1) {
    out += segment.slice(cursor, matchIdx);
    const matchedText = segment.slice(matchIdx, matchIdx + needle.length);
    const idx = counterRef.value;
    counterRef.value += 1;
    const cls =
      idx === activeIndex ? 'notis-search-hit notis-search-hit-active' : 'notis-search-hit';
    out += `<mark class="${cls}" data-search-hit="${idx}">${matchedText}</mark>`;
    cursor = matchIdx + needle.length;
    matchIdx = haystack.indexOf(needle, cursor);
  }
  out += segment.slice(cursor);
  return out;
}

function highlightSearchInHtml(
  html: string,
  query: string,
  caseSensitive: boolean,
  activeIndex: number,
): string {
  const counterRef = { value: 0 };

  // Replace only inside text segments between HTML tags
  return html.replace(/(<[^>]+>)|([^<]+)/g, (_full, tag: string | undefined, text: string | undefined) => {
    if (tag) return tag;
    if (!text) return '';
    return highlightTextSegment(text, query, caseSensitive, activeIndex, counterRef);
  });
}

function preprocessCustomSyntax(markdown: string): {
  body: string;
  footnotes: Array<{ id: string; text: string }>;
} {
  const lines = markdown.split(/\r?\n/);
  const footnotes: Array<{ id: string; text: string }> = [];
  const footnoteIds = new Set<string>();
  const keptLines: string[] = [];

  let inFence = false;
  let fenceChar = '';

  // Pass 1: extract standalone footnote definitions outside fenced code blocks
  for (const line of lines) {
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (!inFence) {
        inFence = true;
        fenceChar = marker;
      } else if (marker === fenceChar) {
        inFence = false;
        fenceChar = '';
      }
      keptLines.push(line);
      continue;
    }

    if (!inFence) {
      const defMatch = line.match(/^\[\^([a-zA-Z0-9_-]+)\]:\s+(.+)$/);
      if (defMatch) {
        const id = defMatch[1];
        if (!footnoteIds.has(id)) {
          footnoteIds.add(id);
          footnotes.push({ id, text: defMatch[2].trim() });
        }
        continue;
      }
    }

    keptLines.push(line);
  }

  // Pass 2: replace [[WikiLink]], ==highlight==, and [^ref] outside code fences & inline code
  inFence = false;
  fenceChar = '';
  const body = keptLines
    .map((line) => {
      const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
      if (fenceMatch) {
        const marker = fenceMatch[1][0];
        if (!inFence) {
          inFence = true;
          fenceChar = marker;
        } else if (marker === fenceChar) {
          inFence = false;
          fenceChar = '';
        }
        return line;
      }
      if (inFence) return line;

      const parts = line.split(/(`[^`]*`)/g);
      return parts
        .map((part, idx) => {
          if (idx % 2 === 1) return part;
          let out = part.replace(
            /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g,
            (_m, target: string, alias?: string) => {
              const cleanTarget = target.trim();
              const label = (alias ?? cleanTarget).trim();
              return `<button type="button" class="notis-wikilink" data-wikilink="${escapeHtmlAttr(
                cleanTarget,
              )}">${escapeHtmlAttr(label)}</button>`;
            },
          );
          out = out.replace(/==([^=\n]+)==/g, (_m, highlighted: string) => {
            return `<mark class="notis-highlight">${escapeHtmlAttr(highlighted)}</mark>`;
          });
          if (footnoteIds.size > 0) {
            out = out.replace(/\[\^([a-zA-Z0-9_-]+)\]/g, (full, id: string) => {
              if (!footnoteIds.has(id)) return full;
              const safeId = escapeHtmlAttr(id);
              return `<sup class="notis-fn-ref" id="fnref-${safeId}"><a href="#fn-${safeId}">[${safeId}]</a></sup>`;
            });
          }
          return out;
        })
        .join('');
    })
    .join('\n');

  return { body, footnotes };
}
