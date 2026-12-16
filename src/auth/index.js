// Autenticação Google com acesso ao Drive (escopo drive.file), uma implementação por plataforma.
// Todas devolvem { accessToken, expiresAt, user: { name, email, picture } }.
import { platformName } from '../platform.js';

let impl;
async function load() {
  if (impl) return impl;
  if (import.meta.env.DEV) {
    const demo = await import('../demo.js');
    if (demo.isDemo()) return (impl = demo.auth);
  }
  const p = platformName();
  impl = p === 'desktop' ? await import('./tauri.js')
    : p === 'web' ? await import('./web.js')
    : await import('./native.js');
  return impl;
}

const SESSION_KEY = 'form-atm-session-v1';
let session = null;

export function lastUser() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY))?.user || null; } catch { return null; }
}
function remember(s) {
  session = s;
  // Só o perfil fica salvo; o token fica em memória (e, no Mac, o refresh token no Keychain).
  localStorage.setItem(SESSION_KEY, JSON.stringify({ user: s.user }));
  return s;
}

export async function signIn() {
  const a = await load();
  return remember(await a.signIn({ hint: lastUser()?.email }));
}

/** Tenta retomar a sessão sem interação (Mac/Android/iOS). No navegador exige clique. */
export async function resume() {
  if (!lastUser()) return null;
  const a = await load();
  if (!a.resume) return null;
  try {
    const s = await a.resume({ hint: lastUser()?.email });
    return s ? remember(s) : null;
  } catch {
    return null;
  }
}

export function currentUser() { return session?.user || null; }

/** Token válido para chamar a API do Drive; renova quando falta menos de 1 minuto. */
export async function getAccessToken({ force = false } = {}) {
  if (!session) throw new Error('not-signed-in');
  if (!force && session.accessToken && session.expiresAt - Date.now() > 60_000) return session.accessToken;
  const a = await load();
  const renewed = await a.refresh({ hint: session.user?.email });
  session = { ...session, ...renewed, user: renewed.user || session.user };
  return session.accessToken;
}

export async function signOut() {
  const a = await load();
  try { await a.signOut(session); } finally {
    session = null;
    localStorage.removeItem(SESSION_KEY);
  }
}

export function decodeJwt(token) {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(decodeURIComponent(escape(atob(part))));
  } catch {
    return {};
  }
}

export async function fetchProfile(accessToken) {
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) return {};
  const p = await res.json();
  return { name: p.name || '', email: p.email || '', picture: p.picture || '' };
}
