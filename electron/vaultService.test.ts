import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  LocalVaultService,
  ensureMarkdownExtension,
  resolveSafePath,
} from './vaultService';

test('ensureMarkdownExtension sanitizes invalid characters and appends .md', () => {
  assert.equal(ensureMarkdownExtension('Günlük Not'), 'Günlük Not.md');
  assert.equal(ensureMarkdownExtension('plan.md'), 'plan.md');
  assert.equal(ensureMarkdownExtension('  /test:*?  '), 'test.md');
});

test('resolveSafePath blocks path traversal outside vault root', () => {
  const root = '/tmp/notis-vault-test';
  assert.equal(resolveSafePath(root, 'Projeler/not.md'), path.resolve(root, 'Projeler/not.md'));
  assert.throws(() => resolveSafePath(root, '../etc/passwd'));
  assert.throws(() => resolveSafePath(root, 'Projeler/../../secret.md'));
});

test('LocalVaultService performs real .md CRUD, folders, rename, pin, and search on disk', async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'notis-test-'));
  try {
    const service = new LocalVaultService(tempDir);
    await service.ensureInitialized();

    const initial = await service.listTree();
    assert.ok(initial.tree.length >= 2, 'Should seed starter notes in an empty vault');

    // Create folder and note inside it
    const folder = await service.createFolder('', 'Toplantılar');
    assert.equal(folder.path, 'Toplantılar');

    const created = await service.createNote('Toplantılar', 'Haftalık Senkron', '# Haftalık\n\n- [ ] Gündem #ekip');
    assert.equal(created.path, 'Toplantılar/Haftalık Senkron.md');

    // Verify real file exists on disk
    const rawOnDisk = await fs.readFile(path.join(tempDir, 'Toplantılar', 'Haftalık Senkron.md'), 'utf-8');
    assert.ok(rawOnDisk.includes('#ekip'));

    // Update note content
    await service.writeNote(created.path, '# Haftalık Güncel\n\n- [x] Gündem tamamlandı #ekip');
    const reread = await service.readNote(created.path);
    assert.ok(reread.content.includes('Gündem tamamlandı'));

    // Pin and search
    const pinResult = await service.togglePin(created.path);
    assert.equal(pinResult.pinned, true);

    const hits = await service.searchVault('tamamlandı');
    assert.equal(hits.length, 1);
    assert.equal(hits[0].path, created.path);

    // Rename note and ensure pinned path follows
    const renamed = await service.renameEntry(created.path, 'Aylık Senkron');
    assert.equal(renamed.path, 'Toplantılar/Aylık Senkron.md');
    const meta = await service.readMeta();
    assert.ok(meta.pinnedPaths.includes('Toplantılar/Aylık Senkron.md'));

    // Delete note
    await service.deleteEntry(renamed.path);
    await assert.rejects(() => service.readNote(renamed.path));

    // Save multiple images and confirm they all land inside single centralized assets/ folder
    const tinyPngBase64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const img1 = await service.saveImageAsset('ekran.png', tinyPngBase64);
    const img2 = await service.saveImageAsset('ekran.png', tinyPngBase64);
    assert.equal(img1.relativePath, 'assets/ekran.png');
    assert.equal(img2.relativePath, 'assets/ekran-2.png');

    const listedAssets = await service.listAssets();
    assert.equal(listedAssets.length, 2);
    const treeAfterAsset = await service.listTree();
    assert.equal(
      treeAfterAsset.tree.some((n) => n.name === 'assets'),
      false,
      'Centralized assets folder should stay separate from markdown note folders',
    );
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});
