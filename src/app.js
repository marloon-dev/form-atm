import {
  APP_NAME, STORAGE_KEY, stages, sleepItems, awakeItems, palpationGroups, regions,
  sleepFrequency, awakeFrequency, openingPatterns, painSites, faceSvgMarkup,
  createInitialState, normalizeState, getAtPath, setAtPath, getProgress, stageDone,
} from './core.js';
import * as auth from './auth/index.js';
import * as drive from './drive.js';
import { printForm } from './print.js';
import { icon, brandMark, googleLogo } from './ui/icons.js';
import { confirmDialog, sheet } from './ui/dialog.js';
import { STRUCTURES_3D, structureLabel, ANATOMY_CREDIT } from './anatomy/structures.js';
import { VIEWS_2D } from './anatomy/views.js';
import { imageUrl as atlasImageUrl } from './anatomy/flat.js';

const app = document.querySelector('#app');
let view = 'boot'; // boot | login | list | form
let user = null;
let state = createInitialState();
let currentStage = 0;
let forms = null; // lista de fichas do Drive (null = ainda não carregada)
let listError = '';
let listQuery = '';
let busy = '';
let profile = null; // { professional } — nome que preenche "Profissional responsável"
let profileFirstTime = false;
let profilePending = false; // perfil ainda não foi para o Drive (ex.: sem internet)
let syncStatus = 'idle'; // idle | dirty | saving | saved | offline | error
let saving = null; // salvamento em andamento (evita criar o mesmo arquivo duas vezes)
let saveAgain = false;
let toastTimer;
let saveTimer;
let driveTimer;

const draftKey = () => `${STORAGE_KEY}:${user?.email || 'anon'}`;
const profileKey = () => `form-atm-profile-v1:${user?.email || 'anon'}`;
/** Ficha nova já com o nome do profissional. */
function freshState() {
  const s = createInitialState();
  if (profile?.professional) s.identity.professional = profile.professional;
  return s;
}

function loadDraft() {
  try {
    const saved = JSON.parse(localStorage.getItem(draftKey()));
    if (saved?.version === 1) return normalizeState(saved);
  } catch (error) {
    console.warn('Não foi possível ler o rascunho local.', error);
  }
  return null;
}
function writeDraft() {
  state.meta.updatedAt = new Date().toISOString();
  localStorage.setItem(draftKey(), JSON.stringify(state));
}
function setSync(status) {
  syncStatus = status;
  document.querySelectorAll('.sync').forEach((el) => {
    el.dataset.sync = status;
    el.innerHTML = `${icon(SYNC_ICON[status] || 'cloud')}<span class="sync-text">${safe(syncText())}</span>`;
  });
}
function syncText() {
  return {
    idle: state.meta.driveFileId ? 'Salvo no Google Drive' : 'Ainda não salvo no Drive',
    dirty: 'Alterações não salvas…',
    saving: 'Salvando no Drive…',
    saved: 'Salvo no Google Drive',
    offline: 'Sem conexão — salvo neste dispositivo',
    error: 'Falha ao salvar no Drive',
  }[syncStatus];
}
/** Salva o rascunho no aparelho na hora e no Google Drive alguns segundos depois. */
function persist(show = false) {
  try {
    writeDraft();
  } catch {
    if (show) showToast('Não foi possível salvar neste dispositivo');
  }
  updateProgress();
  clearTimeout(driveTimer);
  if (show) { syncToDrive(true); return; }
  setSync('dirty');
  driveTimer = setTimeout(() => syncToDrive(false), 2500);
}
async function syncToDrive(show) {
  clearTimeout(driveTimer);
  if (saving) { saveAgain = true; return saving; }
  if (!String(state.identity.name).trim()) {
    setSync('dirty');
    if (show) showToast('Preencha o nome do paciente para salvar no Drive');
    return;
  }
  if (!navigator.onLine) {
    setSync('offline');
    if (show) showToast('Sem conexão. A ficha fica neste dispositivo e vai para o Drive quando a internet voltar.');
    return;
  }
  const snapshot = state;
  const body = JSON.parse(JSON.stringify(snapshot));
  setSync('saving');
  saving = (async () => {
    try {
      const fileId = await drive.saveForm(body);
      snapshot.meta.driveFileId = fileId;
      if (snapshot === state) { writeDraft(); setSync(saveAgain ? 'dirty' : 'saved'); }
      forms = null; // a lista será recarregada
      if (show) showToast('Ficha salva no Google Drive');
    } catch (error) {
      console.error(error);
      if (snapshot === state) setSync(navigator.onLine ? 'error' : 'offline');
      if (show) showToast(friendlyError(error));
    }
  })();
  await saving;
  saving = null;
  if (saveAgain) { saveAgain = false; await syncToDrive(false); }
}
function friendlyError(error) {
  const msg = String(error?.message || error);
  if (msg === 'config-missing') return 'Login do Google ainda não configurado neste app (falta o ID do cliente OAuth).';
  if (msg === 'drive-denied') return 'É preciso permitir o acesso ao Google Drive para salvar as fichas.';
  if (msg === 'cancelled' || /cancel/i.test(msg)) return 'Login cancelado.';
  if (msg === 'not-signed-in') return 'Sua sessão expirou. Entre de novo com o Google.';
  if (error?.status === 403) return 'O Google Drive recusou o acesso. Entre de novo e permita o acesso ao Drive.';
  return msg.length > 140 ? 'Não foi possível falar com o Google Drive. Tente de novo.' : msg;
}
function safe(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
}
const SIDE = { right: 'Lado direito', left: 'Lado esquerdo' };
const sideLabel = (side) => `<span class="side-tag side-tag--${side}"><span class="side-dot"></span>${SIDE[side]}</span>`;

// ---------- componentes de formulário ----------
function field(path, label, { type = 'text', placeholder = '', span = 6, help = '', min, step, inputmode = '', autocomplete = 'off', required = false, suffix = '' } = {}) {
  const value = getAtPath(state, path) ?? '';
  const id = `f-${path.replace(/\./g, '-')}`;
  const helpId = help ? `${id}-help` : '';
  const attrs = [
    min !== undefined ? `min="${min}"` : '', step ? `step="${step}"` : '', inputmode ? `inputmode="${inputmode}"` : '',
    `autocomplete="${autocomplete}"`, helpId ? `aria-describedby="${helpId}"` : '', required ? 'aria-required="true"' : '',
  ].filter(Boolean).join(' ');
  const control = type === 'textarea'
    ? `<textarea class="input textarea" id="${id}" data-model="${safe(path)}" placeholder="${safe(placeholder)}" rows="3" ${attrs}>${safe(value)}</textarea>`
    : `<input class="input" id="${id}" data-model="${safe(path)}" type="${type}" value="${safe(value)}" placeholder="${safe(placeholder)}" ${attrs}>`;
  return `<div class="field" style="--span:${span}"><label class="label" for="${id}">${safe(label)}${required ? '<span class="req" aria-hidden="true">*</span>' : ''}</label>${suffix ? `<div class="input-group">${control}<span class="input-suffix">${safe(suffix)}</span></div>` : control}${help ? `<p class="help" id="${helpId}">${safe(help)}</p>` : ''}</div>`;
}
function chips(path, options, mode = 'multi', label = 'Opções') {
  const value = getAtPath(state, path);
  const selected = mode === 'multi' ? (Array.isArray(value) ? value : []) : [value].filter(Boolean);
  return `<div class="chips" role="group" aria-label="${safe(label)}">${options.map(option => {
    const val = typeof option === 'string' ? option : option.value;
    const text = typeof option === 'string' ? option : option.label;
    const on = selected.includes(val);
    return `<button type="button" class="chip${on ? ' is-on' : ''}" data-choice-path="${safe(path)}" data-choice-mode="${mode}" data-value="${safe(val)}" aria-pressed="${on}">${mode === 'multi' ? `<span class="chip-box" aria-hidden="true">${icon('check')}</span>` : `<span class="chip-radio" aria-hidden="true"></span>`}${safe(text)}</button>`;
  }).join('')}</div>`;
}
function section(title, hint = '', extra = '') {
  return `<div class="section-head"><h3 class="section-title">${safe(title)}</h3>${hint ? `<span class="section-hint">${safe(hint)}</span>` : ''}${extra}</div>`;
}
function stageHeader(title, subtitle) {
  return `<header class="stage-header"><span class="stage-kicker">Etapa ${currentStage + 1} de ${stages.length}</span><h2 class="stage-title" id="stage-title" tabindex="-1">${safe(title)}</h2><p class="stage-sub">${safe(subtitle)}</p></header>`;
}
function callout(html, kind = 'info') {
  return `<div class="callout callout--${kind}">${icon(kind === 'warn' ? 'alert' : kind === 'drive' ? 'drive' : 'info')}<div>${html}</div></div>`;
}

// ---------- etapas da ficha ----------
function stagePatient() {
  return `${stageHeader('Identificação do atendimento', 'Dados básicos da pessoa atendida e da avaliação.')}
    <div class="grid">
      ${field('identity.name', 'Nome do paciente', { span: 8, placeholder: 'Ex.: Maria da Silva', required: true, help: 'Obrigatório para salvar no Google Drive.' })}
      ${field('identity.age', 'Idade', { type: 'number', span: 4, min: 0, step: 1, inputmode: 'numeric', placeholder: 'Anos', suffix: 'anos' })}
      ${field('identity.date', 'Data da avaliação', { type: 'date', span: 4 })}
      ${field('identity.professional', 'Profissional responsável', { span: 8, placeholder: 'Nome e registro profissional (ex.: CREFITO)', autocomplete: 'name' })}
      ${field('identity.notes', 'Anotações iniciais', { type: 'textarea', span: 12, placeholder: 'Motivo da avaliação, encaminhamento ou contexto relevante…' })}
    </div>
    ${callout('<strong>Salvamento automático no seu Google Drive.</strong> Cada ficha vira um arquivo na pasta “Form ATM”. O app não tem servidor próprio e não guarda cópias em outro lugar.', 'drive')}`;
}
function stageSymptoms() {
  const sideCard = (side, inner) => `<article class="side-card side-card--${side}">${sideLabel(side)}${inner}</article>`;
  return `${stageHeader('Sintomas e padrão mandibular', 'Cefaleia, trajetória de abertura, ruídos e travamentos, por lado.')}
    ${section('Local da cefaleia', 'Últimos 30 dias · marque todos os que se aplicam')}
    <div class="pair">${['right', 'left'].map(side => sideCard(side, `${chips(`symptoms.headache.${side}`, ['Nenhum', 'Temporal', 'Masseter', 'ATM', 'Outro'], 'multi', `Cefaleia, ${SIDE[side]}`)}${field(`symptoms.headache.other${side === 'right' ? 'Right' : 'Left'}`, 'Outro local (especifique)', { span: 12, placeholder: 'Região ou observação' })}`)).join('')}</div>
    ${section('Padrão de abertura e fechamento', 'Escolha um')}
    <div class="panel">${chips('symptoms.openingPattern', openingPatterns.map(([value, label]) => ({ value, label })), 'single', 'Padrão de abertura e fechamento')}</div>
    ${section('Ruídos articulares', 'Marque todos os que se aplicam')}
    <div class="pair">${['right', 'left'].map(side => sideCard(side, `<p class="mini-label">Na abertura e fechamento</p>${chips(`symptoms.sounds.open${side === 'right' ? 'Right' : 'Left'}`, ['Estalido', 'Crepitação'], 'multi', `Ruídos na abertura, ${SIDE[side]}`)}<p class="mini-label">Na lateralidade</p>${chips(`symptoms.sounds.lateral${side === 'right' ? 'Right' : 'Left'}`, ['Estalido', 'Crepitação'], 'multi', `Ruídos na lateralidade, ${SIDE[side]}`)}`)).join('')}</div>
    ${section('Travamento articular')}
    <div class="pair">${['right', 'left'].map(side => sideCard(side, chips(`symptoms.locking.${side}`, ['Nenhum', 'Durante abertura', 'Durante fechamento'], 'multi', `Travamento, ${SIDE[side]}`))).join('')}</div>
    <div class="grid">${field('symptoms.notes', 'Observações sobre sintomas', { type: 'textarea', span: 12, placeholder: 'Frequência, duração ou contexto relatado…' })}</div>`;
}
const movements = [
  { key: 'painFreeOpening', title: 'Abertura sem dor', help: 'Maior abertura realizada sem dor.' },
  { key: 'maxOpening', title: 'Abertura máxima', pain: true },
  { key: 'lateralRight', title: 'Lateralidade direita', pain: true },
  { key: 'lateralLeft', title: 'Lateralidade esquerda', pain: true },
  { key: 'protrusion', title: 'Protrusão', pain: true },
];
function measureCard({ key, title, help, pain }) {
  const id = `f-movement-${key}`;
  return `<article class="measure">
    <label class="measure-title" for="${id}">${safe(title)}</label>
    <div class="input-group input-group--measure"><input class="input input--measure" id="${id}" type="number" min="0" step="0.5" inputmode="decimal" data-model="movement.${key}" value="${safe(state.movement[key])}" placeholder="0"><span class="input-suffix">mm</span></div>
    ${help ? `<p class="help">${safe(help)}</p>` : ''}
    ${pain ? `<div class="measure-pain"><p class="mini-label">Dor relatada</p>${['right', 'left'].map(side => `<div class="measure-side">${sideLabel(side)}${chips(`movement.pain.${key}.${side}`, painSites, 'multi', `Dor em ${title}, ${SIDE[side]}`)}</div>`).join('')}</div>` : ''}
  </article>`;
}
function stageMovement() {
  return `${stageHeader('Movimentos mandibulares', 'Medidas em milímetros e locais de dor durante cada movimento.')}
    ${section('Dente de referência')}
    <div class="panel">${chips('movement.toothReference', ['11', '21'], 'single', 'Dente de referência')}</div>
    ${section('Abertura')}
    <div class="measures">${movements.slice(0, 2).map(measureCard).join('')}</div>
    ${section('Lateralidade e protrusão')}
    <div class="measures measures--3">${movements.slice(2).map(measureCard).join('')}</div>
    ${callout('Valores decimais são aceitos (ex.: 7,5). O app registra as medidas; não calcula diagnóstico nem interpreta resultados.')}`;
}
const METRICS = [['pain', 'Dor'], ['referred', 'Dor referida'], ['spread', 'Espalhamento']];
function yesNo(path, label) {
  const v = getAtPath(state, path) || '';
  return `<div class="yn" role="group" aria-label="${safe(label)}">${[['N', 'Não'], ['S', 'Sim']].map(([val, text]) => `<button type="button" class="yn-btn${v === val ? ' is-on' : ''} yn-btn--${val}" data-choice-path="${path}" data-choice-mode="single" data-value="${val}" aria-pressed="${v === val}">${text}</button>`).join('')}</div>`;
}
function palpationGroup(key, title, items) {
  const answered = items.reduce((n, item) => n + ['right', 'left'].reduce((m, side) => m + METRICS.filter(([k]) => state.palpation.items[item.id][side][k]).length, 0), 0);
  const total = items.length * 6;
  return `${section(title, `${answered} de ${total} respondidas`, `<button type="button" class="btn btn-ghost btn-sm" data-action="fill-no" data-group="${key}">Marcar restantes como “Não”</button>`)}
    <div class="palp">
      <div class="palp-head" aria-hidden="true"><span></span>${['right', 'left'].map(side => `<span class="palp-head-side">${sideLabel(side)}<span class="palp-head-metrics">${METRICS.map(([, m]) => `<span>${m}</span>`).join('')}</span></span>`).join('')}</div>
      ${items.map(item => `<div class="palp-item" role="group" aria-labelledby="pn-${item.id}"><p class="palp-name" id="pn-${item.id}">${safe(item.label)}</p>${['right', 'left'].map(side => `<div class="palp-side palp-side--${side}"><span class="palp-side-label">${sideLabel(side)}</span>${METRICS.map(([metric, mLabel]) => `<div class="palp-metric"><span class="palp-metric-label">${mLabel}</span>${yesNo(`palpation.items.${item.id}.${side}.${metric}`, `${item.label}, ${SIDE[side]}, ${mLabel}`)}</div>`).join('')}</div>`).join('')}</div>`).join('')}
    </div>`;
}
function stagePalpation() {
  return `${stageHeader('Palpação', 'Para cada estrutura, registre dor, dor referida e espalhamento em cada lado.')}
    ${palpationGroup('muscles', 'Músculos mastigatórios', palpationGroups.muscles)}
    ${palpationGroup('atm', 'ATM', palpationGroups.atm)}
    ${palpationGroup('accessory', 'Regiões acessórias', palpationGroups.accessory)}
    <div class="grid">${field('palpation.notes', 'Observações da palpação', { type: 'textarea', span: 12, placeholder: 'Achados relevantes ou observações…' })}</div>`;
}
let painMapMode = localStorage.getItem('form-atm-painmap-mode') || '2d';
let atlasView = localStorage.getItem('form-atm-atlas-view') || 'front';
let atlasHover = null;
const viewerLayers = { bone: true, muscle: true };
let viewer = null;
function stagePainMap() {
  const tabs = [['2d', 'Ilustração'], ['3d', 'Cabeça 3D']];
  const marked = state.painMap.structures || [];
  const intro = painMapMode === '3d' ? 'Gire a cabeça e toque nos músculos para marcar onde dói.' : 'Toque nos músculos para marcar onde dói. Troque a vista para ver os lados e as estruturas profundas.';
  return `${stageHeader('Mapa da dor', intro)}
    <div class="seg-tabs" role="tablist" aria-label="Tipo de mapa">${tabs.map(([id, label]) => `<button type="button" role="tab" class="seg-tab${painMapMode === id ? ' is-on' : ''}" aria-selected="${painMapMode === id}" data-action="painmap-mode" data-mode="${id}">${label}</button>`).join('')}</div>
    ${painMapMode === '3d' ? painMap3d() : painMap2d()}
    ${legacyLocations()}
    ${structList(marked)}
    <div class="grid">${field('painMap.notes', 'Observações e trajetos', { type: 'textarea', span: 12, placeholder: 'Ex.: ponto doloroso pré-auricular que irradia para a têmpora…' })}</div>
    <p class="fineprint">${safe(ANATOMY_CREDIT)} Ilustração de referência de um adulto; não representa a anatomia do paciente.</p>`;
}
function painMap2d() {
  const current = VIEWS_2D.find((v) => v.id === atlasView) || VIEWS_2D[0];
  return `<div class="atlas">
      <div class="atlas-stage">
        <canvas class="atlas-canvas" id="atlas-canvas" role="img" aria-label="Ilustração anatômica, vista ${safe(current.label.toLowerCase())}. Use a lista de estruturas abaixo para marcar pelo teclado."></canvas>
        <div class="atlas-pins" id="atlas-pins" aria-hidden="true"></div>
        <div class="viewer-tip" id="atlas-tip" hidden></div>
        <div class="atlas-caption"><strong>${safe(current.label)}</strong>${current.hint ? `<span>${safe(current.hint)}</span>` : ''}</div>
      </div>
      <div class="atlas-views" role="tablist" aria-label="Vistas">${VIEWS_2D.map((v) => `<button type="button" role="tab" class="atlas-thumb${v.id === current.id ? ' is-on' : ''}" aria-selected="${v.id === current.id}" data-action="atlas-view" data-view="${v.id}"><img src="${atlasImageUrl(v.id)}" alt="" loading="lazy" decoding="async"><span class="atlas-thumb-label">${safe(v.label)}</span><span class="count" data-view-count="${v.id}" hidden></span></button>`).join('')}</div>
    </div>`;
}
function legacyLocations() {
  const locs = state.painMap.locations || [];
  if (!locs.length) return '';
  return `<div class="callout callout--info">${icon('info')}<div><strong>Locais marcados no mapa antigo do rosto</strong><p>${safe(locs.map((id) => regions.find((r) => r.id === id)?.label || id).join(', '))}</p><button type="button" class="btn btn-ghost btn-sm" data-action="clear-legacy">Remover estes locais</button></div></div>`;
}
function structList(marked) {
  return `${section('Estruturas marcadas', marked.length ? `${marked.length} marcada(s)` : 'Toque na ilustração ou use a lista')}
    <div class="struct-list">${STRUCTURES_3D.map(({ group, label }) => `<div class="struct"><span class="struct-name">${safe(label)}</span><div class="struct-sides">${[['r', 'Direito'], ['l', 'Esquerdo']].map(([side, sl]) => {
      const key = `${group}_${side}`;
      const on = marked.includes(key);
      return `<button type="button" class="struct-btn struct-btn--${side}${on ? ' is-on' : ''}" data-action="toggle-structure" data-key="${key}" aria-pressed="${on}" aria-label="${safe(label)}, lado ${sl.toLowerCase()}">${sl}</button>`;
    }).join('')}</div></div>`).join('')}</div>`;
}
function painMap3d() {
  const views = [['front', 'Frente'], ['right', 'Direita'], ['left', 'Esquerda'], ['back', 'Trás']];
  return `<div class="viewer-wrap">
      <div class="viewer" id="viewer3d" tabindex="0" role="group" aria-label="Modelo 3D da cabeça e pescoço. Setas giram, mais e menos aproximam. Use a lista de estruturas abaixo para marcar.">
        <div class="viewer-loading" id="viewer-loading"><span class="spinner"></span><span>Carregando modelo 3D…</span></div>
        <div class="viewer-tip" id="viewer-tip" hidden></div>
        <div class="viewer-layers" role="group" aria-label="Camadas">
          <button type="button" class="layer-btn${viewerLayers.bone ? ' is-on' : ''}" data-action="layer" data-layer="bone" aria-pressed="${viewerLayers.bone}">Ossos</button>
          <button type="button" class="layer-btn${viewerLayers.muscle ? ' is-on' : ''}" data-action="layer" data-layer="muscle" aria-pressed="${viewerLayers.muscle}">Músculos</button>
        </div>
        <div class="viewer-zoom"><button type="button" class="vbtn" data-action="zoom" data-dir="in" aria-label="Aproximar">${icon('plus')}</button><button type="button" class="vbtn" data-action="zoom" data-dir="out" aria-label="Afastar"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 12h14"/></svg></button></div>
        <div class="viewer-bar">
          <button type="button" class="vbtn" data-action="rotate" data-dir="-1" aria-label="Girar para a esquerda">${icon('back')}</button>
          <div class="viewer-views" role="group" aria-label="Vistas">${views.map(([id, label]) => `<button type="button" class="view-btn" data-action="view" data-view="${id}">${label}</button>`).join('')}</div>
          <button type="button" class="vbtn" data-action="rotate" data-dir="1" aria-label="Girar para a direita">${icon('next')}</button>
        </div>
      </div>
      <p class="help viewer-help">Arraste para girar 360° · pinça ou roda do mouse para aproximar · toque num músculo ou na ATM para marcar.</p>
    </div>`;
}
function likert(kind, items, start, scale) {
  const answers = state.habits[kind];
  const done = items.filter((_, i) => answers[start + i] !== '' && answers[start + i] != null).length;
  return `${section(kind === 'sleep' ? 'Durante o sono' : 'Durante a vigília (acordado)', `${done} de ${items.length} respondidas`)}
    <div class="likert" style="--cols:${scale.length}">
      <div class="likert-head" aria-hidden="true"><span>Atividade</span>${scale.map(s => `<span>${safe(s)}</span>`).join('')}</div>
      ${items.map((text, i) => {
        const n = start + i;
        const path = `habits.${kind}.${n}`;
        const v = answers[n] ?? '';
        return `<div class="likert-row${v !== '' ? ' is-answered' : ''}" role="radiogroup" aria-labelledby="lq-${kind}-${n}"><p class="likert-q" id="lq-${kind}-${n}"><span class="likert-num">${n}</span><span>${safe(text)}</span></p><div class="likert-opts">${scale.map((label, idx) => `<label class="likert-opt"><input type="radio" id="h-${kind}-${n}-${idx}" name="${path}" data-model="${path}" value="${idx}" ${v === String(idx) ? 'checked' : ''}><span class="likert-dot" aria-hidden="true"></span><span class="likert-label">${safe(label)}</span></label>`).join('')}</div></div>`;
      }).join('')}
    </div>`;
}
function stageHabits() {
  return `${stageHeader('Hábitos orais parafuncionais', 'Lista OBC: com que frequência cada atividade aconteceu no último mês.')}
    ${callout('<strong>Uma resposta por item.</strong> Escolha a frequência mais próxima do que a pessoa relata.')}
    ${likert('sleep', sleepItems, 1, sleepFrequency)}
    ${likert('awake', awakeItems, 3, awakeFrequency)}
    <div class="grid">${field('habits.notes', 'Observações sobre os hábitos', { type: 'textarea', span: 12, placeholder: 'Contexto ou comentário opcional…' })}</div>`;
}
function formatValue(value) {
  if (value == null || value === '') return '—';
  if (Array.isArray(value)) return value.length ? value.join(', ') : '—';
  return String(value);
}
const mm = (v) => (v === '' || v == null ? '—' : `${String(v).replace('.', ',')} mm`);
function summary(title, stageIndex, rows) {
  const done = stageDone(state, stages[stageIndex].id);
  return `<article class="summary"><header class="summary-head"><h3>${safe(title)}</h3><span class="badge ${done ? 'badge--ok' : 'badge--muted'}">${done ? 'Completo' : 'Incompleto'}</span><button type="button" class="btn btn-ghost btn-sm" data-stage="${stageIndex}" aria-label="Editar ${safe(title)}">${icon('edit')}<span>Editar</span></button></header><dl class="summary-list">${rows.map(([k, v]) => `<div><dt>${safe(k)}</dt><dd>${safe(formatValue(v))}</dd></div>`).join('')}</dl></article>`;
}
function stageReview() {
  const p = getProgress(state);
  const sleepDone = Object.values(state.habits.sleep).filter(Boolean).length;
  const awakeDone = Object.values(state.habits.awake).filter(Boolean).length;
  const palpCount = Object.values(state.palpation.items).reduce((sum, item) => sum + ['right', 'left'].reduce((s, side) => s + METRICS.filter(([m]) => item[side][m]).length, 0), 0);
  const pattern = openingPatterns.find(([v]) => v === state.symptoms.openingPattern)?.[1] || '';
  const pending = stages.slice(0, -1).map((s, i) => [s, i]).filter(([s]) => !stageDone(state, s.id));
  return `${stageHeader('Revisão', 'Confira a ficha antes de imprimir para o fichário.')}
    <div class="review-top">
      <div class="ring" style="--p:${p.percent}" role="img" aria-label="${p.percent}% preenchido"><span>${p.percent}%</span></div>
      <div><p class="review-title">${pending.length ? `${pending.length} etapa(s) incompleta(s)` : 'Todas as etapas preenchidas'}</p><p class="help">${p.answered} de ${p.total} campos respondidos. Etapas incompletas não impedem a impressão.</p>
      ${pending.length ? `<div class="chips chips--compact">${pending.map(([s, i]) => `<button type="button" class="chip chip--link" data-stage="${i}">${safe(s.label)} ${icon('next')}</button>`).join('')}</div>` : ''}</div>
    </div>
    <div class="summaries">
      ${summary('Paciente', 0, [['Nome', state.identity.name], ['Idade', state.identity.age ? `${state.identity.age} anos` : ''], ['Data', brDate(state.identity.date)], ['Profissional', state.identity.professional]])}
      ${summary('Sintomas', 1, [['Cefaleia — direito', state.symptoms.headache.right], ['Cefaleia — esquerdo', state.symptoms.headache.left], ['Padrão de abertura', pattern]])}
      ${summary('Movimentos', 2, [['Abertura sem dor', mm(state.movement.painFreeOpening)], ['Abertura máxima', mm(state.movement.maxOpening)], ['Lateralidade D / E', `${mm(state.movement.lateralRight)} / ${mm(state.movement.lateralLeft)}`], ['Protrusão', mm(state.movement.protrusion)]])}
      ${summary('Palpação', 3, [['Respostas', `${palpCount} de 66`], ['Observações', state.palpation.notes]])}
      ${summary('Mapa da dor', 4, [['Estruturas com dor', (state.painMap.structures || []).map(structureLabel)], ...(state.painMap.locations.length ? [['Locais no rosto (mapa antigo)', state.painMap.locations.map(id => regions.find(r => r.id === id)?.label || id)]] : []), ['Observações', state.painMap.notes]])}
      ${summary('Hábitos orais', 5, [['Durante o sono', `${sleepDone} de 2`], ['Durante a vigília', `${awakeDone} de 19`]])}
    </div>
    <div class="review-actions">
      <button class="btn btn-primary btn-lg" data-action="print">${icon('print')}<span>Imprimir ficha</span></button>
      <button class="btn btn-secondary btn-lg" data-action="save">${icon('cloud')}<span>Salvar no Drive</span></button>
      <button class="btn btn-ghost" data-action="export">${icon('download')}<span>Exportar JSON</span></button>
      <button class="btn btn-ghost btn-danger-text" data-action="delete">${icon('trash')}<span>Excluir ficha</span></button>
    </div>
    <p class="fineprint">O Form ATM organiza o registro da avaliação; não faz diagnóstico nem substitui o julgamento profissional. Excluir envia a ficha para a lixeira do Google Drive, onde ela pode ser recuperada por 30 dias.</p>`;
}
const stageViews = [stagePatient, stageSymptoms, stageMovement, stagePalpation, stagePainMap, stageHabits, stageReview];

// ---------- estrutura do app ----------
function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || 'F') + (parts.length > 1 ? parts.at(-1)[0] : '')).toUpperCase();
}
function brDate(iso) {
  return /^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? iso.split('-').reverse().join('/') : (iso || '—');
}
function avatar(person, cls = '') {
  return person?.picture
    ? `<img class="avatar ${cls}" src="${safe(person.picture)}" alt="" referrerpolicy="no-referrer">`
    : `<span class="avatar ${cls}" aria-hidden="true">${safe(initials(person?.name))}</span>`;
}
const SYNC_ICON = { idle: 'cloud', dirty: 'cloud', saving: 'refresh', saved: 'cloudCheck', offline: 'cloudOff', error: 'alert' };
function syncPill() {
  return `<span class="sync" data-sync="${syncStatus}" role="status">${icon(SYNC_ICON[syncStatus] || 'cloud')}<span class="sync-text">${safe(syncText())}</span></span>`;
}
function navItems() {
  return [
    { action: 'focus-assessment', icon: 'clipboard', label: 'Ficha atual', active: view === 'form' },
    { action: 'show-list', icon: 'users', label: 'Pacientes', active: view === 'list' },
    { action: 'new-form', icon: 'plus', label: 'Nova ficha', active: false },
  ];
}
function sidebar() {
  return `<aside class="sidebar" aria-label="Menu">
    <div class="sidebar-brand">${brandMark()}<div class="brand-text"><span class="brand-name">${APP_NAME}</span><span class="brand-sub">saúde orofacial</span></div></div>
    <nav class="sidenav" aria-label="Navegação principal">${navItems().map(n => `<button type="button" class="sidenav-item${n.active ? ' is-active' : ''}" data-action="${n.action}" ${n.active ? 'aria-current="page"' : ''} title="${n.label}">${icon(n.icon)}<span class="sidenav-label">${n.label}</span></button>`).join('')}</nav>
    <div class="sidebar-spacer"></div>
    <div class="drive-card">${icon('drive')}<div><strong>Google Drive</strong><span>Fichas na pasta “Form ATM”. O app só acessa os arquivos que ele criou.</span></div></div>
    <button type="button" class="account" data-action="account" title="Conta">${avatar(user)}<span class="account-text"><span class="account-name">${safe(user?.name || 'Conta Google')}</span><span class="account-email">${safe(user?.email || '')}</span></span>${icon('chevronDown', 'account-chevron')}</button>
  </aside>`;
}
function appbar(title) {
  return `<header class="appbar">${brandMark('brand-mark--sm')}<span class="appbar-title">${safe(title)}</span>${view === 'form' ? syncPill() : ''}<button type="button" class="appbar-account" data-action="account" aria-label="Conta e sair">${avatar(user, 'avatar--sm')}</button></header>`;
}
function tabbar() {
  return `<nav class="tabbar" aria-label="Navegação principal">${navItems().map(n => `<button type="button" class="tab${n.active ? ' is-active' : ''}" data-action="${n.action}" ${n.active ? 'aria-current="page"' : ''}>${icon(n.icon)}<span>${n.label}</span></button>`).join('')}<button type="button" class="tab" data-action="account">${icon('user')}<span>Conta</span></button></nav>`;
}

function renderLogin() {
  const last = auth.lastUser();
  app.innerHTML = `<div class="login">
    <section class="login-hero" aria-hidden="true">
      <div class="login-hero-brand">${brandMark('brand-mark--lg')}<span>${APP_NAME}</span></div>
      <p class="login-hero-title">A ficha de avaliação da ATM, organizada do primeiro contato ao fichário.</p>
      <ul class="login-steps"><li><span>1</span>Preencha por etapas, no tablet, celular ou computador</li><li><span>2</span>Salvo automaticamente no seu Google Drive</li><li><span>3</span>Imprima em A4 com campos de assinatura</li></ul>
    </section>
    <main class="login-main" id="main">
      <div class="login-card">
        <div class="login-brand">${brandMark()}<div class="brand-text"><span class="brand-name">${APP_NAME}</span><span class="brand-sub">saúde orofacial</span></div></div>
        <h1>${last ? `Bem-vinda de volta${last.name ? `, ${safe(last.name.split(' ')[0])}` : ''}` : 'Entrar no Form ATM'}</h1>
        <p class="lede">Use sua conta Google. As fichas ficam no seu Google Drive.</p>
        <button class="btn btn-google btn-lg btn-block" data-action="sign-in" ${busy ? 'disabled aria-busy="true"' : ''}>${busy ? '<span class="spinner" aria-hidden="true"></span>' : googleLogo()}<span>${busy ? safe(busy) : last ? `Continuar como ${safe(last.email || last.name)}` : 'Entrar com Google'}</span></button>
        ${last ? '<button class="btn btn-ghost btn-block" data-action="switch-account">Usar outra conta</button>' : ''}
        <ul class="assurances">
          <li>${icon('lock')}<span><strong>Seus dados ficam só no seu Drive.</strong> O app não tem servidor e não guarda cópias.</span></li>
          <li>${icon('drive')}<span>Acesso apenas aos arquivos que o próprio app cria — o resto do seu Drive não é visto.</span></li>
        </ul>
        <p class="login-legal"><a href="./privacidade.html" target="_blank" rel="noopener">Política de privacidade</a></p>
      </div>
    </main>
  </div><div id="toast-root" class="toast-root" role="status" aria-live="polite"></div>`;
}

function renderProfile() {
  const first = profileFirstTime;
  const suggestion = profile?.professional || user?.name || '';
  app.innerHTML = `<div class="login login--single">
    <main class="login-main" id="main">
      <form class="login-card" id="profile-form" novalidate>
        <div class="login-brand">${brandMark()}<div class="brand-text"><span class="brand-name">${APP_NAME}</span><span class="brand-sub">saúde orofacial</span></div></div>
        <h1>${first ? 'Como seu nome deve aparecer nas fichas?' : 'Nome nas fichas'}</h1>
        <p class="lede">Ele preenche automaticamente o campo <strong>Profissional responsável</strong> em todas as fichas novas.</p>
        <div class="field"><label class="label" for="profile-name">Nome completo<span class="req" aria-hidden="true">*</span></label>
          <input class="input" id="profile-name" name="professional" type="text" autocomplete="name" autocapitalize="words" value="${safe(suggestion)}" placeholder="Ex.: Dra. Ana Paula Souza" aria-required="true" aria-describedby="profile-help">
          <p class="help" id="profile-help">Use o nome como deve sair na impressão, com título se quiser (ex.: Dra., Ft.).</p>
          <p class="field-error" id="profile-error" role="alert" hidden>Digite seu nome completo.</p></div>
        <button class="btn btn-primary btn-lg btn-block" type="submit" ${busy ? 'disabled aria-busy="true"' : ''}>${busy ? '<span class="spinner" aria-hidden="true"></span>' : ''}<span>${busy ? safe(busy) : first ? 'Salvar e continuar' : 'Salvar'}</span></button>
        ${first ? '' : '<button class="btn btn-ghost btn-block" type="button" data-action="profile-cancel">Cancelar</button>'}
        <p class="help profile-note">${icon('drive')}<span>Salvo no seu Google Drive, junto das fichas. Você pode mudar depois em <strong>Conta</strong>.</span></p>
      </form>
    </main>
  </div><div id="toast-root" class="toast-root" role="status" aria-live="polite"></div>`;
  const input = document.querySelector('#profile-name');
  input?.focus({ preventScroll: true });
  input?.setSelectionRange(input.value.length, input.value.length);
}
async function saveProfileFromForm(form) {
  const input = form.querySelector('#profile-name');
  const name = input.value.replace(/\s+/g, ' ').trim();
  const error = form.querySelector('#profile-error');
  if (name.length < 3) { error.hidden = false; input.setAttribute('aria-invalid', 'true'); input.focus(); return; }
  const previous = profile?.professional || '';
  profile = { professional: name };
  localStorage.setItem(profileKey(), JSON.stringify(profile));
  // A ficha aberta ainda sem profissional (ou com o nome antigo) passa a usar o novo nome.
  if (!state.identity.professional || state.identity.professional === previous) { state.identity.professional = name; writeDraft(); }
  busy = 'Salvando…'; renderProfile();
  try { await drive.saveProfile(profile); }
  catch (e) { console.warn('Perfil salvo só neste aparelho por enquanto', e); profilePending = true; }
  busy = '';
  const first = profileFirstTime;
  profileFirstTime = false;
  showList();
  showToast(first ? `Pronto, ${name.split(' ')[0]}! Seu nome já entra nas fichas novas.` : 'Nome atualizado');
}

function listSkeleton() {
  return Array.from({ length: 4 }, () => `<div class="row row--skeleton" aria-hidden="true"><span class="sk sk-avatar"></span><span class="sk sk-line"></span><span class="sk sk-line sk-short"></span></div>`).join('');
}
function renderList() {
  const term = listQuery.trim().toLowerCase();
  const items = (forms || []).filter(f => !term || f.name.toLowerCase().includes(term));
  const draft = loadDraft();
  const unsynced = draft && !draft.meta.driveFileId && String(draft.identity.name).trim();
  let body;
  if (forms === null && !listError) body = listSkeleton();
  else if (listError) body = `<div class="empty">${icon('cloudOff', 'empty-icon')}<p class="empty-title">Não foi possível carregar as fichas</p><p class="help">${safe(listError)}</p><button class="btn btn-secondary" data-action="refresh-list">${icon('refresh')}<span>Tentar de novo</span></button></div>`;
  else if (!items.length) body = term
    ? `<div class="empty">${icon('search', 'empty-icon')}<p class="empty-title">Nenhum paciente encontrado</p><p class="help">Nenhuma ficha corresponde a “${safe(listQuery)}”.</p></div>`
    : `<div class="empty">${icon('clipboard', 'empty-icon')}<p class="empty-title">Nenhuma ficha ainda</p><p class="help">Comece uma avaliação — ela é salva automaticamente no seu Google Drive.</p><button class="btn btn-primary" data-action="new-form">${icon('plus')}<span>Nova ficha</span></button></div>`;
  else body = `<div class="rows-head" aria-hidden="true"><span>Paciente</span><span>Avaliação</span><span>Última alteração</span><span></span></div>${items.map(f => {
    const modified = new Date(f.modifiedTime).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    return `<article class="row"><button type="button" class="row-main" data-action="open-form" data-file="${safe(f.fileId)}">${avatar({ name: f.name })}<span class="row-text"><span class="row-name">${safe(f.name)}</span><span class="row-meta">Avaliação ${safe(brDate(f.date))} · alterada ${safe(modified)}</span></span></button><span class="row-col">${safe(brDate(f.date))}</span><span class="row-col">${safe(modified)}</span><span class="row-actions"><button type="button" class="btn btn-icon btn-ghost" data-action="print-form" data-file="${safe(f.fileId)}" aria-label="Imprimir ficha de ${safe(f.name)}" title="Imprimir">${icon('print')}</button><button type="button" class="btn btn-icon btn-ghost row-open" data-action="open-form" data-file="${safe(f.fileId)}" aria-label="Abrir ficha de ${safe(f.name)}" title="Abrir">${icon('next')}</button></span></article>`;
  }).join('')}`;
  const count = forms ? `${forms.length} ${forms.length === 1 ? 'ficha' : 'fichas'} no Google Drive` : 'Carregando…';
  return `<div class="page">
    <header class="page-header">
      <div><p class="eyebrow">${icon('drive')}Pasta “Form ATM”</p><h1 class="page-title">Pacientes</h1><p class="lede">${count}</p></div>
      <div class="page-actions"><button class="btn btn-primary" data-action="new-form">${icon('plus')}<span>Nova ficha</span></button></div>
    </header>
    ${unsynced ? callout(`<strong>A ficha de ${safe(draft.identity.name)} ainda não foi para o Drive.</strong> <button class="link" data-action="focus-assessment">Abrir e salvar</button>`, 'warn') : ''}
    <div class="toolbar">
      <label class="search">${icon('search')}<span class="sr-only">Buscar paciente</span><input class="input" id="list-search" type="search" placeholder="Buscar paciente pelo nome" value="${safe(listQuery)}" autocomplete="off" enterkeyhint="search"></label>
      <button class="btn btn-secondary btn-icon-text" data-action="refresh-list" title="Atualizar lista">${icon('refresh')}<span>Atualizar</span></button>
    </div>
    <section class="rows" aria-label="Fichas" aria-busy="${forms === null && !listError}">${body}</section>
  </div>`;
}

function stepNav(progress) {
  return `<nav class="steps" aria-label="Etapas da avaliação">
    <div class="steps-progress"><span class="steps-progress-label">Preenchimento</span><strong id="progress-percent">${progress.percent}%</strong><span class="bar"><span class="bar-fill" id="progress-fill" style="width:${progress.percent}%"></span></span></div>
    <ol class="steps-list">${stages.map((stage, index) => {
      const active = currentStage === index;
      const done = stageDone(state, stage.id);
      return `<li><button type="button" class="step${active ? ' is-active' : ''}${done ? ' is-done' : ''}" data-stage="${index}" ${active ? 'aria-current="step"' : ''}><span class="step-num">${done ? icon('check') : index + 1}</span><span class="step-label">${safe(stage.label)}</span></button></li>`;
    }).join('')}</ol>
    <button type="button" class="steps-compact" data-action="steps-sheet" aria-label="Etapa ${currentStage + 1} de ${stages.length}: ${safe(stages[currentStage].label)}. Ver todas as etapas">
      <span class="steps-compact-text"><span class="steps-compact-kicker">Etapa ${currentStage + 1} de ${stages.length}</span><strong>${safe(stages[currentStage].label)}</strong></span>
      <span class="segments" aria-hidden="true">${stages.map((s, i) => `<span class="seg${i === currentStage ? ' is-active' : ''}${stageDone(state, s.id) ? ' is-done' : ''}"></span>`).join('')}</span>
      ${icon('chevronDown')}
    </button>
  </nav>`;
}
function stageActions() {
  const last = currentStage === stages.length - 1;
  return `<div class="stage-actions">
    <button type="button" class="btn btn-secondary" data-action="previous" ${currentStage === 0 ? 'disabled' : ''}>${icon('back')}<span>Anterior</span></button>
    <span class="stage-actions-hint">${currentStage + 1} / ${stages.length}</span>
    ${last
      ? `<button type="button" class="btn btn-primary" data-action="print">${icon('print')}<span>Imprimir ficha</span></button>`
      : `<button type="button" class="btn btn-primary" data-action="next"><span>${currentStage === stages.length - 2 ? 'Revisar' : 'Continuar'}</span>${icon('next')}</button>`}
  </div>`;
}
function renderForm() {
  const progress = getProgress(state);
  const meta = [state.identity.age ? `${safe(state.identity.age)} anos` : '', state.identity.date ? `Avaliação ${safe(brDate(state.identity.date))}` : ''].filter(Boolean);
  return `<div class="page page--form">
    <header class="form-header">
      <div class="form-heading"><p class="eyebrow">Ficha clínica · ATM e hábitos orais</p><h1 class="page-title" id="form-title" data-bind="name">${safe(state.identity.name || 'Nova avaliação')}</h1>
        <div class="form-meta">${meta.map(m => `<span class="meta">${m}</span>`).join('')}${syncPill()}</div></div>
      <div class="page-actions"><button class="btn btn-secondary" data-action="save">${icon('cloud')}<span>Salvar</span></button><button class="btn btn-primary" data-action="print">${icon('print')}<span>Imprimir</span></button></div>
    </header>
    <div class="form-layout">
      ${stepNav(progress)}
      <div class="stage-col"><section class="stage" aria-labelledby="stage-title">${stageViews[currentStage]()}</section>${stageActions()}</div>
    </div>
  </div>`;
}

// ---------- 3D ----------
function toggleStructure(key) {
  const list = state.painMap.structures || (state.painMap.structures = []);
  const i = list.indexOf(key);
  if (i >= 0) list.splice(i, 1); else list.push(key);
  persist(); render();
}
// ---------- ilustração 2D ----------
function shortLabel(key) {
  const [group, side] = key.split('_');
  const label = (STRUCTURES_3D.find((x) => x.group === group)?.label || group).split(' (')[0];
  return `${label} ${side === 'r' ? 'D' : 'E'}`;
}
function pinMarkup(key, pos) {
  return `<span class="atlas-pin" style="left:${(pos.x * 100).toFixed(2)}%;top:${(pos.y * 100).toFixed(2)}%">${safe(shortLabel(key))}</span>`;
}
async function mountAtlasIfNeeded() {
  const canvas = document.querySelector('#atlas-canvas');
  if (!canvas) return;
  const flat = await import('./anatomy/flat.js');
  const draw = (view) => {
    flat.paint(canvas, view, state.painMap.structures || [], atlasHover);
    const pins = document.querySelector('#atlas-pins');
    if (pins) pins.innerHTML = (state.painMap.structures || []).filter((k) => view.visible.has(k)).map((k) => pinMarkup(k, view.visible.get(k))).join('');
  };
  const cached = flat.readyView(atlasView);
  if (cached) draw(cached); else canvas.parentElement.classList.add('is-loading');
  let view;
  try { view = await flat.loadView(atlasView); } catch (error) { console.error(error); canvas.parentElement.classList.remove('is-loading'); return; }
  if (!document.body.contains(canvas)) return;
  canvas.parentElement.classList.remove('is-loading');
  if (!cached) draw(view);
  const toFrac = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  canvas.addEventListener('click', (e) => {
    const key = flat.pickAt(view, ...toFrac(e), e.pointerType === 'mouse' ? 6 : 16);
    if (!key) return;
    atlasHover = null;
    toggleStructure(key);
    showToast(`${structureLabel(key)}: ${state.painMap.structures.includes(key) ? 'marcado' : 'desmarcado'}`);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const key = flat.pickAt(view, ...toFrac(e), 4);
    const tip = document.querySelector('#atlas-tip');
    if (tip) {
      tip.hidden = !key;
      if (key) { const r = canvas.parentElement.getBoundingClientRect(); tip.textContent = structureLabel(key); tip.style.left = `${e.clientX - r.left}px`; tip.style.top = `${e.clientY - r.top}px`; }
    }
    canvas.style.cursor = key ? 'pointer' : 'default';
    if (key !== atlasHover) { atlasHover = key; draw(view); }
  });
  canvas.addEventListener('pointerleave', () => { if (atlasHover) { atlasHover = null; draw(view); } const tip = document.querySelector('#atlas-tip'); if (tip) tip.hidden = true; });
  // Contadores nas miniaturas: quantas marcações aparecem em cada vista.
  const marked = state.painMap.structures || [];
  for (const v of VIEWS_2D) {
    flat.visibleIn(v.id).then((vis) => {
      const badge = document.querySelector(`[data-view-count="${v.id}"]`);
      if (!badge) return;
      const n = marked.filter((k) => vis.has(k)).length;
      badge.hidden = !n; badge.textContent = n;
    }).catch(() => {});
  }
}

async function mountViewerIfNeeded() {
  const host = document.querySelector('#viewer3d');
  if (!host) return;
  try {
    const mod = await import('./anatomy/viewer.js');
    viewer = mod.getViewer({
      onToggle: (key) => { toggleStructure(key); showToast(`${structureLabel(key)}: ${state.painMap.structures.includes(key) ? 'marcado' : 'desmarcado'}`); },
      onHover: (label, e) => {
        const tip = document.querySelector('#viewer-tip');
        if (!tip) return;
        tip.hidden = !label;
        if (label && e) { const r = host.getBoundingClientRect(); tip.textContent = label; tip.style.left = `${e.clientX - r.left}px`; tip.style.top = `${e.clientY - r.top}px`; }
      },
    });
    if (!document.body.contains(host)) return;
    viewer.mount(host);
    viewer.setSelected(state.painMap.structures || []);
    viewer.setLayer('bone', viewerLayers.bone);
    viewer.setLayer('muscle', viewerLayers.muscle);
    await viewer.ready;
    document.querySelector('#viewer-loading')?.remove();
  } catch (error) {
    console.error(error);
    const loading = document.querySelector('#viewer-loading');
    if (loading) loading.innerHTML = `${icon('alert')}<span>Não foi possível abrir o 3D neste aparelho. Use a lista de estruturas abaixo ou o mapa 2D.</span>`;
  }
}

// Mantém o foco no mesmo controle depois de redesenhar (teclado e leitores de tela).
function focusKey(el) {
  if (!el || el === document.body) return null;
  if (el.id) return `#${CSS.escape(el.id)}`;
  if (el.dataset.choicePath) return `[data-choice-path="${CSS.escape(el.dataset.choicePath)}"][data-value="${CSS.escape(el.dataset.value)}"]`;
  if (el.dataset.stage) return `[data-stage="${el.dataset.stage}"]`;
  if (el.dataset.action) return `[data-action="${el.dataset.action}"]`;
  return null;
}
function render() {
  if (view === 'boot') { app.innerHTML = `<div class="boot">${brandMark('brand-mark--lg')}<span class="spinner" aria-label="Carregando"></span></div>`; return; }
  if (view === 'login') { renderLogin(); return; }
  if (view === 'profile') { renderProfile(); return; }
  const key = focusKey(document.activeElement);
  const title = view === 'list' ? 'Pacientes' : (state.identity.name || 'Nova avaliação');
  app.innerHTML = `<a class="skip-link" href="#main">Pular para o conteúdo</a><div class="shell">${sidebar()}${appbar(title)}<main class="main" id="main">${view === 'list' ? renderList() : renderForm()}</main>${tabbar()}</div><div id="toast-root" class="toast-root" role="status" aria-live="polite"></div>`;
  mountViewerIfNeeded();
  mountAtlasIfNeeded();
  if (key) {
    const el = document.querySelector(key);
    if (el) { el.focus({ preventScroll: true }); if (el.id === 'list-search') el.setSelectionRange(el.value.length, el.value.length); }
  }
}
function updateProgress() {
  const progress = getProgress(state);
  const percent = document.querySelector('#progress-percent');
  const fill = document.querySelector('#progress-fill');
  if (percent) percent.textContent = `${progress.percent}%`;
  if (fill) fill.style.width = `${progress.percent}%`;
  document.querySelectorAll('.step').forEach((button, index) => {
    const done = stageDone(state, stages[index].id);
    button.classList.toggle('is-done', done);
    const num = button.querySelector('.step-num');
    if (num) num.innerHTML = done ? icon('check') : String(index + 1);
  });
}
function showToast(message, kind = 'info') {
  const root = document.querySelector('#toast-root');
  if (!root) return;
  root.innerHTML = `<div class="toast toast--${kind}">${icon(kind === 'error' ? 'alert' : 'check')}<span>${safe(message)}</span></div>`;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { if (root) root.innerHTML = ''; }, 3600);
}
function goTo(index) {
  currentStage = Math.max(0, Math.min(stages.length - 1, index));
  view = 'form';
  render();
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: 0, behavior: reduce ? 'instant' : 'smooth' });
  document.querySelector('#stage-title')?.focus({ preventScroll: true });
  document.querySelector('.step.is-active')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reduce ? 'instant' : 'smooth' });
}
function toggleChoice(path, mode, value) {
  if (mode === 'multi') {
    const existing = getAtPath(state, path);
    const values = Array.isArray(existing) ? [...existing] : [];
    const noChoice = ['Nenhum', 'Nenhuma vez', 'none'];
    const currentIndex = values.indexOf(value);
    if (currentIndex >= 0) values.splice(currentIndex, 1);
    else if (noChoice.includes(value)) values.splice(0, values.length, value);
    else { const noneIndex = values.findIndex(item => noChoice.includes(item)); if (noneIndex >= 0) values.splice(noneIndex, 1); values.push(value); }
    setAtPath(state, path, values);
  } else {
    setAtPath(state, path, getAtPath(state, path) === value ? '' : value);
  }
  persist(); render();
}
function fillNo(groupKey) {
  for (const item of palpationGroups[groupKey] || []) {
    for (const side of ['right', 'left']) for (const [metric] of METRICS) {
      if (!state.palpation.items[item.id][side][metric]) state.palpation.items[item.id][side][metric] = 'N';
    }
  }
  persist(); render();
  showToast('Respostas em branco marcadas como “Não”');
}
function exportData() {
  const payload = { application: APP_NAME, formatVersion: 1, exportedAt: new Date().toISOString(), assessment: state };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob); const a = document.createElement('a');
  const base = (state.identity.name || 'avaliacao-atm').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'avaliacao-atm';
  a.href = url; a.download = `${base}-form-atm.json`; document.body.append(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  showToast('Arquivo JSON exportado para este dispositivo');
}
function openAccount() {
  sheet({
    title: 'Conta',
    content: `<div class="account-sheet">${avatar(user, 'avatar--lg')}<div><p class="account-name">${safe(user?.name || 'Conta Google')}</p><p class="help">${safe(user?.email || '')}</p></div></div>
      <div class="account-pro"><div><p class="label">Nome nas fichas</p><p class="account-pro-name">${safe(profile?.professional || '—')}</p></div><button class="btn btn-secondary btn-sm" data-sheet-action="edit-profile">${icon('edit')}<span>Alterar</span></button></div>
      ${callout('As fichas ficam na pasta <strong>“Form ATM”</strong> do seu Google Drive. Para ver os arquivos, abra o Drive e procure por essa pasta.', 'drive')}
      <button class="btn btn-secondary btn-block" data-sheet-action="sign-out">${icon('logout')}<span>Sair da conta</span></button>`,
    onAction: (action) => { if (action === 'sign-out') signOut(); if (action === 'edit-profile') { profileFirstTime = false; view = 'profile'; render(); } },
  });
}
function openStepsSheet() {
  sheet({
    title: 'Etapas da avaliação',
    content: `<ol class="sheet-steps">${stages.map((stage, index) => {
      const done = stageDone(state, stage.id);
      return `<li><button type="button" class="step${index === currentStage ? ' is-active' : ''}${done ? ' is-done' : ''}" data-sheet-action="goto" data-index="${index}"><span class="step-num">${done ? icon('check') : index + 1}</span><span class="step-label">${safe(stage.label)}</span><span class="step-state">${done ? 'Completo' : index === currentStage ? 'Atual' : ''}</span></button></li>`;
    }).join('')}</ol>`,
    onAction: (action, data) => { if (action === 'goto') goTo(Number(data.index)); },
  });
}

// ---- fluxo de sessão e fichas
async function printWithImages(target) {
  let images = null;
  const marked = target.painMap.structures || [];
  if (marked.length) {
    try {
      const flat = await import('./anatomy/flat.js');
      const ids = ['front', 'right', 'left', 'back'];
      // Pterigoideos só aparecem na vista profunda: inclui as vistas necessárias.
      if (marked.some((k) => /^pterygoid.*_r$/.test(k))) ids.push('deepRight');
      if (marked.some((k) => /^pterygoid.*_l$/.test(k))) ids.push('deepLeft');
      images = await flat.printImages(marked, ids);
    } catch (error) { console.warn('Sem ilustrações na impressão', error); }
  }
  await printForm(target, { images });
}
async function loadList() {
  listError = '';
  try { forms = await drive.listForms(); }
  catch (error) { console.error(error); forms = []; listError = friendlyError(error); }
  if (view === 'list') render();
}
async function flushPending() {
  // Antes de trocar de ficha, garante que a atual foi para o Drive.
  if (syncStatus === 'dirty' || syncStatus === 'error' || syncStatus === 'offline') await syncToDrive(false);
}
function showList() {
  view = 'list'; render();
  window.scrollTo({ top: 0 });
  if (forms === null) loadList();
}
async function openForm(fileId, { andPrint = false } = {}) {
  await flushPending();
  showToast(andPrint ? 'Preparando impressão…' : 'Abrindo ficha…');
  try {
    const loaded = await drive.loadForm(fileId);
    if (andPrint) { await printWithImages(loaded); return; }
    state = loaded; currentStage = 0; writeDraft(); syncStatus = 'saved'; goTo(0);
  } catch (error) { console.error(error); showToast(friendlyError(error), 'error'); }
}
async function newForm() {
  await flushPending();
  state = freshState(); syncStatus = 'idle'; writeDraft(); goTo(0);
  document.querySelector('#f-identity-name')?.focus({ preventScroll: true });
}
async function ensureProfile() {
  try { profile = JSON.parse(localStorage.getItem(profileKey()) || 'null'); } catch { profile = null; }
  if (profile?.professional) {
    // Atualiza em segundo plano (pode ter mudado em outro aparelho).
    drive.loadProfile().then((p) => { if (p?.professional && p.professional !== profile.professional) { profile = p; localStorage.setItem(profileKey(), JSON.stringify(p)); } }).catch(() => {});
    return true;
  }
  try {
    const remote = await drive.loadProfile();
    if (remote?.professional) { profile = remote; localStorage.setItem(profileKey(), JSON.stringify(remote)); return true; }
  } catch (error) { console.warn('Não foi possível ler o perfil no Drive', error); }
  return false;
}
async function afterSignIn(session) {
  user = session.user;
  drive.resetDriveCache(); forms = null;
  const draft = loadDraft();
  if (draft) { state = draft; syncStatus = draft.meta.driveFileId ? 'idle' : 'dirty'; }
  if (view === 'login') { busy = 'Preparando sua conta…'; render(); }
  const hasProfile = await ensureProfile();
  busy = '';
  if (!draft) state = freshState();
  if (!hasProfile) { profileFirstTime = true; view = 'profile'; render(); return; }
  showList();
  if (draft && !draft.meta.driveFileId && String(draft.identity.name).trim()) syncToDrive(false);
}
async function signIn() {
  busy = 'Conectando ao Google…'; render();
  try { await afterSignIn(await auth.signIn()); }
  catch (error) { busy = ''; render(); showToast(friendlyError(error), 'error'); }
}
async function signOut() {
  const ok = await confirmDialog({ title: 'Sair da conta?', body: 'As fichas continuam no seu Google Drive e nada fica guardado neste aparelho. Para voltar, basta entrar de novo com a mesma conta.', confirmLabel: 'Sair' });
  if (!ok) return;
  await flushPending();
  // Dados de paciente não ficam no aparelho depois de sair (computador compartilhado, LGPD).
  // Se algo não chegou ao Drive (sem internet, ficha sem nome), avisa antes de apagar.
  if (syncStatus === 'dirty' || syncStatus === 'error' || syncStatus === 'offline') {
    const discard = await confirmDialog({
      title: 'Há alterações que não foram para o Drive',
      body: 'A ficha atual ainda não foi salva no Google Drive. Ao sair, ela é apagada deste aparelho e essas alterações se perdem. Para não perder, cancele, confira a conexão e o nome do paciente, e salve antes de sair.',
      confirmLabel: 'Sair e descartar', danger: true,
    });
    if (!discard) return;
  }
  clearTimeout(driveTimer);
  localStorage.removeItem(draftKey());
  localStorage.removeItem(profileKey());
  try { await auth.signOut(); } catch (error) { console.warn(error); }
  user = null; profile = null; forms = null; state = createInitialState(); view = 'login'; render();
}
async function deleteForm() {
  const ok = await confirmDialog({ title: `Excluir a ficha de ${state.identity.name || 'paciente sem nome'}?`, body: 'Ela vai para a lixeira do Google Drive e pode ser recuperada por 30 dias.', confirmLabel: 'Excluir ficha', danger: true });
  if (!ok) return;
  clearTimeout(driveTimer);
  try {
    if (state.meta.driveFileId) await drive.trashForm(state.meta.driveFileId);
    localStorage.removeItem(draftKey());
    state = freshState(); forms = null; showToast('Ficha excluída'); showList();
  } catch (error) { showToast(friendlyError(error), 'error'); }
}

app.addEventListener('submit', event => {
  if (event.target.id !== 'profile-form') return;
  event.preventDefault();
  if (!busy) saveProfileFromForm(event.target);
});
app.addEventListener('input', event => {
  if (event.target.id === 'profile-name') { event.target.removeAttribute('aria-invalid'); const err = document.querySelector('#profile-error'); if (err) err.hidden = true; }
  if (event.target.id === 'list-search') { listQuery = event.target.value; render(); return; }
  const input = event.target.closest('[data-model]');
  if (!input || input.type === 'radio') return;
  let value = input.value;
  if (input.type === 'number') value = value === '' ? '' : Math.max(0, Number(value));
  setAtPath(state, input.dataset.model, value);
  if (input.dataset.model === 'identity.name') {
    const name = String(value).trim() || 'Nova avaliação';
    document.querySelectorAll('[data-bind="name"], .appbar-title').forEach(el => { el.textContent = name; });
  }
  setSync('dirty');
  clearTimeout(saveTimer); saveTimer = setTimeout(() => persist(), 250);
});
app.addEventListener('change', event => {
  const input = event.target.closest('[data-model]');
  if (!input) return;
  let value = input.value;
  if (input.type === 'number') value = value === '' ? '' : Math.max(0, Number(value));
  setAtPath(state, input.dataset.model, value);
  persist();
  if (input.type === 'radio' || input.type === 'date' || input.dataset.model === 'identity.age') render();
});
app.addEventListener('keydown', event => {
  if (event.target.id === 'viewer3d' && viewer) {
    const k = event.key;
    if (k === 'ArrowLeft' || k === 'ArrowRight') { event.preventDefault(); viewer.rotateBy((k === 'ArrowLeft' ? -1 : 1) * Math.PI / 8); return; }
    if (k === '+' || k === '=' || k === '-') { event.preventDefault(); viewer.zoom(k === '-' ? 1.15 : 0.87); return; }
  }
  // Elementos SVG com role=button (pontos do rosto) respondem a Enter/Espaço como botões.
  const el = event.target.closest('[role="button"]:not(button)');
  if (el && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); el.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
});
app.addEventListener('click', event => {
  const tab = event.target.closest('[data-stage]');
  if (tab) { goTo(Number(tab.dataset.stage)); return; }
  const choice = event.target.closest('[data-choice-path]');
  if (choice) { toggleChoice(choice.dataset.choicePath, choice.dataset.choiceMode, choice.dataset.value); return; }
  const button = event.target.closest('[data-action]');
  if (!button || button.disabled) return;
  switch (button.dataset.action) {
    case 'previous': goTo(currentStage - 1); break;
    case 'next': goTo(currentStage + 1); break;
    case 'save': persist(true); break;
    case 'export': exportData(); break;
    case 'print': printWithImages(state).catch(error => showToast(friendlyError(error), 'error')); break;
    case 'delete': deleteForm(); break;
    case 'focus-assessment': goTo(currentStage); break;
    case 'show-list': flushPending(); showList(); break;
    case 'refresh-list': forms = null; showList(); loadList(); break;
    case 'new-form': newForm(); break;
    case 'profile-cancel': showList(); break;
    case 'open-form': openForm(button.dataset.file); break;
    case 'print-form': openForm(button.dataset.file, { andPrint: true }); break;
    case 'sign-in': signIn(); break;
    case 'switch-account': localStorage.removeItem('form-atm-session-v1'); signIn(); break;
    case 'account': openAccount(); break;
    case 'steps-sheet': openStepsSheet(); break;
    case 'fill-no': fillNo(button.dataset.group); break;
    case 'atlas-view': atlasView = button.dataset.view; atlasHover = null; localStorage.setItem('form-atm-atlas-view', atlasView); render(); break;
    case 'clear-legacy': state.painMap.locations = []; persist(); render(); break;
    case 'painmap-mode': painMapMode = button.dataset.mode; localStorage.setItem('form-atm-painmap-mode', painMapMode); render(); break;
    case 'toggle-structure': toggleStructure(button.dataset.key); break;
    case 'layer': viewerLayers[button.dataset.layer] = !viewerLayers[button.dataset.layer]; if (!viewerLayers.bone && !viewerLayers.muscle) viewerLayers[button.dataset.layer === 'bone' ? 'muscle' : 'bone'] = true; render(); break;
    case 'view': viewer?.setView(button.dataset.view); break;
    case 'rotate': viewer?.rotateBy(Number(button.dataset.dir) * Math.PI / 4); break;
    case 'zoom': viewer?.zoom(button.dataset.dir === 'in' ? 0.82 : 1.22); break;
  }
});
window.addEventListener('online', () => { if (user && profilePending && profile) drive.saveProfile(profile).then(() => { profilePending = false; }).catch(() => {}); });
window.addEventListener('online', () => { if (user && (syncStatus === 'offline' || syncStatus === 'error' || syncStatus === 'dirty')) syncToDrive(false); });
window.addEventListener('offline', () => { if (user && view === 'form') setSync('offline'); });
window.addEventListener('beforeunload', () => { try { if (user) writeDraft(); } catch {} });

async function boot() {
  render();
  const session = await auth.resume();
  if (session) await afterSignIn(session);
  else { view = 'login'; render(); }
}
boot();
