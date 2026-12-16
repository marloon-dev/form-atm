export const STORAGE_KEY = 'form-atm-draft-v1';
export const APP_NAME = 'Form ATM';

export const stages = [
  { id: 'patient', label: 'Paciente', short: 'Paciente', icon: '◌' },
  { id: 'symptoms', label: 'Sintomas', short: 'Sintomas', icon: '⌁' },
  { id: 'movement', label: 'Movimento', short: 'Movimento', icon: '↔' },
  { id: 'palpation', label: 'Palpação', short: 'Palpação', icon: '◎' },
  { id: 'painMap', label: 'Mapa da dor', short: 'Mapa da dor', icon: '⌖' },
  { id: 'habits', label: 'Hábitos orais', short: 'Hábitos', icon: '◒' },
  { id: 'review', label: 'Revisão', short: 'Revisão', icon: '✓' },
];

export const sleepItems = [
  'Aperta ou range os dentes enquanto está a dormir, com base em qualquer informação de que disponha.',
  'Dorme numa posição que exerça pressão sobre a mandíbula (por exemplo, de barriga para baixo ou de lado).',
];

export const awakeItems = [
  'Range os dentes enquanto está acordado.',
  'Aperta os dentes enquanto está acordado.',
  'Pressiona, toca ou mantém os dentes em contacto fora das refeições (contacto entre dentes superiores e inferiores).',
  'Contrai, enrijece ou tensiona os músculos, sem apertar ou encostar os dentes.',
  'Mantém ou projeta a mandíbula para a frente ou para o lado.',
  'Pressiona a língua com força contra os dentes.',
  'Coloca a língua entre os dentes.',
  'Morde, mastiga ou brinca com a língua, bochechas ou lábios.',
  'Mantém a mandíbula numa posição rígida ou tensa, como se fosse para segurar ou proteger a mandíbula.',
  'Segura entre os dentes ou morde objetos, como cabelo, cachimbo, lápis, canetas, dedos ou unhas.',
  'Masca pastilha elástica (chiclete).',
  'Toca instrumento musical que envolva o uso da boca ou mandíbula (por exemplo, instrumentos de sopro, metal ou corda).',
  'Apoia a mão na mandíbula, como se fosse colocar ou descansar o queixo na mão.',
  'Mastiga os alimentos apenas de um lado.',
  'Come entre as refeições (alimentos que requeiram mastigação).',
  'Fala prolongadamente (por exemplo, ao dar aulas, em vendas ou atendimento ao público).',
  'Canta.',
  'Boceja.',
  'Segura o telemóvel entre a cabeça e os ombros.',
];

export const palpationGroups = {
  muscles: [
    { id: 'masseter', label: 'Masseter' },
    { id: 'pterygoidMedial', label: 'Pterigoideo medial' },
    { id: 'pterygoidLateral', label: 'Pterigoideo lateral' },
  ],
  atm: [
    { id: 'atmAnteroinferior', label: 'ATM — ântero-inferior' },
    { id: 'atmPosteroinferior', label: 'ATM — póstero-inferior' },
    { id: 'atmPosterosuperior', label: 'ATM — póstero-superior' },
    { id: 'atmLateral', label: 'ATM — polo lateral' },
  ],
  accessory: [
    { id: 'suprahyoid', label: 'Supra-hióideos' },
    { id: 'ecom', label: 'ECOM' },
    { id: 'suboccipital', label: 'Suboccipitais' },
    { id: 'upperTrapezius', label: 'Trapézio superior' },
  ],
};

export const regions = [
  { id: 'templeR', label: 'Têmpora direita', x: 37, y: 23 },
  { id: 'templeL', label: 'Têmpora esquerda', x: 63, y: 23 },
  { id: 'preauricularR', label: 'Região pré-auricular direita', x: 32, y: 36 },
  { id: 'preauricularL', label: 'Região pré-auricular esquerda', x: 68, y: 36 },
  { id: 'masseterR', label: 'Masseter direito', x: 39, y: 47 },
  { id: 'masseterL', label: 'Masseter esquerdo', x: 61, y: 47 },
  { id: 'jawR', label: 'Mandíbula direita', x: 43, y: 60 },
  { id: 'jawL', label: 'Mandíbula esquerda', x: 57, y: 60 },
  { id: 'neck', label: 'Pescoço', x: 50, y: 79 },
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
  for (let number = 3; number <= 21; number += 1) awake[number] = '';
  const now = new Date().toISOString();
  return {
    version: 1,
    meta: { id: newId(), driveFileId: '', createdAt: now, updatedAt: now },
    identity: { name: '', age: '', date: new Date().toISOString().slice(0, 10), professional: '', notes: '' },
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
  return merged;
}

/** Nome legível do arquivo no Drive: "Maria da Silva — 2026-12-15.json". */
export function fileNameFor(state) {
  const name = String(state.identity.name || 'Paciente sem nome').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  const date = state.identity.date || state.meta.createdAt.slice(0, 10);
  return `${name} — ${date}.json`;
}

export const sleepFrequency = ['Nenhuma vez', '<1 noite/mês', '1–3 noites/mês', '1–3 noites/semana', '4–7 noites/semana'];
export const awakeFrequency = ['Nunca', 'Uma pequena parte do tempo', 'Alguma parte do tempo', 'A maior parte do tempo', 'Todo o tempo'];
export const openingPatterns = [
  ['straight', 'Reto'], ['corrected', 'Desvio corrigido'], ['uncorrectedRight', 'Não corrigido — direita'], ['uncorrectedLeft', 'Não corrigido — esquerda'],
];
export const painSites = ['Temporal', 'Masseter', 'ATM', 'Outro'];

/** Diagrama frontal do rosto. Na tela (interactive) todos os pontos são tocáveis; na impressão só os marcados aparecem. */
export function faceSvgMarkup(locations = [], { interactive = false } = {}) {
  const spots = regions.filter(region => interactive || locations.includes(region.id)).map(region => {
    const on = locations.includes(region.id);
    const cx = region.x * 2;
    const cy = region.y * 3.2;
    if (!interactive) return `<circle class="marker" cx="${cx}" cy="${cy}" r="6"/>`;
    return `<g class="hotspot${on ? ' is-on' : ''}" role="button" tabindex="0" aria-pressed="${on}" aria-label="${region.label}" data-choice-path="painMap.locations" data-choice-mode="multi" data-value="${region.id}"><circle class="hotspot-hit" cx="${cx}" cy="${cy}" r="15"/><circle class="hotspot-ring" cx="${cx}" cy="${cy}" r="8"/><circle class="hotspot-dot" cx="${cx}" cy="${cy}" r="5"/></g>`;
  }).join('');
  return `<svg viewBox="0 0 200 320" role="img" aria-label="Diagrama frontal do rosto e pescoço com os locais de dor"><path class="figure-outline" d="M100 18c-43 0-66 36-66 87 0 57 17 97 43 114 6 4 9 9 9 16v15h28v-15c0-7 3-12 9-16 26-17 43-57 43-114 0-51-23-87-66-87Z"/><path class="figure-line" d="M60 113h22m36 0h22M88 151c7 6 17 6 24 0m-22 32c7 4 15 4 22 0M75 206c15 9 35 9 50 0M68 138c7-5 15-5 22 0m20 0c7-5 15-5 22 0M78 234v21m44-21v21"/><path class="figure-line" d="M70 256c9 8 20 11 30 11s21-3 30-11"/>${spots}</svg>`;
}
