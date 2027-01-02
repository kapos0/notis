import assert from 'node:assert/strict';
import test from 'node:test';
import type { VaultAsset, VaultNode } from '../types/notis';
import { getVaultFileKind, isImageFile, isPdfFile, summarizeVaultStats } from './vaultTree';

test('getVaultFileKind detects markdown, text, pdf, and image extensions case-insensitively', () => {
  assert.equal(getVaultFileKind('Not.md'), 'markdown');
  assert.equal(getVaultFileKind('gunluk.TXT'), 'text');
  assert.equal(getVaultFileKind('fatura.PDF'), 'pdf');
  assert.equal(getVaultFileKind('foto.JPG'), 'image');
  assert.equal(getVaultFileKind('ekran.jpeg'), 'image');
  assert.equal(getVaultFileKind('avatar.jfif'), 'image');
  assert.equal(isImageFile('resim.PNG'), true);
  assert.equal(isPdfFile('belge.pdf'), true);
});

test('summarizeVaultStats accurately counts md, txt, pdf, vault images, asset images, and nested folders', () => {
  const tree: VaultNode[] = [
    {
      type: 'file',
      path: 'Ana.md',
      name: 'Ana.md',
      title: 'Ana',
      fileKind: 'markdown',
      updatedAt: 1,
      size: 10,
    },
    {
      type: 'file',
      path: 'notlar.txt',
      name: 'notlar.txt',
      title: 'notlar',
      fileKind: 'text',
      updatedAt: 2,
      size: 20,
    },
    {
      type: 'file',
      path: 'kapak.jpg',
      name: 'kapak.jpg',
      title: 'kapak',
      fileKind: 'image',
      updatedAt: 3,
      size: 30,
    },
    {
      type: 'folder',
      path: 'Projeler',
      name: 'Projeler',
      title: 'Projeler',
      updatedAt: 4,
      size: 0,
      children: [
        {
          type: 'file',
          path: 'Projeler/plan.md',
          name: 'plan.md',
          title: 'plan',
          fileKind: 'markdown',
          updatedAt: 5,
          size: 50,
        },
        {
          type: 'file',
          path: 'Projeler/sozlesme.pdf',
          name: 'sozlesme.pdf',
          title: 'sozlesme',
          fileKind: 'pdf',
          updatedAt: 6,
          size: 60,
        },
        {
          type: 'folder',
          path: 'Projeler/Fotograflar',
          name: 'Fotograflar',
          title: 'Fotograflar',
          updatedAt: 7,
          size: 0,
          children: [
            {
              type: 'file',
              path: 'Projeler/Fotograflar/ekran.png',
              name: 'ekran.png',
              title: 'ekran',
              fileKind: 'image',
              updatedAt: 8,
              size: 80,
            },
            {
              type: 'file',
              path: 'Projeler/Fotograflar/diyagram.webp',
              name: 'diyagram.webp',
              title: 'diyagram',
              fileKind: 'image',
              updatedAt: 9,
              size: 90,
            },
          ],
        },
      ],
    },
  ];

  const assets: VaultAsset[] = [
    { fileName: 'yapistirilan.png', relativePath: 'assets/yapistirilan.png', size: 100, updatedAt: 10 },
  ];

  const stats = summarizeVaultStats(tree, assets);
  assert.equal(stats.markdownCount, 2);
  assert.equal(stats.textCount, 1);
  assert.equal(stats.pdfCount, 1);
  assert.equal(stats.vaultImageCount, 3);
  assert.equal(stats.assetImageCount, 1);
  assert.equal(stats.imageCount, 4);
  assert.equal(stats.noteCount, 3);
  assert.equal(stats.folderCount, 2);
  assert.equal(stats.totalFiles, 8);
});
