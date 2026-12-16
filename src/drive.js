// Google Drive como "banco de dados": cada ficha é um arquivo JSON dentro da pasta "Form ATM"
// no Drive da profissional. Com o escopo drive.file, o app só vê os arquivos que ele criou.
import { getAccessToken } from './auth/index.js';
import { fileNameFor, normalizeState } from './core.js';

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER_NAME = 'Form ATM';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const APP_KEY = 'formatm';

let folderId = null;

// Modo demonstração (só em desenvolvimento): troca o Drive real por um armazenamento no navegador.
let demoDrive = null;
if (import.meta.env?.DEV) {
  const demo = await import('./demo.js');
  if (demo.isDemo()) demoDrive = demo.drive;
}

async function call(url, options = {}, retry = true) {
  const token = await getAccessToken();
  const res = await fetch(url, { ...options, headers: { ...(options.headers || {}), Authorization: `Bearer ${token}` } });
  if (res.status === 401 && retry) {
    await getAccessToken({ force: true });
    return call(url, options, false);
  }
  if (!res.ok) {
    let detail = '';
    try { detail = (await res.json())?.error?.message || ''; } catch { /* corpo vazio */ }
    const error = new Error(detail || `Erro ${res.status} no Google Drive`);
    error.status = res.status;
    throw error;
  }
  return res.status === 204 ? null : res;
}

const q = (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

// appProperties do Drive aceitam no máximo 124 bytes por par chave+valor.
function fit(value, limit = 100) {
  let out = String(value || '');
  while (new TextEncoder().encode(out).length > limit) out = out.slice(0, -1);
  return out;
}

export async function ensureFolder() {
  if (folderId) return folderId;
  const query = `mimeType='${FOLDER_MIME}' and appProperties has { key='${APP_KEY}' and value='root' } and trashed=false`;
  const res = await call(`${API}/files?${new URLSearchParams({ q: query, fields: 'files(id)', pageSize: '1', spaces: 'drive' })}`);
  const { files } = await res.json();
  if (files?.length) return (folderId = files[0].id);
  const created = await call(`${API}/files?fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: FOLDER_NAME, mimeType: FOLDER_MIME, appProperties: { [APP_KEY]: 'root' } }),
  });
  return (folderId = (await created.json()).id);
}

/** Lista as fichas (sem baixar o conteúdo): nome do paciente, data e última alteração. */
export async function listForms() {
  if (demoDrive) return demoDrive.listForms();
  const parent = await ensureFolder();
  const query = `'${q(parent)}' in parents and appProperties has { key='${APP_KEY}' and value='ficha' } and trashed=false`;
  const out = [];
  let pageToken = '';
  do {
    const params = new URLSearchParams({ q: query, fields: 'nextPageToken,files(id,name,modifiedTime,appProperties)', pageSize: '200', orderBy: 'modifiedTime desc', spaces: 'drive' });
    if (pageToken) params.set('pageToken', pageToken);
    const data = await (await call(`${API}/files?${params}`)).json();
    for (const f of data.files || []) {
      out.push({ fileId: f.id, name: f.appProperties?.patient || f.name.replace(/\.json$/, ''), date: f.appProperties?.date || '', modifiedTime: f.modifiedTime });
    }
    pageToken = data.nextPageToken || '';
  } while (pageToken);
  return out;
}

export async function loadForm(fileId) {
  if (demoDrive) return demoDrive.loadForm(fileId);
  const res = await call(`${API}/files/${encodeURIComponent(fileId)}?alt=media`);
  const state = normalizeState(await res.json());
  state.meta.driveFileId = fileId;
  return state;
}

/** Cria ou atualiza a ficha no Drive. Devolve o id do arquivo. */
export async function saveForm(state) {
  if (demoDrive) return demoDrive.saveForm(state);
  const parent = await ensureFolder();
  const metadata = {
    name: fileNameFor(state),
    mimeType: 'application/json',
    appProperties: { [APP_KEY]: 'ficha', formId: fit(state.meta.id), patient: fit(state.identity.name), date: fit(state.identity.date, 20) },
  };
  const body = { ...state, meta: { ...state.meta, driveFileId: undefined } };
  const boundary = `formatm${Math.random().toString(36).slice(2)}`;
  const isNew = !state.meta.driveFileId;
  if (isNew) metadata.parents = [parent];
  const multipart = [
    `--${boundary}`, 'Content-Type: application/json; charset=UTF-8', '', JSON.stringify(metadata),
    `--${boundary}`, 'Content-Type: application/json; charset=UTF-8', '', JSON.stringify(body),
    `--${boundary}--`, '',
  ].join('\r\n');
  const url = isNew
    ? `${UPLOAD}/files?uploadType=multipart&fields=id`
    : `${UPLOAD}/files/${encodeURIComponent(state.meta.driveFileId)}?uploadType=multipart&fields=id`;
  try {
    const res = await call(url, { method: isNew ? 'POST' : 'PATCH', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body: multipart });
    return (await res.json()).id;
  } catch (error) {
    // Arquivo apagado no Drive por fora do app: cria de novo em vez de perder a ficha.
    if (!isNew && error.status === 404) return saveForm({ ...state, meta: { ...state.meta, driveFileId: '' } });
    throw error;
  }
}

/** Manda para a lixeira do Drive (pode ser recuperada por 30 dias). */
export async function trashForm(fileId) {
  if (demoDrive) return demoDrive.trashForm(fileId);
  await call(`${API}/files/${encodeURIComponent(fileId)}?fields=id`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trashed: true }),
  });
}

let profileFileId = null;

/** Perfil do profissional (nome que preenche as fichas). Devolve null se ainda não existe. */
export async function loadProfile() {
  if (demoDrive) return demoDrive.loadProfile();
  const parent = await ensureFolder();
  const query = `'${q(parent)}' in parents and appProperties has { key='${APP_KEY}' and value='perfil' } and trashed=false`;
  const res = await call(`${API}/files?${new URLSearchParams({ q: query, fields: 'files(id)', pageSize: '1', spaces: 'drive' })}`);
  const { files } = await res.json();
  if (!files?.length) return null;
  profileFileId = files[0].id;
  const data = await (await call(`${API}/files/${encodeURIComponent(profileFileId)}?alt=media`)).json();
  return { professional: String(data?.professional || '') };
}

/** Cria ou atualiza o perfil no Drive. */
export async function saveProfile(profile) {
  if (demoDrive) return demoDrive.saveProfile(profile);
  const parent = await ensureFolder();
  if (!profileFileId) await loadProfile().catch(() => null);
  const body = JSON.stringify({ application: 'Form ATM', version: 1, professional: profile.professional, updatedAt: new Date().toISOString() });
  const metadata = { name: 'Perfil do profissional.json', mimeType: 'application/json', appProperties: { [APP_KEY]: 'perfil' } };
  const isNew = !profileFileId;
  if (isNew) metadata.parents = [parent];
  const boundary = `formatm${Math.random().toString(36).slice(2)}`;
  const multipart = [`--${boundary}`, 'Content-Type: application/json; charset=UTF-8', '', JSON.stringify(metadata), `--${boundary}`, 'Content-Type: application/json; charset=UTF-8', '', body, `--${boundary}--`, ''].join('\r\n');
  const url = isNew ? `${UPLOAD}/files?uploadType=multipart&fields=id` : `${UPLOAD}/files/${encodeURIComponent(profileFileId)}?uploadType=multipart&fields=id`;
  const res = await call(url, { method: isNew ? 'POST' : 'PATCH', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body: multipart });
  profileFileId = (await res.json()).id;
}

export function resetDriveCache() {
  folderId = null;
  profileFileId = null;
}
