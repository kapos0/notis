import test from 'node:test';
import assert from 'node:assert/strict';
import type { VaultItem } from '../types/vault';
import {
  BUILTIN_NOTE_TEMPLATES,
  TEMPLATES_FOLDER,
  applyNoteTemplate,
  buildCustomTemplateTarget,
  buildTemplateList,
} from './templateUtils';

test('applyNoteTemplate substitutes title, date, and time placeholders', () => {
  const fixedNow = new Date(2026, 10, 27, 9, 5);
  const output = applyNoteTemplate(
    '# {{title}}\nTarih: {{date}} / {{tarih}}\nSaat: {{time}} / {{saat}}',
    { title: 'Sprint Planı', now: fixedNow }
  );

  assert.equal(
    output,
    '# Sprint Planı\nTarih: 2026-11-27 / 2026-11-27\nSaat: 09:05 / 09:05'
  );
});

test('buildTemplateList merges built-in templates with custom Şablonlar/*.md files', () => {
  const files: VaultItem[] = [
    {
      path: 'Hoş Geldiniz.md',
      name: 'Hoş Geldiniz',
      folder: '',
      type: 'markdown',
      updatedAt: '2026-11-27T00:00:00Z',
      size: 100,
    },
    {
      path: `${TEMPLATES_FOLDER}/Haftalık İnceleme.md`,
      name: 'Haftalık İnceleme',
      folder: TEMPLATES_FOLDER,
      type: 'markdown',
      updatedAt: '2026-11-27T00:00:00Z',
      size: 120,
    },
  ];

  const list = buildTemplateList(files, {
    [`${TEMPLATES_FOLDER}/Haftalık İnceleme.md`]: '# {{title}}\n\n## Başarılar\n- ',
  });

  assert.equal(list.length, BUILTIN_NOTE_TEMPLATES.length + 1);
  const custom = list[list.length - 1];
  assert.equal(custom.isBuiltIn, false);
  assert.equal(custom.name, 'Haftalık İnceleme');
  assert.equal(custom.path, `${TEMPLATES_FOLDER}/Haftalık İnceleme.md`);
});

test('buildCustomTemplateTarget sanitizes template name and guarantees trailing newline', () => {
  const target = buildCustomTemplateTarget('Müşteri: Görüşme?.md', '# {{title}}\n- Not');
  assert.equal(target.folder, TEMPLATES_FOLDER);
  assert.equal(target.name, 'Müşteri- Görüşme-');
  assert.equal(target.relPath, `${TEMPLATES_FOLDER}/Müşteri- Görüşme-.md`);
  assert.equal(target.content, '# {{title}}\n- Not\n');
});
