// Navegador / PWA: Google Identity Services (fluxo de token no próprio navegador, sem servidor).
import { GOOGLE, SCOPES } from '../config.js';
import { fetchProfile } from './index.js';

let gisReady;
function loadGis() {
  gisReady ||= new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) return resolve();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { gisReady = null; reject(new Error('Não foi possível carregar o login do Google. Verifique a conexão.')); };
    document.head.append(s);
  });
  return gisReady;
}

function requestToken({ hint, prompt }) {
  if (!GOOGLE.webClientId) throw new Error('config-missing');
  return new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE.webClientId,
      scope: SCOPES.join(' '),
      login_hint: hint || undefined,
      callback: (r) => {
        if (r.error) return reject(new Error(r.error_description || r.error));
        if (!window.google.accounts.oauth2.hasGrantedAllScopes(r, SCOPES.at(-1))) {
          return reject(new Error('drive-denied'));
        }
        resolve({ accessToken: r.access_token, expiresAt: Date.now() + Number(r.expires_in || 3600) * 1000 });
      },
      error_callback: (e) => reject(new Error(e?.type === 'popup_closed' ? 'cancelled' : (e?.message || 'Falha no login'))),
    });
    client.requestAccessToken({ prompt });
  });
}

export async function signIn({ hint } = {}) {
  await loadGis();
  const t = await requestToken({ hint, prompt: hint ? '' : 'select_account' });
  return { ...t, user: await fetchProfile(t.accessToken) };
}

export async function refresh({ hint } = {}) {
  await loadGis();
  return requestToken({ hint, prompt: '' });
}

export async function signOut(session) {
  if (session?.accessToken && window.google?.accounts?.oauth2) {
    await new Promise((resolve) => window.google.accounts.oauth2.revoke(session.accessToken, resolve));
  }
}
