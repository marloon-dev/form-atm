import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version) },
  server: { port: 5747, strictPort: true },
  build: { target: 'es2022' },
  plugins: [
    VitePWA({
      injectRegister: null,
      registerType: 'autoUpdate',
      includeAssets: ['assets/icon.svg', 'assets/icon.png', 'assets/apple-touch-icon.png'],
      manifest: {
        name: 'Form ATM',
        short_name: 'Form ATM',
        description: 'Ficha de avaliação da ATM e hábitos orais, salva no seu Google Drive.',
        lang: 'pt-BR',
        start_url: './',
        display: 'standalone',
        background_color: '#f4f7f8',
        theme_color: '#1b3042',
        icons: [
          { src: 'assets/icon.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'assets/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: 'assets/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Só os arquivos do app; chamadas ao Google nunca passam pelo cache.
        globPatterns: ['**/*.{js,css,html,svg,png,glb}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: 'index.html',
      },
    }),
  ],
});
