import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  LocalVaultService,
  ensureMarkdownExtension,
  ensureNoteExtension,
  isSupportedNoteFile,
  resolveSafePath,
  sanitizeEntryName,
  stripNoteExtension,
} from './vaultService';

test('ensureMarkdownExtension & ensureNoteExtension sanitize names and preserve .md/.txt', () => {
  assert.equal(ensureMarkdownExtension('Günlük Not'), 'Günlük Not.md');
  assert.equal(ensureMarkdownExtension('plan.md'), 'plan.md');
  assert.equal(ensureMarkdownExtension('  /test:*?  '), 'test.md');
  assert.equal(ensureNoteExtension('liste.txt'), 'liste.txt');
  assert.equal(ensureNoteExtension('notlar', '.txt'), 'notlar.txt');
  assert.equal(stripNoteExtension('notlar.txt'), 'notlar');
  assert.equal(stripNoteExtension('plan.md'), 'plan');
  assert.equal(isSupportedNoteFile('belge.txt'), true);
  assert.equal(isSupportedNoteFile('belge.MD'), true);
  assert.equal(isSupportedNoteFile('gizli.json'), false);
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

test('LocalVaultService reads, edits, creates, renames, and searches .txt files (including UTF-8 BOM)', async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'notis-txt-test-'));
  try {
    // Pre-populate vault with an existing .txt file containing UTF-8 BOM (like Windows Notepad)
    await fs.writeFile(
      path.join(tempDir, 'gunluk.txt'),
      '\uFEFFSabah yapılacaklar\n  - Raporu gönder\n  - Sunumu kontrol et\n',
      'utf-8',
    );
    // Also put an unsupported file to verify it is ignored and rejected
    await fs.writeFile(path.join(tempDir, 'config.json'), '{"secret":true}', 'utf-8');

    const service = new LocalVaultService(tempDir);
    const { tree } = await service.listTree();

    const txtNode = tree.find((n) => n.path === 'gunluk.txt');
    assert.ok(txtNode, 'Existing .txt file must appear in vault tree');
    assert.equal(txtNode.title, 'gunluk');
    assert.equal(txtNode.excerpt, 'Sabah yapılacaklar');
    assert.equal(
      tree.some((n) => n.name === 'config.json'),
      false,
      'Non-note .json files must not appear in tree',
    );

    // Read .txt file and confirm UTF-8 BOM is stripped
    const doc = await service.readNote('gunluk.txt');
    assert.equal(doc.title, 'gunluk');
    assert.equal(doc.name, 'gunluk.txt');
    assert.equal(doc.content.startsWith('Sabah yapılacaklar'), true);

    // Edit & write back to .txt file
    await service.writeNote('gunluk.txt', 'Güncel düz metin içeriği\nÖzel anahtar: kargocu');
    const updated = await service.readNote('gunluk.txt');
    assert.ok(updated.content.includes('kargocu'));

    // Full-text search finds .txt files
    const hits = await service.searchVault('kargocu');
    assert.equal(hits.length, 1);
    assert.equal(hits[0].path, 'gunluk.txt');

    // Create a new .txt file and test collision deduplication preserves .txt
    const created1 = await service.createNote('', 'notlarim.txt');
    const created2 = await service.createNote('', 'notlarim.txt');
    assert.equal(created1.path, 'notlarim.txt');
    assert.equal(created1.content, '');
    assert.equal(created2.path, 'notlarim 2.txt');

    // Renaming a .txt file without typing extension preserves .txt
    const renamed = await service.renameEntry('gunluk.txt', 'Gunluk Arsiv');
    assert.equal(renamed.path, 'Gunluk Arsiv.txt');
    assert.equal(renamed.title, 'Gunluk Arsiv');

    // Blocking unsupported files and root rename
    await assert.rejects(() => service.readNote('config.json'));
    await assert.rejects(() => service.writeNote('config.json', '{}'));
    await assert.rejects(() => service.renameEntry('', 'yeni'));
    assert.throws(() => service.resolveAssetFilePath('not.txt'));
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});

test('sanitizeEntryName protects Windows reserved device names', () => {
  assert.equal(sanitizeEntryName('CON'), 'CON_');
  assert.equal(sanitizeEntryName('nul.md'), 'nul_.md');
  assert.equal(sanitizeEntryName('COM1'), 'COM1_');
  assert.equal(sanitizeEntryName('normal-not'), 'normal-not');
});

test('LocalVaultService supports moveEntry, duplicateNote, findBacklinks, and concurrent meta updates', async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'notis-advanced-test-'));
  try {
    const service = new LocalVaultService(tempDir);
    await service.ensureInitialized();

    await service.createFolder('', 'Arsiv');
    await service.createFolder('Arsiv', 'Alt');
    const noteA = await service.createNote('', 'Ana Belge', '# Ana Belge\n\nMerhaba');
    const noteB = await service.createNote('', 'Referans', '# Referans\n\nBakınız [[Ana Belge]] ve `[[KodIci]]`.');

    // Backlinks detect real wikilinks and ignore inline code
    const backlinks = await service.findBacklinks(noteA.path, noteA.title);
    assert.equal(backlinks.length, 1);
    assert.equal(backlinks[0].path, noteB.path);

    // Duplicate note preserves extension and content
    const dup = await service.duplicateNote(noteA.path);
    assert.equal(dup.path, 'Ana Belge Kopya.md');
    assert.equal(dup.content, noteA.content);

    // Pin and move into folder — pinned path must follow
    await service.togglePin(noteA.path);
    await service.saveLayout({ activeNotePath: noteA.path });
    const moved = await service.moveEntry(noteA.path, 'Arsiv');
    assert.equal(moved.path, 'Arsiv/Ana Belge.md');
    const metaAfterMove = await service.readMeta();
    assert.ok(metaAfterMove.pinnedPaths.includes('Arsiv/Ana Belge.md'));
    assert.equal(metaAfterMove.layout.activeNotePath, 'Arsiv/Ana Belge.md');

    // Prevent moving folder into itself or descendant
    await assert.rejects(() => service.moveEntry('Arsiv', 'Arsiv/Alt'));
    await assert.rejects(() => service.moveEntry('Arsiv', 'Arsiv'));

    // Concurrent meta writes must not lose either update
    await Promise.all([
      service.saveLayout({ theme: 'dark' }),
      service.togglePin(noteB.path),
      service.saveLayout({ editorFontSize: 17 }),
    ]);
    const metaConcurrent = await service.readMeta();
    assert.equal(metaConcurrent.layout.theme, 'dark');
    assert.equal(metaConcurrent.layout.editorFontSize, 17);
    assert.ok(metaConcurrent.pinnedPaths.includes(noteB.path));

    // Delete clears activeNotePath cleanly
    await service.deleteEntry(moved.path);
    const metaAfterDelete = await service.readMeta();
    assert.equal(metaAfterDelete.layout.activeNotePath, null);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});

test('LocalVaultService lists, reads, writes, and renames image and PDF files in vault folders', async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'notis-media-test-'));
  try {
    const service = new LocalVaultService(tempDir);
    await service.ensureInitialized();

    const imgBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const pdfBytes = Buffer.from('%PDF-1.4\n%%EOF\n', 'utf-8');
    await fs.writeFile(path.join(tempDir, 'ekran.png'), imgBytes);
    await fs.writeFile(path.join(tempDir, 'rapor.pdf'), pdfBytes);

    const { tree } = await service.listTree();
    const imgNode = tree.find((n) => n.name === 'ekran.png');
    const pdfNode = tree.find((n) => n.name === 'rapor.pdf');
    assert.ok(imgNode);
    assert.equal(imgNode.fileKind, 'image');
    assert.equal(imgNode.title, 'ekran');
    assert.ok(pdfNode);
    assert.equal(pdfNode.fileKind, 'pdf');
    assert.equal(pdfNode.title, 'rapor');

    const imgInfo = await service.readFileInfo('ekran.png');
    assert.equal(imgInfo.fileKind, 'image');

    const pdfRead = await service.readBinaryFile('rapor.pdf');
    assert.equal(pdfRead.fileKind, 'pdf');
    assert.equal(Buffer.from(pdfRead.data).toString('utf-8'), '%PDF-1.4\n%%EOF\n');

    const updatedPdf = Buffer.from('%PDF-1.4\n%updated\n%%EOF\n', 'utf-8');
    await service.writeBinaryFile('rapor.pdf', updatedPdf);
    const pdfReloaded = await service.readBinaryFile('rapor.pdf');
    assert.equal(Buffer.from(pdfReloaded.data).toString('utf-8'), '%PDF-1.4\n%updated\n%%EOF\n');

    const renamedImg = await service.renameEntry('ekran.png', 'yeni-ekran');
    assert.equal(renamedImg.name, 'yeni-ekran.png');
    const renamedPdf = await service.renameEntry('rapor.pdf', 'yeni-rapor');
    assert.equal(renamedPdf.name, 'yeni-rapor.pdf');

    await service.createFolder('', 'Medya');
    const movedImg = await service.moveEntry('yeni-ekran.png', 'Medya');
    assert.equal(movedImg.path, 'Medya/yeni-ekran.png');
    assert.equal(movedImg.title, 'yeni-ekran');
    const movedPdf = await service.moveEntry('yeni-rapor.pdf', 'Medya');
    assert.equal(movedPdf.path, 'Medya/yeni-rapor.pdf');
    assert.equal(movedPdf.title, 'yeni-rapor');
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});
