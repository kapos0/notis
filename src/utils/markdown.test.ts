import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMarkdownFormat,
  computeDocumentStats,
  extractHeadings,
  extractWikiLinks,
  findMatchesInText,
  insertImageMarkdown,
  renderMarkdownToHtml,
  renderPlainTextToHtml,
  slugifyHeading,
  toggleTaskAtIndex,
} from './markdown';

test('slugifyHeading normalizes Turkish characters cleanly', () => {
  assert.equal(slugifyHeading('Çalışma Planı & Şablon'), 'calisma-plani-sablon');
  assert.equal(slugifyHeading('İçindekiler Öğesi'), 'icindekiler-ogesi');
});

test('extractHeadings ignores fenced code blocks and deduplicates IDs', () => {
  const md = [
    '# Giriş',
    '```md',
    '# Kod İçi Başlık',
    '```',
    '## Giriş',
    '### Detaylar',
  ].join('\n');

  const headings = extractHeadings(md);
  assert.equal(headings.length, 3);
  assert.deepEqual(
    headings.map((h) => ({ id: h.id, level: h.level, line: h.line })),
    [
      { id: 'giris', level: 1, line: 1 },
      { id: 'giris-2', level: 2, line: 5 },
      { id: 'detaylar', level: 3, line: 6 },
    ],
  );
});

test('extractWikiLinks returns unique linked note titles', () => {
  const md = 'Bakınız [[Hoş Geldiniz]] ve [[Kısayollar|Rehber]] ve `[[Kodİçi]]`.';
  assert.deepEqual(extractWikiLinks(md), ['Hoş Geldiniz', 'Kısayollar']);
});

test('computeDocumentStats counts words, reading time, and tasks accurately', () => {
  const md = [
    '# Başlık',
    '',
    'Bu bir örnek paragraf metnidir.',
    '',
    '- [x] İlk görev',
    '- [ ] İkinci görev',
    '- [X] Üçüncü görev',
  ].join('\n');

  const stats = computeDocumentStats(md);
  assert.equal(stats.tasksTotal, 3);
  assert.equal(stats.tasksCompleted, 2);
  assert.equal(stats.paragraphs, 3);
  assert.ok(stats.words >= 10);
  assert.equal(stats.readingMinutes, 1);
});

test('toggleTaskAtIndex toggles only the targeted checkbox outside code blocks', () => {
  const md = [
    '- [ ] İlk',
    '```md',
    '- [ ] Kod içi',
    '```',
    '- [x] İkinci',
  ].join('\n');

  const toggledFirst = toggleTaskAtIndex(md, 0);
  assert.ok(toggledFirst.includes('- [x] İlk'));
  assert.ok(toggledFirst.includes('- [ ] Kod içi'));

  const toggledSecond = toggleTaskAtIndex(toggledFirst, 1);
  assert.ok(toggledSecond.includes('- [ ] İkinci'));
});

test('applyMarkdownFormat wraps selected text and prefixes headings', () => {
  const bold = applyMarkdownFormat('Merhaba dünya', 8, 13, 'bold');
  assert.equal(bold.content, 'Merhaba **dünya**');

  const heading = applyMarkdownFormat('Satır bir\nSatır iki', 0, 5, 'h2');
  assert.equal(heading.content, '## Satır bir\nSatır iki');

  const strike = applyMarkdownFormat('eski metin', 0, 4, 'strike');
  assert.equal(strike.content, '~~eski~~ metin');

  const highlight = applyMarkdownFormat('önemli not', 0, 6, 'highlight');
  assert.equal(highlight.content, '==önemli== not');

  const wiki = applyMarkdownFormat('Giriş', 0, 5, 'wikilink');
  assert.equal(wiki.content, '[[Giriş]]');
});

test('insertImageMarkdown formats centralized assets image syntax cleanly', () => {
  const res = insertImageMarkdown('İlk satır', 9, 9, 'Diyagram', 'assets/diyagram.png');
  assert.ok(res.content.includes('![Diyagram](assets/diyagram.png)'));
});

test('findMatchesInText locates all case-insensitive and case-sensitive matches with line numbers', () => {
  const doc = 'Birinci satır notis\nİkinci satır NOTİS\nÜçüncü notis satırı';
  const insensitive = findMatchesInText(doc, 'notis', false);
  assert.equal(insensitive.length, 3);
  assert.deepEqual(
    insensitive.map((m) => m.line),
    [1, 2, 3],
  );

  const sensitive = findMatchesInText(doc, 'NOTİS', true);
  assert.equal(sensitive.length, 1);
  assert.equal(sensitive[0].line, 2);
});

test('renderPlainTextToHtml escapes HTML and highlights Turkish matches safely', () => {
  const raw = 'Satır 1: <script>alert(1)</script>\nİSTANBUL notu ve istanbul listesi';
  const html = renderPlainTextToHtml(raw, {
    highlightQuery: 'istanbul',
    highlightCaseSensitive: false,
    activeHighlightIndex: 1,
  });

  assert.equal(html.includes('<script>'), false);
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('data-search-hit="0">İSTANBUL</mark>'));
  assert.ok(html.includes('notis-search-hit-active" data-search-hit="1">istanbul</mark>'));
});

test('renderMarkdownToHtml blocks unsafe javascript and non-image data URIs', () => {
  const html = renderMarkdownToHtml(
    '[tıkla](javascript:alert(1)) ![x](data:text/html;base64,PHNjcmlwdD4=)',
  );
  assert.equal(html.includes('javascript:'), false);
  assert.equal(html.includes('data:text/html'), false);
});
