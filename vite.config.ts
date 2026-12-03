import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const ELECTRON_OFFLINE_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' notis-asset: data: blob:; font-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self';";

function electronCspPlugin(): Plugin {
  return {
    name: 'electron-offline-csp',
    transformIndexHtml(html) {
      return html.replace(
        '<head>',
        `<head>\n    <meta http-equiv="Content-Security-Policy" content="${ELECTRON_OFFLINE_CSP}" />`,
      );
    },
  };
}

export default defineConfig(({ mode }) => {
  const isElectron = mode === 'electron';

  return {
    base: isElectron ? './' : '/',
    define: {
      __ELECTRON_ONLY__: JSON.stringify(isElectron),
    },
    plugins: [
      react(),
      tailwindcss(),
      ...(isElectron ? [electronCspPlugin()] : []),
      // Copies src/assets into dist/ so root-relative URLs still resolve in web builds.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error || isElectron) return;
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, path.join(distDir, 'src/assets'), { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: isElectron
      ? {
          outDir: 'dist-electron/renderer',
          emptyOutDir: true,
          sourcemap: false,
          target: 'chrome128',
        }
      : undefined,
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
