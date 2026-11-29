import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStandaloneHtmlDocument } from './exportUtils';

test('buildStandaloneHtmlDocument builds complete escaped HTML5 document with rendered markdown', () => {
  const fixedDate = new Date(2026, 10, 27);
  const html = buildStandaloneHtmlDocument(
    'Proje <Notu>',
    '# Merhaba Dünya\n\n- [x] Görev tamamlandı\n\n[[Diğer Not]] #test <script>alert(1)</script>',
    fixedDate
  );

  assert.match(html, /^<!doctype html>/i);
  assert.match(html, /<title>Proje &lt;Notu&gt;<\/title>/);
  assert.match(html, /<h1[^>]*>Merhaba Dünya<\/h1>/);
  assert.match(html, /type="checkbox" data-task-index="0" checked/);
  assert.match(html, /data-wikilink="Diğer Not"/);
  assert.match(html, /class="notis-tag">#test<\/span>/);
  assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
});
