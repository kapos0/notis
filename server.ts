import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { LocalVaultService } from './electron/vaultService.ts';
import type { VaultInfo, WorkspaceLayout } from './src/types/notis.ts';

const PORT = 3000;
const DEV_VAULT_ROOT = path.resolve(process.cwd(), 'local-vault');
const vaultService = new LocalVaultService(DEV_VAULT_ROOT);

async function startServer() {
  await vaultService.ensureInitialized();

  const app = express();
  app.use(express.json({ limit: '16mb' }));

  const getInfo = (): VaultInfo => {
    const vaultPath = vaultService.getVaultPath();
    return {
      vaultPath,
      vaultName: 'Notis Kasa',
      runtime: 'dev-local',
      platform: process.platform,
    };
  };

  // Local Markdown Vault API (used exclusively during dev preview; excluded from Electron production builds)
  app.get('/api/vault/info', async (_req, res) => {
    try {
      await vaultService.ensureInitialized();
      res.json(getInfo());
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Kasa bilgisi alınamadı.' });
    }
  });

  app.get('/api/vault/tree', async (_req, res) => {
    try {
      const data = await vaultService.listTree();
      res.json(data);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Dosya listesi alınamadı.' });
    }
  });

  app.get('/api/vault/note', async (req, res) => {
    try {
      const relPath = String(req.query.path ?? '');
      const doc = await vaultService.readNote(relPath);
      res.json(doc);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Not bulunamadı.' });
    }
  });

  app.put('/api/vault/note', async (req, res) => {
    try {
      const { path: relPath, content } = req.body as { path?: string; content?: string };
      if (!relPath || typeof content !== 'string') {
        res.status(400).json({ error: 'Geçersiz not yolu veya içerik.' });
        return;
      }
      const result = await vaultService.writeNote(relPath, content);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Not kaydedilemedi.' });
    }
  });

  app.post('/api/vault/note', async (req, res) => {
    try {
      const { folderPath = '', title = 'Adsız Not', initialContent } = req.body as {
        folderPath?: string;
        title?: string;
        initialContent?: string;
      };
      const created = await vaultService.createNote(folderPath, title, initialContent);
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Not oluşturulamadı.' });
    }
  });

  app.post('/api/vault/folder', async (req, res) => {
    try {
      const { parentPath = '', folderName = '' } = req.body as {
        parentPath?: string;
        folderName?: string;
      };
      const created = await vaultService.createFolder(parentPath, folderName);
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Klasör oluşturulamadı.' });
    }
  });

  app.post('/api/vault/rename', async (req, res) => {
    try {
      const { oldPath = '', newName = '' } = req.body as { oldPath?: string; newName?: string };
      const renamed = await vaultService.renameEntry(oldPath, newName);
      res.json(renamed);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Yeniden adlandırılamadı.' });
    }
  });

  app.delete('/api/vault/entry', async (req, res) => {
    try {
      const relPath = String(req.query.path ?? '');
      const result = await vaultService.deleteEntry(relPath);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Silme işlemi başarısız.' });
    }
  });

  app.post('/api/vault/pin', async (req, res) => {
    try {
      const { path: relPath = '' } = req.body as { path?: string };
      const result = await vaultService.togglePin(relPath);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Sabitleme güncellenemedi.' });
    }
  });

  app.post('/api/vault/layout', async (req, res) => {
    try {
      const layout = (req.body ?? {}) as Partial<WorkspaceLayout>;
      const result = await vaultService.saveLayout(layout);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Düzen kaydedilemedi.' });
    }
  });

  app.get('/api/vault/search', async (req, res) => {
    try {
      const query = String(req.query.q ?? '');
      const hits = await vaultService.searchVault(query);
      res.json(hits);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Arama yapılamadı.' });
    }
  });

  app.get('/api/vault/assets', async (_req, res) => {
    try {
      const assets = await vaultService.listAssets();
      res.json(assets);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Görseller listelenemedi.' });
    }
  });

  app.post('/api/vault/assets', async (req, res) => {
    try {
      const { fileName = 'gorsel.png', dataBase64 = '' } = req.body as {
        fileName?: string;
        dataBase64?: string;
      };
      const saved = await vaultService.saveImageAsset(fileName, dataBase64);
      res.status(201).json(saved);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Görsel kaydedilemedi.' });
    }
  });

  app.get('/api/vault/assets/:fileName', (req, res) => {
    try {
      const filePath = vaultService.resolveAssetFilePath(req.params.fileName);
      res.sendFile(filePath);
    } catch {
      res.status(404).end();
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Notis yerel geliştirme sunucusu http://localhost:${PORT} üzerinde hazır.`);
  });
}

void startServer();
