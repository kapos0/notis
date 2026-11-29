import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/**
 * Strips external font CDN tags and injects a strict offline Content-Security-Policy
 * into the Electron production renderer HTML so the desktop app makes zero external
 * network connections.
 */
function electronOfflineProductionHtml(): Plugin {
  const cspMeta = `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' notis-asset: data: blob:; font-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self';" />`;

  return {
    name: 'electron-offline-production-html',
    transformIndexHtml(html) {
      const withoutExternalFonts = html
        .replace(/<link[^>]*fonts\.googleapis\.com[^>]*>\s*/gi, '')
        .replace(/<link[^>]*fonts\.gstatic\.com[^>]*>\s*/gi, '');
      return withoutExternalFonts.replace('<head>', `<head>\n    ${cspMeta}`);
    },
  };
}

/**
 * Production Vite configuration strictly for Electron renderer builds.
 * Sets __ELECTRON_ONLY__ = true so any browser/HTTP dev adapter is completely
 * stripped (tree-shaken) from the production bundle.
 */
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), electronOfflineProductionHtml()],
  define: {
    __ELECTRON_ONLY__: JSON.stringify(true),
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, '.'),
    },
  },
  build: {
    outDir: 'dist-electron/renderer',
    emptyOutDir: true,
    sourcemap: false,
    target: 'chrome128',
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/marked') || id.includes('node_modules/dompurify')) {
            return 'vendor-markdown';
          }
          if (id.includes('node_modules/lucide-react')) {
            return 'vendor-icons';
          }
          return undefined;
        },
      },
    },
  },
});
