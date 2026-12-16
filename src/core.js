import { t, tl } from './i18n/index.js';

export const STORAGE_KEY = 'form-atm-draft-v1';
export const APP_NAME = 'Form ATM';

const STAGE_IDS = ['patient', 'symptoms', 'movement', 'palpation', 'painMap', 'habits', 'review'];
// Os rótulos são lidos na hora (get), no idioma escolhido.
export const stages = STAGE_IDS.map((id) => ({
  id,
  get label() { return t(`stages.${id}`); },
  get short() { return t(id === 'habits' ? 'stages.habitsShort' : `stages.${id}`); },
}));

// Lista OBC (DC/TMD): o texto vem do arquivo do idioma, de preferência a versão oficial validada.
export const OBC_SLEEP_COUNT = 2;
export const OBC_AWAKE_COUNT = 19;
export const obcSleep = () => tl('obc.sleep');
export const obcAwake = () => tl('obc.awake');

const palpItem = (id) => ({ id, get label() { return t(`palpation.items.${id}`); } });
export const palpationGroups = {
  muscles: [
    palpItem('masseter'),
    palpItem('pterygoidMedial'),
    palpItem('pterygoidLateral'),
  ],
  atm: [
    palpItem('atmAnteroinferior'),
    palpItem('atmPosteroinferior'),
    palpItem('atmPosterosuperior'),
    palpItem('atmLateral'),
  ],
  accessory: [
    palpItem('suprahyoid'),
    palpItem('ecom'),
    palpItem('suboccipital'),
    palpItem('upperTrapezius'),
  ],
};

const region = (id, x, y) => ({ id, x, y, get label() { return t(`regions.${id}`); } });
export const regions = [
  region('templeR', 37, 23),
  region('templeL', 63, 23),
  region('preauricularR', 32, 36),
  region('preauricularL', 68, 36),
  region('masseterR', 39, 47),
  region('masseterL', 61, 47),
  region('jawR', 43, 60),
  region('jawL', 57, 60),
  region('neck', 50, 79),
];

export function createInitialState() {
  const palpation = {};
  for (const group of Object.values(palpationGroups)) {
    for (const item of group) {
      palpation[item.id] = {
        right: { pain: '', referred: '', spread: '' },
        left: { pain: '', referred: '', spread: '' },
      };
    }
  }
  const awake = {};
  for (let number = 3; number <= 2 + OBC_AWAKE_COUNT; number += 1) awake[number] = '';
  const now = new Date().toISOString();
  return {
    version: 1,
    meta: { id: newId(), driveFileId: '', createdAt: now, updatedAt: now },
    identity: { name: '', birthDate: '', age: '', sex: '', profession: '', contact: '', contactCountry: 'PT', date: new Date().toISOString().slice(0, 10), professional: '', notes: '' },
    symptoms: {
      headache: { right: [], left: [], otherRight: '', otherLeft: '' },
      openingPattern: '',
      sounds: { openRight: [], openLeft: [], lateralRight: [], lateralLeft: [] },
      locking: { right: '', left: '' },
      notes: '',
    },
    movement: {
      toothReference: '', painFreeOpening: '', maxOpening: '', lateralRight: '', lateralLeft: '', protrusion: '',
      pain: { maxOpening: { right: [], left: [] }, lateralRight: { right: [], left: [] }, lateralLeft: { right: [], left: [] }, protrusion: { right: [], left: [] } },
    },
    palpation: { items: palpation, notes: '' },
    painMap: { locations: [], structures: [], notes: '' },
    habits: { sleep: { 1: '', 2: '' }, awake, notes: '' },
    completedStages: [],
  };
}

export function getAtPath(object, path) {
  return path.split('.').reduce((value, key) => value == null ? undefined : value[key], object);
}

export function setAtPath(object, path, value) {
  const keys = path.split('.');
  let current = object;
  for (const key of keys.slice(0, -1)) {
    if (current[key] == null || typeof current[key] !== 'object') current[key] = {};
    current = current[key];
  }
  current[keys.at(-1)] = value;
  return object;
}

function nonEmpty(value) {
  if (Array.isArray(value)) return value.length > 0;
  return value !== null && value !== undefined && String(value).trim() !== '';
}

export function getProgress(state) {
  const checks = [];
  checks.push(nonEmpty(state.identity.name), nonEmpty(state.identity.age), nonEmpty(state.identity.date));
  checks.push(nonEmpty(state.symptoms.headache.right), nonEmpty(state.symptoms.headache.left), nonEmpty(state.symptoms.openingPattern));
  checks.push(nonEmpty(state.movement.toothReference), nonEmpty(state.movement.painFreeOpening), nonEmpty(state.movement.maxOpening), nonEmpty(state.movement.lateralRight), nonEmpty(state.movement.lateralLeft), nonEmpty(state.movement.protrusion));
  for (const item of Object.values(state.palpation.items)) {
    for (const side of ['right', 'left']) for (const type of ['pain', 'referred', 'spread']) checks.push(nonEmpty(item[side][type]));
  }
  checks.push(nonEmpty(state.painMap.locations) || nonEmpty(state.painMap.structures) || nonEmpty(state.painMap.notes));
  checks.push(nonEmpty(state.habits.sleep[1]), nonEmpty(state.habits.sleep[2]));
  for (const answer of Object.values(state.habits.awake)) checks.push(nonEmpty(answer));
  const answered = checks.filter(Boolean).length;
  return { answered, total: checks.length, percent: Math.round(answered / checks.length * 100) };
}

export function stageDone(state, id) {
  switch (id) {
    case 'patient': return nonEmpty(state.identity.name) && nonEmpty(state.identity.age) && nonEmpty(state.identity.date);
    case 'symptoms': return nonEmpty(state.symptoms.headache.right) && nonEmpty(state.symptoms.headache.left) && nonEmpty(state.symptoms.openingPattern);
    case 'movement': return ['painFreeOpening','maxOpening','lateralRight','lateralLeft','protrusion'].every(key => nonEmpty(state.movement[key]));
    case 'palpation': return Object.values(state.palpation.items).some(item => ['right','left'].some(side => ['pain','referred','spread'].some(type => nonEmpty(item[side][type]))));
    case 'painMap': return nonEmpty(state.painMap.locations) || nonEmpty(state.painMap.structures) || nonEmpty(state.painMap.notes);
    case 'habits': return Object.values(state.habits.sleep).every(nonEmpty) && Object.values(state.habits.awake).every(nonEmpty);
    case 'review': return false;
    default: return false;
  }
}

export function newId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `f-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Mescla uma ficha salva (local ou do Drive) sobre o modelo vazio, sem perder campos novos. */
/** Idade em anos completos na data de referência (ambas AAAA-MM-DD). '' se não der para calcular. */
export function ageAt(birth, ref) {
  const re = /^(\d{4})-(\d{2})-(\d{2})$/;
  const b = re.exec(birth || ''); const r = re.exec(ref || '');
  if (!b || !r) return '';
  let age = Number(r[1]) - Number(b[1]);
  if (Number(r[2]) < Number(b[2]) || (r[2] === b[2] && Number(r[3]) < Number(b[3]))) age -= 1;
  return age >= 0 && age < 130 ? age : '';
}

export function normalizeState(saved) {
  const base = createInitialState();
  if (!isPlainObject(saved) || saved.version !== 1) return base;
  const merge = (target, source) => {
    for (const [key, value] of Object.entries(source)) {
      if (isPlainObject(value) && isPlainObject(target[key])) merge(target[key], value);
      else if (value !== undefined) target[key] = value;
    }
    return target;
  };
  const merged = merge(base, saved);
  if (!merged.meta.id) merged.meta.id = newId();
  // Até a 1.0.1 a ATM era uma estrutura só ("ATM (disco e cápsula)"): vira disco + cápsula do mesmo lado.
  const list = merged.painMap.structures;
  if (Array.isArray(list) && list.some((k) => /^atm_[rl]$/.test(k))) {
    merged.painMap.structures = [...new Set(list.flatMap((k) => (/^atm_[rl]$/.test(k) ? [`atmDisc_${k.slice(-1)}`, `atmCapsule_${k.slice(-1)}`] : [k])))];
  }
  return merged;
}

/** Nome legível do arquivo no Drive: "Maria da Silva — 2026-12-15.json". */
export function fileNameFor(state) {
  const name = String(state.identity.name || 'Paciente sem nome').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  const date = state.identity.date || state.meta.createdAt.slice(0, 10);
  return `${name} — ${date}.json`;
}

export const sleepScale = () => tl('obc.sleepScale');
export const awakeScale = () => tl('obc.awakeScale');
export const OPENING_PATTERNS = ['straight', 'corrected', 'uncorrectedRight', 'uncorrectedLeft'];
export const openingPatternLabel = (value) => (OPENING_PATTERNS.includes(value) ? t(`opening.${value}`) : value || '');

// Opções de múltipla escolha. O valor salvo na ficha é o texto original em português
// (fichas antigas já usam assim); na tela e na impressão aparece a tradução.
export const CHOICES = {
  Nenhum: 'none', Temporal: 'temporal', Masseter: 'masseter', ATM: 'tmj', Outro: 'other',
  Estalido: 'click', 'Crepitação': 'crepitus', 'Durante abertura': 'duringOpening', 'Durante fechamento': 'duringClosing',
};
export const choiceLabel = (value) => (CHOICES[value] ? t(`choices.${CHOICES[value]}`) : String(value));
export const choiceOptions = (values) => values.map((value) => ({ value, get label() { return choiceLabel(value); } }));
export const HEADACHE_SITES = ['Nenhum', 'Temporal', 'Masseter', 'ATM', 'Outro'];
export const SOUND_TYPES = ['Estalido', 'Crepitação'];
export const LOCKING_TYPES = ['Nenhum', 'Durante abertura', 'Durante fechamento'];
export const painSites = ['Temporal', 'Masseter', 'ATM', 'Outro'];

const escAttr = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Diagrama frontal do rosto. Na tela (interactive) todos os pontos são tocáveis; na impressão só os marcados aparecem. */
export function faceSvgMarkup(locations = [], { interactive = false } = {}) {
  const spots = regions.filter(region => interactive || locations.includes(region.id)).map(region => {
    const on = locations.includes(region.id);
    const cx = region.x * 2;
    const cy = region.y * 3.2;
    if (!interactive) return `<circle class="marker" cx="${cx}" cy="${cy}" r="6"/>`;
    return `<g class="hotspot${on ? ' is-on' : ''}" role="button" tabindex="0" aria-pressed="${on}" aria-label="${escAttr(region.label)}" data-choice-path="painMap.locations" data-choice-mode="multi" data-value="${region.id}"><circle class="hotspot-hit" cx="${cx}" cy="${cy}" r="15"/><circle class="hotspot-ring" cx="${cx}" cy="${cy}" r="8"/><circle class="hotspot-dot" cx="${cx}" cy="${cy}" r="5"/></g>`;
  }).join('');
  return `<svg viewBox="0 0 200 320" role="img" aria-label="${escAttr(t('regions.faceAria'))}"><path class="figure-outline" d="M100 18c-43 0-66 36-66 87 0 57 17 97 43 114 6 4 9 9 9 16v15h28v-15c0-7 3-12 9-16 26-17 43-57 43-114 0-51-23-87-66-87Z"/><path class="figure-line" d="M60 113h22m36 0h22M88 151c7 6 17 6 24 0m-22 32c7 4 15 4 22 0M75 206c15 9 35 9 50 0M68 138c7-5 15-5 22 0m20 0c7-5 15-5 22 0M78 234v21m44-21v21"/><path class="figure-line" d="M70 256c9 8 20 11 30 11s21-3 30-11"/>${spots}</svg>`;
}
