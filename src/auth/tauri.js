// macOS (Tauri): OAuth "App para computador" com PKCE e retorno em 127.0.0.1, feito no Rust.
// O refresh token fica no Keychain do macOS; aqui só circula o access token.
import { invoke } from '@tauri-apps/api/core';
import { GOOGLE } from '../config.js';
import { fetchProfile } from './index.js';

const creds = () => {
  if (!GOOGLE.desktopClientId) throw new Error('config-missing');
  return { clientId: GOOGLE.desktopClientId, clientSecret: GOOGLE.desktopClientSecret };
};
const toSession = (t) => ({ accessToken: t.access_token, expiresAt: Date.now() + Number(t.expires_in || 3600) * 1000 });

export async function signIn() {
  const t = await invoke('google_sign_in', creds());
  if (!String(t.scope || '').includes('drive.file')) throw new Error('drive-denied');
  const s = toSession(t);
  return { ...s, user: await fetchProfile(s.accessToken) };
}

export async function resume() {
  const s = await refresh();
  return { ...s, user: await fetchProfile(s.accessToken) };
}

export async function refresh() {
  return toSession(await invoke('google_refresh', creds()));
}

export async function signOut() {
  await invoke('google_sign_out');
}
