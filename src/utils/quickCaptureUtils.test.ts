import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildQuickCaptureTarget,
  formatLocalDateKey,
  formatLocalTimeShort,
} from './quickCaptureUtils';

test('formatLocalDateKey and formatLocalTimeShort format local timestamps cleanly', () => {
  const d = new Date(2026, 10, 27, 9, 5, 12);
  assert.equal(formatLocalDateKey(d), '2026-11-27');
  assert.equal(formatLocalTimeShort(d), '09:05');
});

test('buildQuickCaptureTarget creates new daily note when none exists', () => {
  const d = new Date(2026, 10, 27, 14, 32, 0);
  const res = buildQuickCaptureTarget({
    mode: 'daily',
    text: 'Toplantı notlarını gözden geçir',
    now: d,
  });

  assert.equal(res.relPath, 'Günlükler/2026-11-27.md');
  assert.equal(res.folder, 'Günlükler');
  assert.match(res.content, /^# 2026-11-27 — Günlük Not/m);
  assert.match(res.content, /- \*\*14:32\*\* — Toplantı notlarını gözden geçir/);
});

test('buildQuickCaptureTarget appends to existing daily note with task syntax', () => {
  const d = new Date(2026, 10, 27, 16, 45, 0);
  const res = buildQuickCaptureTarget({
    mode: 'daily',
    text: 'Sunumu paylaş',
    isTask: true,
    now: d,
    existingContent: '# 2026-11-27 — Günlük Not\n\n- **09:00** — Sabah planı\n',
  });

  assert.match(res.content, /- \*\*09:00\*\* — Sabah planı/);
  assert.match(res.content, /- \[ \] \*\*16:45\*\* — Sunumu paylaş/);
});

test('buildQuickCaptureTarget creates timestamped inbox note when title is omitted', () => {
  const d = new Date(2026, 10, 27, 8, 7, 9);
  const res = buildQuickCaptureTarget({
    mode: 'inbox',
    text: 'Yeni kitap fikri: #okuma',
    now: d,
  });

  assert.equal(res.relPath, 'Gelen Kutusu/Hızlı Not 2026-11-27 08-07-09.md');
  assert.equal(res.folder, 'Gelen Kutusu');
  assert.match(res.content, /^# Hızlı Not 2026-11-27 08-07-09/m);
  assert.match(res.content, /Yeni kitap fikri: #okuma/);
});

test('buildQuickCaptureTarget uses sanitized custom title in inbox mode', () => {
  const d = new Date(2026, 10, 27, 11, 20, 0);
  const res = buildQuickCaptureTarget({
    mode: 'inbox',
    title: 'API: Tasarım/Notu',
    text: 'Endpoint listesi çıkar',
    now: d,
  });

  assert.equal(res.relPath, 'Gelen Kutusu/API- Tasarım-Notu.md');
  assert.match(res.content, /^# API- Tasarım-Notu/m);
});
