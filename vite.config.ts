import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

// BASE: auf GitHub Pages liegt die App unter /<repo>/ (wird im Workflow gesetzt)
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  define: { __APP_VERSION__: JSON.stringify(pkg.version + '-' + new Date().toISOString().slice(0, 10)) },
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        // Diagramm-Teile (Mermaid) nur bei Bedarf laden und dann zwischenspeichern – hält den Offline-Speicher klein
        globIgnores: ['**/elk-*', '**/cytoscape*', '**/mermaid*', '**/*Diagram*', '**/*diagram*', '**/cose-bilkent*', '**/grid-*', '**/swimlanes-*', '**/timeline-*', '**/dagre-*', '**/katex-*.js'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
      manifest: {
        name: 'Nexus',
        short_name: 'Nexus',
        description: 'Dein Cockpit für Schule, Termine, Notizen, Handball und Ziele – mit Jarvis.',
        lang: 'de',
        theme_color: '#07070a',
        background_color: '#07070a',
        display: 'standalone',
        orientation: 'any',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Jarvis', url: '#/jarvis', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Vault', url: '#/vault', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Aufgaben', url: '#/aufgaben', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
        ],
      },
    }),
  ],
  build: { chunkSizeWarningLimit: 2500 },
});
