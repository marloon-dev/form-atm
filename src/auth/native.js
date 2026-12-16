// Android e iOS (Capacitor): login nativo do Google (Credential Manager no Android, Google Sign-In no iOS).
import { SocialLogin } from '@capgo/capacitor-social-login';
import { GOOGLE, DRIVE_SCOPE } from '../config.js';
import { decodeJwt, fetchProfile } from './index.js';

let initialized;
function init() {
  initialized ||= SocialLogin.initialize({
    google: {
      webClientId: GOOGLE.webClientId,
      iOSClientId: GOOGLE.iosClientId,
      iOSServerClientId: GOOGLE.webClientId,
      mode: 'online',
    },
  });
  return initialized;
}

function toSession(accessToken, idToken, profile) {
  const claims = idToken ? decodeJwt(idToken) : {};
  return {
    accessToken,
    expiresAt: Date.now() + 55 * 60 * 1000,
    user: profile ? { name: profile.name || claims.name || '', email: profile.email || claims.email || '', picture: profile.imageUrl || claims.picture || '' } : null,
  };
}

export async function signIn() {
  if (!GOOGLE.webClientId) throw new Error('config-missing');
  await init();
  const { result } = await SocialLogin.login({ provider: 'google', options: { scopes: [DRIVE_SCOPE] } });
  const token = result.accessToken?.token;
  if (!token) throw new Error('drive-denied');
  const s = toSession(token, result.idToken, result.profile);
  if (!s.user?.email) s.user = await fetchProfile(token);
  return s;
}

export async function resume() {
  await init();
  const { isLoggedIn } = await SocialLogin.isLoggedIn({ provider: 'google' });
  if (!isLoggedIn) return null;
  const s = await refresh();
  return { ...s, user: await fetchProfile(s.accessToken) };
}

export async function refresh() {
  await init();
  const code = await SocialLogin.getAuthorizationCode({ provider: 'google' });
  if (!code.accessToken) throw new Error('not-signed-in');
  return toSession(code.accessToken, code.jwt, null);
}

export async function signOut() {
  await init();
  await SocialLogin.logout({ provider: 'google' });
}
