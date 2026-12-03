import { build } from 'esbuild';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const outDir = path.join(root, 'dist-electron');

async function buildElectron() {
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  // 1. Build renderer UI for Electron (offline CSP + tree-shaken dev adapter)
  execSync('npx vite build --mode electron', { cwd: root, stdio: 'inherit' });

  // 2. Bundle Electron main & preload scripts
  const sharedEsbuild = {
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    external: ['electron'],
    minify: true,
  };

  await Promise.all([
    build({
      ...sharedEsbuild,
      entryPoints: [path.join(root, 'electron/main.ts')],
      outfile: path.join(outDir, 'main.cjs'),
    }),
    build({
      ...sharedEsbuild,
      entryPoints: [path.join(root, 'electron/preload.ts')],
      outfile: path.join(outDir, 'preload.cjs'),
    }),
  ]);

  console.log('Electron production derlemesi tamamlandı: dist-electron/');
}

buildElectron().catch((err) => {
  console.error('Electron derleme hatası:', err);
  process.exit(1);
});
