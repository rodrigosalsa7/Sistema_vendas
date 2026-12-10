import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
const buildTime = new Date().toISOString();
const commit = (process.env.VERCEL_GIT_COMMIT_SHA ?? (() => {
  try { return execSync('git rev-parse HEAD').toString().trim(); } catch { return 'local'; }
})()).slice(0, 7);

/** Publishes /version.json so open apps can detect that a newer version was deployed. */
function versionFile(): Plugin {
  return {
    name: 'version-file',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version, buildTime, commit }) });
    },
  };
}

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(version),
    __BUILD_TIME__: JSON.stringify(buildTime),
    __BUILD_COMMIT__: JSON.stringify(commit),
  },
  plugins: [
    react(),
    versionFile(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'VendaFácil - Sistema de Vendas',
        short_name: 'VendaFácil',
        description: 'Gestão de vendas, clientes e estoque.',
        theme_color: '#174c3d',
        background_color: '#f4f6f2',
        display: 'standalone',
        start_url: '/',
        icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }],
      },
    }),
  ],
});
