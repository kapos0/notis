import { build } from 'esbuild';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const outDir = path.join(root, 'dist-electron');

async function buildElectron() {
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  // 1. Build Electron renderer UI (offline CSP injected automatically)
  execSync('npx vite build', { cwd: root, stdio: 'inherit' });

  // 2. Copy app icon so BrowserWindow uses custom Notis icon at runtime
  const iconSource = path.join(root, 'build', 'icon.png');
  if (fs.existsSync(iconSource)) {
    fs.copyFileSync(iconSource, path.join(outDir, 'icon.png'));
  }

  // 3. Bundle Electron main & preload scripts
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
