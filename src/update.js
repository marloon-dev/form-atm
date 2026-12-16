// Avisos de nova versão para quem já tem o app instalado.
// - Computador (Mac/Windows/Linux): baixa e instala sozinho o pacote assinado do último release do GitHub.
// - Android (APK fora da Play Store): consulta o último release e oferece baixar o APK novo
//   (mesma chave de assinatura, então instala por cima e mantém os dados).
// - Navegador/PWA: o service worker já atualiza sozinho (vite.config.js, registerType autoUpdate).
import { platformName } from './platform.js';

const REPO = 'marloon-dev/form-atm';
const RELEASES = `https://github.com/${REPO}/releases/latest`;
const CURRENT = __APP_VERSION__;

export function checkForUpdates() {
  if (import.meta.env.DEV) return;
  const p = platformName();
  const run = p === 'desktop' ? desktop : p === 'android' ? android : null;
  if (run) setTimeout(() => run().catch(() => {}), 4000);
}

export function isNewer(a, b) {
  const pa = String(a).replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  return false;
}

async function desktop() {
  const { check } = await import('@tauri-apps/plugin-updater');
  const update = await check();
  if (!update) return;
  banner(update.version, 'Atualizar agora', async (ui) => {
    ui.busy('Baixando a atualização…');
    try {
      await update.downloadAndInstall();
      ui.busy('Reiniciando…');
      const { relaunch } = await import('@tauri-apps/plugin-process');
      await relaunch();
    } catch {
      ui.fail(`Não foi possível atualizar agora. Baixe a nova versão em github.com/${REPO}/releases`);
    }
  });
}

async function android() {
  const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
  if (!res.ok) return;
  const rel = await res.json();
  if (!isNewer(rel.tag_name, CURRENT)) return;
  const apk = (rel.assets || []).find((a) => a.name.endsWith('.apk'));
  banner(rel.tag_name.replace(/^v/, ''), 'Baixar atualização', null, apk?.browser_download_url || RELEASES);
}

function banner(version, actionLabel, onAction, href) {
  document.querySelector('.update-banner')?.remove();
  const el = document.createElement('div');
  el.className = 'update-banner';
  el.setAttribute('role', 'status');
  el.innerHTML = `<div class="update-banner__text"><strong>Nova versão disponível</strong><span></span></div>
    <div class="update-banner__actions"><button type="button" class="btn btn-ghost btn-sm update-later">Agora não</button>${
      href ? '<a class="btn btn-primary btn-sm update-go" target="_blank" rel="noopener"></a>' : '<button type="button" class="btn btn-primary btn-sm update-go"></button>'}</div>`;
  const msg = el.querySelector('span');
  msg.textContent = `Form ATM ${version} — suas fichas continuam no Google Drive.`;
  const go = el.querySelector('.update-go');
  go.textContent = actionLabel;
  if (href) go.href = href;
  el.querySelector('.update-later').addEventListener('click', () => el.remove());
  if (onAction) go.addEventListener('click', () => onAction({
    busy(text) { msg.textContent = text; go.disabled = true; el.querySelector('.update-later').hidden = true; },
    fail(text) { msg.textContent = text; go.hidden = true; el.querySelector('.update-later').hidden = false; el.querySelector('.update-later').textContent = 'Fechar'; },
  }));
  document.body.append(el);
}
