import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countWordsAndChars,
  extractHeadings,
  extractTags,
  extractWikiLinks,
  getDocumentStats,
  renderMarkdownToSafeHtml,
  sanitizeSafeUrl,
  toggleCheckboxAtIndex,
} from './markdownUtils';

test('extractHeadings ignores headings inside code fences', () => {
  const md = [
    '# Ana Başlık',
    '```markdown',
    '# Kod İçi Başlık',
    '```',
    '## Alt Başlık',
    '### Detay',
  ].join('\n');

  const headings = extractHeadings(md);
  assert.equal(headings.length, 3);
  assert.deepEqual(
    headings.map((h) => ({ level: h.level, text: h.text })),
    [
      { level: 1, text: 'Ana Başlık' },
      { level: 2, text: 'Alt Başlık' },
      { level: 3, text: 'Detay' },
    ]
  );
});

test('extractWikiLinks deduplicates and parses aliases', () => {
  const md = [
    'Bakınız [[Hoş Geldiniz]] ve [[Proje Planı|Plan]].',
    'Tekrar [[hoş geldiniz]] ile `[[kod_ici]]` göz ardı edilmeli.',
  ].join('\n');

  const links = extractWikiLinks(md);
  assert.deepEqual(links, ['Hoş Geldiniz', 'Proje Planı']);
});

test('extractTags ignores headings and inline code', () => {
  const md = [
    '# Başlık',
    'Bugün #üretkenlik ve #not-alma üzerine çalıştım `#ignored`.',
    'Tekrar #ÜRETKENLİK.',
  ].join('\n');

  const tags = extractTags(md);
  assert.deepEqual(tags, ['üretkenlik', 'not-alma']);
});

test('toggleCheckboxAtIndex toggles exact task item without touching code blocks', () => {
  const md = [
    '- [ ] İlk görev',
    '```md',
    '- [ ] Kod örneği',
    '```',
    '- [x] İkinci görev',
  ].join('\n');

  const afterFirst = toggleCheckboxAtIndex(md, 0);
  assert.match(afterFirst, /^- \[x\] İlk görev/m);
  assert.match(afterFirst, /^- \[ \] Kod örneği/m);

  const afterSecond = toggleCheckboxAtIndex(afterFirst, 1);
  assert.match(afterSecond, /^- \[ \] İkinci görev/m);
});

test('countWordsAndChars computes accurate counts', () => {
  assert.deepEqual(countWordsAndChars('   '), { words: 0, chars: 0, readingMinutes: 0 });
  const stats = countWordsAndChars('Bir iki üç dört');
  assert.equal(stats.words, 4);
  assert.equal(stats.readingMinutes, 1);
});

test('sanitizeSafeUrl blocks javascript, data, and protocol-relative URIs', () => {
  assert.equal(sanitizeSafeUrl('javascript:alert(1)'), '#');
  assert.equal(sanitizeSafeUrl('  java\u0000script:alert(1)'), '#');
  assert.equal(sanitizeSafeUrl('data:text/html,<script>'), '#');
  assert.equal(sanitizeSafeUrl('//evil.example/payload'), '#');
  assert.equal(sanitizeSafeUrl('/local/path'), '/local/path');
  assert.equal(sanitizeSafeUrl('https://example.com'), 'https://example.com');
});

test('renderMarkdownToSafeHtml renders wikilinks, single task checkboxes, tags, and strips script tags', () => {
  const html = renderMarkdownToSafeHtml('Merhaba [[Hedef Not]] <script>alert(1)</script>\n\n- [ ] Görev 1\n\n#rehber #başlangıç');
  assert.match(html, /data-wikilink="Hedef Not"/);
  assert.doesNotMatch(html, /<script>/);
  const checkboxMatches = html.match(/type="checkbox"/g) || [];
  assert.equal(checkboxMatches.length, 1);
  assert.match(html, /class="notis-tag">#rehber<\/span>/);
  assert.match(html, /class="notis-tag">#başlangıç<\/span>/);
});

test('extractHeadings IDs match rendered heading IDs for outline navigation', () => {
  const md = '# Ana Başlık\n\nParagraf satırı\n\n## İkinci Bölüm\n\n### Detay';
  const headings = extractHeadings(md);
  const html = renderMarkdownToSafeHtml(md);

  for (const h of headings) {
    assert.match(html, new RegExp(`id="${h.id}"`));
  }
});

test('getDocumentStats calculates words, chars, lines, and reading time', () => {
  assert.deepEqual(getDocumentStats(''), {
    words: 0,
    chars: 0,
    lines: 0,
    readingMinutes: 0,
  });
  assert.deepEqual(getDocumentStats('Bir iki\nüç dört beş'), {
    words: 5,
    chars: 19,
    lines: 2,
    readingMinutes: 1,
  });
});
