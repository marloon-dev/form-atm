import './styles.css';
import { PRINT_CSS } from './print.js';
import { platformName } from './platform.js';

// Estilos da ficha impressa (A4), usados pelo navegador e pelo app do Mac.
const style = document.createElement('style');
style.textContent = PRINT_CSS;
document.head.append(style);
document.documentElement.dataset.platform = platformName();

// Service worker (funcionamento offline) só no navegador/PWA; os apps nativos já trazem os arquivos.
if (platformName() === 'web' && import.meta.env.PROD) {
  import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true })).catch(() => {});
}

// O idioma é definido antes da primeira tela (o do aparelho ou o escolhido antes).
import('./i18n/index.js')
  .then((m) => m.initI18n())
  .catch(() => {})
  .then(() => import('./app.js'))
  .then(() => import('./update.js'))
  .then((m) => m.checkForUpdates());
