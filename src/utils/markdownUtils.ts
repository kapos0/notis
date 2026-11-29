import { Marked } from 'marked';

export interface HeadingItem {
  level: number;
  text: string;
  line: number;
  id: string;
}

export interface WordStats {
  words: number;
  chars: number;
  readingMinutes: number;
}

const stripCodeFences = (markdown: string): string => {
  const lines = markdown.split(/\r?\n/);
  const result: string[] = [];
  let inFence = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      inFence = !inFence;
      result.push('');
      continue;
    }
    result.push(inFence ? '' : line);
  }
  return result.join('\n');
};

export const slugifyHeading = (text: string): string => {
  return text
    .toLocaleLowerCase('tr-TR')
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-');
};

export const extractHeadings = (markdown: string): HeadingItem[] => {
  const cleaned = stripCodeFences(markdown);
  const lines = cleaned.split(/\r?\n/);
  const headings: HeadingItem[] = [];
  let headingCounter = 0;

  lines.forEach((line, index) => {
    const match = line.match(/^(#{1,4})\s+(.+?)\s*#*$/);
    if (match) {
      const text = match[2].trim();
      if (text) {
        headingCounter += 1;
        headings.push({
          level: match[1].length,
          text,
          line: index + 1,
          id: `${slugifyHeading(text)}-${headingCounter}`,
        });
      }
    }
  });

  return headings;
};

export const extractWikiLinks = (markdown: string): string[] => {
  const cleaned = stripCodeFences(markdown).replace(/`[^`]*`/g, '');
  const regex = /\[\[([^[\]|]+?)(?:\|[^[\]]+?)?\]\]/g;
  const seen = new Set<string>();
  const links: string[] = [];

  let match: RegExpExecArray | null;
  while ((match = regex.exec(cleaned)) !== null) {
    const target = match[1].trim();
    const normalized = target.toLocaleLowerCase('tr-TR');
    if (target && !seen.has(normalized)) {
      seen.add(normalized);
      links.push(target);
    }
  }
  return links;
};

export const extractTags = (markdown: string): string[] => {
  const cleaned = stripCodeFences(markdown)
    .replace(/`[^`]*`/g, '')
    .replace(/^#{1,6}\s+.*$/gm, '');
  const regex = /(?:^|\s)#([\p{L}\p{N}_/-]+)/gu;
  const seen = new Set<string>();
  const tags: string[] = [];

  let match: RegExpExecArray | null;
  while ((match = regex.exec(cleaned)) !== null) {
    const tag = match[1].trim();
    const normalized = tag.toLocaleLowerCase('tr-TR');
    if (tag && !seen.has(normalized)) {
      seen.add(normalized);
      tags.push(tag);
    }
  }
  return tags;
};

export interface DocumentStats extends WordStats {
  lines: number;
}

export const countWordsAndChars = (markdown: string): WordStats => {
  const trimmed = markdown.trim();
  if (!trimmed) {
    return { words: 0, chars: 0, readingMinutes: 0 };
  }
  const words = trimmed.split(/\s+/).filter(Boolean).length;
  const chars = markdown.length;
  const readingMinutes = Math.max(1, Math.ceil(words / 200));
  return { words, chars, readingMinutes };
};

export const getDocumentStats = (markdown: string): DocumentStats => {
  const base = countWordsAndChars(markdown);
  const lines = markdown.length === 0 ? 0 : markdown.split(/\r?\n/).length;
  return { ...base, lines };
};

export const toggleCheckboxAtIndex = (markdown: string, targetIndex: number): string => {
  const lines = markdown.split(/\r?\n/);
  let currentIndex = 0;
  let inFence = false;

  const updated = lines.map((line) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      inFence = !inFence;
      return line;
    }
    if (inFence) return line;

    const match = line.match(/^(\s*[-*+]\s+\[)([ xX])(\]\s+.*)$/);
    if (match) {
      if (currentIndex === targetIndex) {
        currentIndex++;
        const nextMark = match[2] === ' ' ? 'x' : ' ';
        return `${match[1]}${nextMark}${match[3]}`;
      }
      currentIndex++;
    }
    return line;
  });

  return updated.join('\n');
};

export const escapeHtml = (input: string): string => {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

export const sanitizeSafeUrl = (url: string): string => {
  const cleaned = url.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!cleaned) return '#';
  const lower = cleaned.toLowerCase();
  if (
    lower.startsWith('http://') ||
    lower.startsWith('https://') ||
    lower.startsWith('mailto:') ||
    lower.startsWith('#') ||
    (lower.startsWith('/') && !lower.startsWith('//'))
  ) {
    return cleaned;
  }
  return '#';
};

export const renderMarkdownToSafeHtml = (markdown: string): string => {
  const safeSource = markdown
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object[\s\S]*?>[\s\S]*?<\/object>/gi, '')
    .replace(/<embed[\s\S]*?>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/\son\w+\s*=\s*(['"]).*?\1/gi, '');

  const parser = new Marked({
    gfm: true,
    breaks: true,
  });

  let taskIndex = 0;
  let headingCounter = 0;

  parser.use({
    extensions: [
      {
        name: 'wikilink',
        level: 'inline',
        start(src) {
          return src.indexOf('[[');
        },
        tokenizer(src) {
          const match = src.match(/^\[\[([^[\]|]+?)(?:\|([^[\]]+?))?\]\]/);
          if (match) {
            return {
              type: 'wikilink',
              raw: match[0],
              target: match[1].trim(),
              alias: (match[2] || match[1]).trim(),
            };
          }
          return undefined;
        },
        renderer(token) {
          const target = String((token as { target?: string }).target || '');
          const alias = String((token as { alias?: string }).alias || target);
          return `<button type="button" class="notis-wikilink" data-wikilink="${escapeHtml(target)}">${escapeHtml(alias)}</button>`;
        },
      },
    ],
    renderer: {
      html({ text }) {
        return escapeHtml(text);
      },
      checkbox() {
        return '';
      },
      link({ href, title, tokens }) {
        const safeHref = sanitizeSafeUrl(href || '');
        const label = this.parser.parseInline(tokens);
        const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
        return `<a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer"${titleAttr}>${label}</a>`;
      },
      image({ href, title, text }) {
        const safeHref = sanitizeSafeUrl(href || '');
        if (safeHref === '#') {
          return `<span class="text-xs text-zinc-500">[Görsel: ${escapeHtml(text || '')}]</span>`;
        }
        const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
        return `<img src="${escapeHtml(safeHref)}" alt="${escapeHtml(text || '')}" referrerPolicy="no-referrer" class="rounded-lg max-w-full my-3 border border-zinc-200 dark:border-zinc-800"${titleAttr} />`;
      },
      heading({ tokens, depth }) {
        headingCounter += 1;
        const inner = this.parser.parseInline(tokens);
        const plain = inner.replace(/<[^>]+>/g, '');
        const id = `${slugifyHeading(plain)}-${headingCounter}`;
        return `<h${depth} id="${escapeHtml(id)}">${inner}</h${depth}>\n`;
      },
      listitem(item) {
        const body = this.parser.parse(item.tokens);
        if (item.task) {
          const idx = taskIndex++;
          const checked = item.checked ? ' checked' : '';
          const cleanBody = body.replace(/^<p>|<\/p>\n?$/g, '').trimStart();
          return `<li class="task-list-item"><input type="checkbox" data-task-index="${idx}"${checked} /><span>${cleanBody}</span></li>\n`;
        }
        return `<li>${body}</li>\n`;
      },
    },
  });

  let html = parser.parse(safeSource) as string;

  // Highlight #tags only inside plain HTML text segments outside pre/code/headings
  html = html.replace(
    /(<(?:p|li|td|th|blockquote)[^>]*>)([\s\S]*?)(<\/(?:p|li|td|th|blockquote)>)/gi,
    (_full, openTag: string, inner: string, closeTag: string) => {
      const highlighted = inner.replace(
        /(<[^>]+>)|(^|\s)#([\p{L}\p{N}_/-]+)/gmu,
        (seg, tag: string | undefined, lead: string, tagName: string) => {
          if (tag) return tag;
          return `${lead}<span class="notis-tag">#${escapeHtml(tagName)}</span>`;
        }
      );
      return `${openTag}${highlighted}${closeTag}`;
    }
  );

  return html;
};

export const getNoteSnippetForLink = (content: string, targetName: string): string => {
  const lines = content.split(/\r?\n/);
  const lower = targetName.toLocaleLowerCase('tr-TR');
  for (const line of lines) {
    if (line.toLocaleLowerCase('tr-TR').includes(`[[${lower}`)) {
      return line.trim().slice(0, 140);
    }
  }
  return '';
};
