import { build } from 'esbuild';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const outDir = path.join(root, 'dist-electron');
const isDevBuild = process.argv.includes('--dev');

function walkFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

function verifyProductionIntegrity() {
  const required = [
    path.join(outDir, 'main.cjs'),
    path.join(outDir, 'preload.cjs'),
    path.join(outDir, 'renderer', 'index.html'),
    path.join(outDir, 'icon.png'),
  ];
  for (const file of required) {
    if (!fs.existsSync(file)) {
      throw new Error(`Eksik üretim dosyası: ${path.relative(root, file)}`);
    }
  }

  const rendererHtml = fs.readFileSync(path.join(outDir, 'renderer', 'index.html'), 'utf-8');
  if (!rendererHtml.includes("connect-src 'none'")) {
    throw new Error('Electron üretim HTML dosyasında çevrimdışı CSP kuralı bulunamadı.');
  }

  const forbiddenTokens = ['/api/vault', 'fonts.googleapis.com', 'fonts.gstatic.com'];
  if (!isDevBuild) {
    forbiddenTokens.push('localhost:3000');
  }

  const textExts = new Set(['.js', '.cjs', '.mjs', '.css', '.html']);
  for (const file of walkFiles(outDir)) {
    if (!textExts.has(path.extname(file))) continue;
    const content = fs.readFileSync(file, 'utf-8');
    for (const token of forbiddenTokens) {
      if (content.includes(token)) {
        throw new Error(
          `Tarayıcı/geliştirme kodu üretim paketine sızdı (${token}) -> ${path.relative(root, file)}`,
        );
      }
    }
  }
}

async function buildElectron() {
  // 0. Ensure desktop icon asset exists
  const iconSrc = path.join(root, 'build', 'icon.png');
  if (!fs.existsSync(iconSrc)) {
    execSync('node scripts/generate-icon.mjs', { cwd: root, stdio: 'inherit' });
  }

  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  // 1. Build Electron-only renderer bundle (browser/HTTP adapter tree-shaken out, offline CSP injected)
  execSync('npx vite build --config vite.electron.config.ts', {
    cwd: root,
    stdio: 'inherit',
  });

  // 2. Compile Electron main process to standalone CommonJS
  await build({
    entryPoints: [path.join(root, 'electron/main.ts')],
    outfile: path.join(outDir, 'main.cjs'),
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    external: ['electron'],
    minify: !isDevBuild,
    define: {
      __ELECTRON_PROD__: JSON.stringify(!isDevBuild),
    },
  });

  // 3. Compile Electron preload bridge to standalone CommonJS
  await build({
    entryPoints: [path.join(root, 'electron/preload.ts')],
    outfile: path.join(outDir, 'preload.cjs'),
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    external: ['electron'],
    minify: !isDevBuild,
  });

  // 4. Copy runtime window icon into dist-electron/
  fs.copyFileSync(iconSrc, path.join(outDir, 'icon.png'));

  // 5. Verify zero browser/dev leakage in production bundle
  verifyProductionIntegrity();

  console.log(
    `Notis Electron ${isDevBuild ? 'geliştirme' : 'üretim'} derlemesi doğrulandı ve tamamlandı: dist-electron/`,
  );
}

buildElectron().catch((err) => {
  console.error('Electron derleme hatası:', err);
  process.exit(1);
});
