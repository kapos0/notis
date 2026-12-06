import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMarkdownFormat,
  computeDocumentStats,
  extractHeadings,
  extractWikiLinks,
  findMatchesInText,
  handleEditorIndent,
  handleSmartMarkdownEnter,
  insertImageMarkdown,
  renderMarkdownToHtml,
  renderPlainTextToHtml,
  slugifyHeading,
  toggleTaskAtIndex,
} from './markdown';
import { resolveVaultAssetUrl } from '../services/vaultClient';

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

test('applyMarkdownFormat toggles bold off, replaces heading levels, and numbers ordered lists', () => {
  const unwrapped = applyMarkdownFormat('Merhaba **dünya**', 10, 15, 'bold');
  assert.equal(unwrapped.content, 'Merhaba dünya');

  const h1FromH2 = applyMarkdownFormat('## Alt Başlık', 3, 13, 'h1');
  assert.equal(h1FromH2.content, '# Alt Başlık');

  const ol = applyMarkdownFormat('Bir\nİki\nÜç', 0, 10, 'ol');
  assert.equal(ol.content, '1. Bir\n2. İki\n3. Üç');

  const fn = applyMarkdownFormat('Metin[^2]\n\n[^2]: Eski', 5, 5, 'footnote');
  assert.ok(fn.content.includes('[^3]'));
  assert.ok(fn.content.includes('[^3]: Dipnot açıklaması'));
});

test('handleSmartMarkdownEnter and handleEditorIndent continue lists and indent/outdent cleanly', () => {
  const ulNext = handleSmartMarkdownEnter('- İlk madde', 11, 11);
  assert.equal(ulNext?.content, '- İlk madde\n- ');

  const olNext = handleSmartMarkdownEnter('2. İkinci', 9, 9);
  assert.equal(olNext?.content, '2. İkinci\n3. ');

  const taskNext = handleSmartMarkdownEnter('- [x] Tamamlandı', 16, 16);
  assert.equal(taskNext?.content, '- [x] Tamamlandı\n- [ ] ');

  const clearEmpty = handleSmartMarkdownEnter('- ', 2, 2);
  assert.equal(clearEmpty?.content, '');

  const indented = handleEditorIndent('satir 1\nsatir 2', 0, 15, false);
  assert.equal(indented.content, '  satir 1\n  satir 2');

  const outdented = handleEditorIndent(indented.content, 0, indented.content.length, true);
  assert.equal(outdented.content, 'satir 1\nsatir 2');
});

test('renderMarkdownToHtml renders GFM callouts, footnotes, code headers, and relative assets', () => {
  const md = [
    '> [!TIP]',
    '> Kısa ipucu metni[^1]',
    '',
    '```ts',
    'const x = 1;',
    '```',
    '',
    '![Diyagram](../assets/ekran%20goruntusu.png)',
    '',
    '[^1]: Dipnot içeriği',
  ].join('\n');

  const html = renderMarkdownToHtml(md, { resolveAssetUrl: resolveVaultAssetUrl });
  assert.ok(html.includes('notis-callout-tip'));
  assert.ok(html.includes('İpucu'));
  assert.ok(html.includes('notis-code-copy'));
  assert.ok(html.includes('notis-footnotes'));
  assert.ok(html.includes('Dipnot içeriği'));
  assert.ok(html.includes('notis-asset://assets/ekran%20goruntusu.png'));
});
