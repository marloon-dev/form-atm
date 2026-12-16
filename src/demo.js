// Modo demonstração — SÓ no ambiente de desenvolvimento (npm run dev, abrir com ?demo).
// Simula o login e o Google Drive dentro do navegador, para testar as telas sem configurar o Google.
import { fileNameFor, normalizeState } from './core.js';

export const isDemo = () => import.meta.env.DEV && new URLSearchParams(location.search).has('demo');

const KEY = 'form-atm-demo-drive';
const read = () => JSON.parse(localStorage.getItem(KEY) || '{}');
const write = (db) => localStorage.setItem(KEY, JSON.stringify(db));
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));

export const auth = {
  async signIn() { await wait(); return { accessToken: 'demo', expiresAt: Date.now() + 3_600_000, user: { name: 'Fisioterapeuta Demonstração', email: 'demo@formatm.app', picture: '' } }; },
  async resume() { return this.signIn(); },
  async refresh() { return { accessToken: 'demo', expiresAt: Date.now() + 3_600_000 }; },
  async signOut() {},
};

export const drive = {
  async listForms() {
    await wait();
    return Object.entries(read()).map(([fileId, f]) => ({ fileId, name: f.identity.name, date: f.identity.date, modifiedTime: f.meta.updatedAt }))
      .sort((a, b) => b.modifiedTime.localeCompare(a.modifiedTime));
  },
  async loadForm(fileId) { await wait(); const s = normalizeState(read()[fileId]); s.meta.driveFileId = fileId; return s; },
  async saveForm(state) {
    await wait(400);
    const db = read();
    const id = state.meta.driveFileId || `demo-${state.meta.id}`;
    db[id] = { ...state, meta: { ...state.meta, driveFileId: undefined, updatedAt: new Date().toISOString(), fileName: fileNameFor(state) } };
    write(db);
    return id;
  },
  async trashForm(fileId) { const db = read(); delete db[fileId]; write(db); },
  async loadProfile() { await wait(); const p = localStorage.getItem(`${KEY}:perfil`); return p ? JSON.parse(p) : null; },
  async saveProfile(profile) { await wait(); localStorage.setItem(`${KEY}:perfil`, JSON.stringify(profile)); },
};
