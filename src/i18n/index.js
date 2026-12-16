// Idiomas do Form ATM.
// - Os textos ficam em src/i18n/locales/<código>.json, um arquivo por idioma, organizados por área.
// - pt-BR vem junto com o app e é a base: chave que faltar em outro idioma cai no pt-BR.
// - Os outros idiomas só são baixados quando escolhidos.
// - As fichas no Drive guardam códigos, não textos: trocar o idioma não altera nenhuma ficha.
import ptBR from './locales/pt-BR.json' with { type: 'json' };
import { LANGUAGES, DEFAULT_LANG, matchLanguage } from './languages.js';

export { LANGUAGES, DEFAULT_LANG, matchLanguage };

const STORAGE = 'form-atm-lang';
const dictionaries = { 'pt-BR': ptBR };
let loaders = {};
try {
  // No Vite vira um mapa { './locales/en.json': () => import(...) }; nos testes (Node) não existe.
  loaders = import.meta.glob(['./locales/*.json', '!./locales/pt-BR.json'], { import: 'default' });
} catch { loaders = {}; }

let current = DEFAULT_LANG;
let dict = ptBR;
const listeners = new Set();

export const getLanguage = () => current;
export const languageInfo = (code = current) => LANGUAGES.find((l) => l.code === code) || LANGUAGES[0];
/** Idiomas que já têm arquivo de tradução (os que aparecem no seletor). */
export function availableLanguages() {
  return LANGUAGES.filter((l) => l.code === DEFAULT_LANG || loaders[`./locales/${l.code}.json`] || dictionaries[l.code]);
}

function lookup(source, key) {
  return key.split('.').reduce((v, k) => (v == null ? undefined : v[k]), source);
}

/**
 * Texto traduzido. `params` preenche {nome}; com `count`, escolhe a forma do plural
 * ({ "one": "…", "other": "…" }) pelas regras do idioma.
 */
export function t(key, params) {
  let value = lookup(dict, key);
  if (value == null) value = lookup(ptBR, key);
  if (value == null) return key;
  if (value && typeof value === 'object' && !Array.isArray(value) && params?.count != null) {
    const form = new Intl.PluralRules(current).select(params.count);
    value = value[form] ?? value.other;
  }
  if (typeof value !== 'string') return value;
  return params ? value.replace(/\{(\w+)\}/g, (m, k) => (params[k] != null ? String(params[k]) : m)) : value;
}
/** Lista traduzida (ex.: itens do questionário OBC). */
export const tl = (key) => {
  const v = t(key);
  return Array.isArray(v) ? v : [];
};

async function loadDictionary(code) {
  if (dictionaries[code]) return dictionaries[code];
  const load = loaders[`./locales/${code}.json`];
  if (!load) return null;
  dictionaries[code] = await load();
  return dictionaries[code];
}

function applyToDocument() {
  if (typeof document === 'undefined') return;
  const info = languageInfo();
  document.documentElement.lang = current;
  document.documentElement.dir = info.dir || 'ltr';
  const title = t('meta.title');
  if (title) document.title = title;
}

/** Escolhe o idioma ao abrir: o que a pessoa escolheu antes, senão o do aparelho. */
export async function initI18n() {
  let saved = null;
  try { saved = localStorage.getItem(STORAGE); } catch { /* sem armazenamento */ }
  const wanted = saved || matchLanguage(typeof navigator === 'undefined' ? [] : navigator.languages || [navigator.language], availableLanguages().map((l) => l.code));
  await setLanguage(wanted, { persist: false, silent: true });
}

export async function setLanguage(code, { persist = true, silent = false } = {}) {
  const info = LANGUAGES.find((l) => l.code === code);
  const loaded = info ? await loadDictionary(code).catch(() => null) : null;
  current = loaded ? code : DEFAULT_LANG;
  dict = loaded || ptBR;
  if (persist) { try { localStorage.setItem(STORAGE, current); } catch { /* ignora */ } }
  applyToDocument();
  if (!silent) listeners.forEach((fn) => fn(current));
  return current;
}

export function onLanguageChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// ---- formatação no padrão do idioma

/** "2026-12-16" → data curta do idioma (16/12/2026, 12/16/2026, 2026/12/16…). */
export function formatDate(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return iso || '—';
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat(current, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }).format(Date.UTC(y, m - 1, d));
}
export function formatDateTime(value) {
  return new Intl.DateTimeFormat(current, { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));
}
/** Número com a vírgula ou o ponto decimal do idioma (7,5 / 7.5). */
export function formatNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? new Intl.NumberFormat(current, { maximumFractionDigits: 2 }).format(n) : String(value);
}
