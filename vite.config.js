import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

// Política de segurança de conteúdo da versão publicada (site, Android e computador).
// Barreira extra contra injeção de código: só carrega scripts do próprio app e do login do Google,
// e só conversa com as APIs do Google (Drive e login) e do GitHub (aviso de nova versão).
// Fica fora do modo de desenvolvimento porque o Vite precisa de WebSocket para recarregar a página,
// e fora do APK (FORMATM_NO_CSP=1): em WebView antigo o Capacitor injeta um script inline na página,
// que a política bloquearia. Fora também do app de computador (TAURI_ENV_PLATFORM), que aplica a
// política própria de src-tauri/tauri.conf.json — as duas somadas bloqueariam os scripts do Tauri.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval' https://accounts.google.com/gsi/client",
  "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
  "img-src 'self' data: blob: https://*.googleusercontent.com",
  "font-src 'self' data:",
  "connect-src 'self' ipc: http://ipc.localhost https://www.googleapis.com https://oauth2.googleapis.com https://accounts.google.com https://api.github.com",
  'frame-src https://accounts.google.com',
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');
const cspPlugin = {
  name: 'form-atm-csp',
  apply: (_, { command }) => command === 'build' && process.env.FORMATM_NO_CSP !== '1' && !process.env.TAURI_ENV_PLATFORM,
  transformIndexHtml: (html) => html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}">`),
};

export default defineConfig({
  // O jsPDF traz o html2canvas antigo; usamos só o html2canvas-pro (cores modernas do CSS).
  resolve: { alias: { html2canvas: 'html2canvas-pro' } },
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version) },
  server: { port: 5747, strictPort: true },
  build: { target: 'es2022' },
  plugins: [
    cspPlugin,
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
        globPatterns: ['**/*.{js,css,html,svg,png,glb,woff2}'],
        // A página de lançamento é um site à parte: não entra no cache offline do app.
        globIgnores: ['lancamento/**'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: 'index.html',
      },
    }),
  ],
});
