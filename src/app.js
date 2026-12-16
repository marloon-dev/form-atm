import {
  APP_NAME, STORAGE_KEY, stages, obcSleep, obcAwake, palpationGroups, regions,
  sleepScale, awakeScale, OPENING_PATTERNS, openingPatternLabel, choiceOptions, choiceLabel,
  HEADACHE_SITES, SOUND_TYPES, LOCKING_TYPES, painSites, faceSvgMarkup,
  createInitialState, normalizeState, getAtPath, setAtPath, getProgress, stageDone, ageAt,
} from './core.js';
import { t, formatDate, formatDateTime, formatNumber, getLanguage, languageInfo, availableLanguages, setLanguage, onLanguageChange } from './i18n/index.js';
import * as auth from './auth/index.js';
import * as drive from './drive.js';
import { printForm } from './print.js';
import { icon, brandMark, googleLogo } from './ui/icons.js';
import { confirmDialog, sheet } from './ui/dialog.js';
import { STRUCTURES_3D, structureLabel, anatomyCredit } from './anatomy/structures.js';
import { VIEWS_2D } from './anatomy/views.js';
import { imageUrl as atlasImageUrl } from './anatomy/flat.js';
import { placeLabels, nearestPoint } from './anatomy/labels.js';
import { DIAL_CODES, PHONE_EXAMPLES, DEFAULT_DIAL_COUNTRY, flagOf, dialCountries, phoneText } from './dial-codes.js';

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
    idle: t(state.meta.driveFileId ? 'sync.idle' : 'sync.idleNew'),
    dirty: t('sync.dirty'),
    saving: t('sync.saving'),
    saved: t('sync.saved'),
    offline: t('sync.offline'),
    error: t('sync.error'),
  }[syncStatus];
}
/** Salva o rascunho no aparelho na hora e no Google Drive alguns segundos depois. */
function persist(show = false) {
  try {
    writeDraft();
  } catch {
    if (show) showToast(t('toast.deviceSaveFail'));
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
    if (show) showToast(t('toast.nameRequired'));
    return;
  }
  if (!navigator.onLine) {
    setSync('offline');
    if (show) showToast(t('toast.offlineSave'));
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
      if (show) showToast(t('toast.savedDrive'));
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
  if (msg === 'config-missing') return t('errors.configMissing');
  if (msg === 'drive-denied') return t('errors.driveDenied');
  if (msg === 'cancelled' || /cancel/i.test(msg)) return t('errors.cancelled');
  if (msg === 'not-signed-in') return t('errors.expired');
  if (msg === 'gis-load') return t('errors.gisLoad');
  if (error?.status === 403) return t('errors.forbidden');
  return msg.length > 140 || /Drive/.test(msg) ? t('errors.generic') : msg;
}
function safe(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
}
const SIDE = { get right() { return t('common.rightSide'); }, get left() { return t('common.leftSide'); } };
const sideLabel = (side) => `<span class="side-tag side-tag--${side}"><span class="side-dot"></span>${safe(SIDE[side])}</span>`;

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
function chips(path, options, mode = 'multi', label = t('form.options')) {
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
  return `<header class="stage-header"><span class="stage-kicker">${safe(t('stages.stepOf', { n: currentStage + 1, total: stages.length }))}</span><h2 class="stage-title" id="stage-title" tabindex="-1">${safe(title)}</h2><p class="stage-sub">${safe(subtitle)}</p></header>`;
}
function callout(html, kind = 'info') {
  return `<div class="callout callout--${kind}">${icon(kind === 'warn' ? 'alert' : kind === 'drive' ? 'drive' : 'info')}<div>${html}</div></div>`;
}

// ---------- etapas da ficha ----------
function stagePatient() {
  return `${stageHeader(t('patient.title'), t('patient.sub'))}
    ${section(t('patient.personal'))}
    <div class="grid">
      ${field('identity.name', t('patient.name'), { span: 12, placeholder: t('patient.namePlaceholder'), required: true, help: t('patient.nameHelp') })}
      ${field('identity.birthDate', t('patient.birthDate'), { type: 'date', span: 6 })}
      ${field('identity.age', t('patient.age'), { type: 'number', span: 6, min: 0, step: 1, inputmode: 'numeric', suffix: t('common.yearsUnit') })}
      <div class="field" style="--span:12"><span class="label" id="f-identity-sex-label">${safe(t('patient.sex'))}</span>${chips('identity.sex', [{ value: 'female', label: t('patient.female') }, { value: 'male', label: t('patient.male') }], 'single', t('patient.sex'))}</div>
      ${field('identity.profession', t('patient.profession'), { span: 6 })}
      ${phoneField()}
      ${field('identity.date', t('patient.date'), { type: 'date', span: 6 })}
      ${field('identity.professional', t('patient.professional'), { span: 6, placeholder: t('patient.professionalPlaceholder'), autocomplete: 'name' })}
      ${field('identity.notes', t('patient.notes'), { type: 'textarea', span: 12, placeholder: t('patient.notesPlaceholder') })}
    </div>
    ${callout(t('patient.driveCallout'), 'drive')}`;
}
// Contato: código do país (bandeira + DDI, Portugal por padrão) e o número.
function phoneField() {
  const country = DIAL_CODES[state.identity.contactCountry] ? state.identity.contactCountry : DEFAULT_DIAL_COUNTRY;
  const options = dialCountries(getLanguage()).map(({ code, dial, name }) => `<option value="${code}"${code === country ? ' selected' : ''}>${flagOf(code)} ${safe(name)} (+${dial})</option>`).join('');
  return `<div class="field" style="--span:6"><label class="label" for="f-identity-contact">${safe(t('patient.contact'))}</label>
    <div class="phone">
      <label class="phone-cc"><span class="phone-flag" aria-hidden="true">${flagOf(country)}</span><span class="phone-dial" aria-hidden="true">+${DIAL_CODES[country]}</span><svg class="phone-caret" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>
        <select class="phone-select" data-model="identity.contactCountry" aria-label="${safe(t('patient.dialCode'))}">${options}</select></label>
      <input class="input phone-input" id="f-identity-contact" data-model="identity.contact" type="tel" inputmode="tel" autocomplete="off" placeholder="${safe(PHONE_EXAMPLES[country] || '')}" value="${safe(state.identity.contact || '')}">
    </div></div>`;
}
function stageSymptoms() {
  const sideCard = (side, inner) => `<article class="side-card side-card--${side}">${sideLabel(side)}${inner}</article>`;
  return `${stageHeader(t('symptoms.title'), t('symptoms.sub'))}
    ${section(t('symptoms.headache'), t('symptoms.headacheHint'))}
    <div class="pair">${['right', 'left'].map(side => sideCard(side, `${chips(`symptoms.headache.${side}`, choiceOptions(HEADACHE_SITES), 'multi', t('symptoms.headacheAria', { side: SIDE[side] }))}${field(`symptoms.headache.other${side === 'right' ? 'Right' : 'Left'}`, t('symptoms.otherSite'), { span: 12, placeholder: t('symptoms.otherSitePlaceholder') })}`)).join('')}</div>
    ${section(t('symptoms.pattern'), t('symptoms.chooseOne'))}
    <div class="panel">${chips('symptoms.openingPattern', OPENING_PATTERNS.map((value) => ({ value, label: openingPatternLabel(value) })), 'single', t('symptoms.pattern'))}</div>
    ${section(t('symptoms.sounds'), t('symptoms.markAll'))}
    <div class="pair">${['right', 'left'].map(side => sideCard(side, `<p class="mini-label">${safe(t('symptoms.duringOpenClose'))}</p>${chips(`symptoms.sounds.open${side === 'right' ? 'Right' : 'Left'}`, choiceOptions(SOUND_TYPES), 'multi', t('symptoms.soundsOpenAria', { side: SIDE[side] }))}<p class="mini-label">${safe(t('symptoms.duringLateral'))}</p>${chips(`symptoms.sounds.lateral${side === 'right' ? 'Right' : 'Left'}`, choiceOptions(SOUND_TYPES), 'multi', t('symptoms.soundsLateralAria', { side: SIDE[side] }))}`)).join('')}</div>
    ${section(t('symptoms.locking'))}
    <div class="pair">${['right', 'left'].map(side => sideCard(side, chips(`symptoms.locking.${side}`, choiceOptions(LOCKING_TYPES), 'multi', t('symptoms.lockingAria', { side: SIDE[side] })))).join('')}</div>
    <div class="grid">${field('symptoms.notes', t('symptoms.notes'), { type: 'textarea', span: 12, placeholder: t('symptoms.notesPlaceholder') })}</div>`;
}
const movements = [
  { key: 'painFreeOpening', get title() { return t('movement.painFreeOpening'); }, get help() { return t('movement.painFreeHelp'); } },
  { key: 'maxOpening', get title() { return t('movement.maxOpening'); }, pain: true },
  { key: 'lateralRight', get title() { return t('movement.lateralRight'); }, pain: true },
  { key: 'lateralLeft', get title() { return t('movement.lateralLeft'); }, pain: true },
  { key: 'protrusion', get title() { return t('movement.protrusion'); }, pain: true },
];
function measureCard({ key, title, help, pain }) {
  const id = `f-movement-${key}`;
  return `<article class="measure">
    <label class="measure-title" for="${id}">${safe(title)}</label>
    <div class="input-group input-group--measure"><input class="input input--measure" id="${id}" type="number" min="0" step="0.5" inputmode="decimal" data-model="movement.${key}" value="${safe(state.movement[key])}" placeholder="0"><span class="input-suffix">${safe(t('common.mm'))}</span></div>
    ${help ? `<p class="help">${safe(help)}</p>` : ''}
    ${pain ? `<div class="measure-pain"><p class="mini-label">${safe(t('movement.reportedPain'))}</p>${['right', 'left'].map(side => `<div class="measure-side">${sideLabel(side)}${chips(`movement.pain.${key}.${side}`, choiceOptions(painSites), 'multi', t('movement.painAria', { movement: title, side: SIDE[side] }))}</div>`).join('')}</div>` : ''}
  </article>`;
}
function stageMovement() {
  return `${stageHeader(t('movement.title'), t('movement.sub'))}
    ${section(t('movement.toothRef'))}
    <div class="panel">${chips('movement.toothReference', ['11', '21'], 'single', t('movement.toothRef'))}</div>
    ${section(t('movement.opening'))}
    <div class="measures">${movements.slice(0, 2).map(measureCard).join('')}</div>
    ${section(t('movement.lateralProtrusion'))}
    <div class="measures measures--3">${movements.slice(2).map(measureCard).join('')}</div>
    ${callout(safe(t('movement.decimals')))}`;
}
const METRIC_KEYS = ['pain', 'referred', 'spread'];
const metrics = () => METRIC_KEYS.map((k) => [k, t(`palpation.${k}`)]);
function yesNo(path, label) {
  const v = getAtPath(state, path) || '';
  return `<div class="yn" role="group" aria-label="${safe(label)}">${[['N', t('common.no')], ['S', t('common.yes')]].map(([val, text]) => `<button type="button" class="yn-btn${v === val ? ' is-on' : ''} yn-btn--${val}" data-choice-path="${path}" data-choice-mode="single" data-value="${val}" aria-pressed="${v === val}">${text}</button>`).join('')}</div>`;
}
function palpationGroup(key, title, items) {
  const answered = items.reduce((n, item) => n + ['right', 'left'].reduce((m, side) => m + metrics().filter(([k]) => state.palpation.items[item.id][side][k]).length, 0), 0);
  const total = items.length * 6;
  return `${section(title, t('common.answeredOf', { done: answered, total }), `<button type="button" class="btn btn-ghost btn-sm" data-action="fill-no" data-group="${key}">${safe(t('palpation.fillNo'))}</button>`)}
    <div class="palp">
      <div class="palp-head" aria-hidden="true"><span></span>${['right', 'left'].map(side => `<span class="palp-head-side">${sideLabel(side)}<span class="palp-head-metrics">${metrics().map(([, m]) => `<span>${safe(m)}</span>`).join('')}</span></span>`).join('')}</div>
      ${items.map(item => `<div class="palp-item" role="group" aria-labelledby="pn-${item.id}"><p class="palp-name" id="pn-${item.id}">${safe(item.label)}</p>${['right', 'left'].map(side => `<div class="palp-side palp-side--${side}"><span class="palp-side-label">${sideLabel(side)}</span>${metrics().map(([metric, mLabel]) => `<div class="palp-metric"><span class="palp-metric-label">${safe(mLabel)}</span>${yesNo(`palpation.items.${item.id}.${side}.${metric}`, `${item.label}, ${SIDE[side]}, ${mLabel}`)}</div>`).join('')}</div>`).join('')}</div>`).join('')}
    </div>`;
}
function stagePalpation() {
  return `${stageHeader(t('palpation.title'), t('palpation.sub'))}
    ${palpationGroup('muscles', t('palpation.muscles'), palpationGroups.muscles)}
    ${palpationGroup('atm', t('palpation.atm'), palpationGroups.atm)}
    ${palpationGroup('accessory', t('palpation.accessory'), palpationGroups.accessory)}
    <div class="grid">${field('palpation.notes', t('palpation.notes'), { type: 'textarea', span: 12, placeholder: t('palpation.notesPlaceholder') })}</div>`;
}
let painMapMode = localStorage.getItem('form-atm-painmap-mode') || '2d';
let atlasView = localStorage.getItem('form-atm-atlas-view') || 'front';
let atlasHover = null;
const viewerLayers = { bone: true, muscle: true };
let viewer = null;
function stagePainMap() {
  const tabs = [['2d', t('painMap.tab2d')], ['3d', t('painMap.tab3d')]];
  const marked = state.painMap.structures || [];
  const intro = painMapMode === '3d' ? t('painMap.intro3d') : t('painMap.intro2d');
  return `${stageHeader(t('painMap.title'), intro)}
    <div class="seg-tabs" role="tablist" aria-label="${safe(t('painMap.tabsAria'))}">${tabs.map(([id, label]) => `<button type="button" role="tab" class="seg-tab${painMapMode === id ? ' is-on' : ''}" aria-selected="${painMapMode === id}" data-action="painmap-mode" data-mode="${id}">${safe(label)}</button>`).join('')}</div>
    ${painMapMode === '3d' ? painMap3d() : painMap2d()}
    ${legacyLocations()}
    ${structList(marked)}
    <div class="grid">${field('painMap.notes', t('painMap.notes'), { type: 'textarea', span: 12, placeholder: t('painMap.notesPlaceholder') })}</div>
    <p class="fineprint">${safe(anatomyCredit())} ${safe(t('painMap.disclaimer'))}</p>`;
}
function painMap2d() {
  const current = VIEWS_2D.find((v) => v.id === atlasView) || VIEWS_2D[0];
  return `<div class="atlas">
      <div class="atlas-stage">
        <canvas class="atlas-canvas" id="atlas-canvas" role="img" aria-label="${safe(t('painMap.canvasAria', { view: current.label.toLowerCase() }))}"></canvas>
        <div class="atlas-pins" id="atlas-pins" aria-hidden="true"></div>
        <div class="viewer-tip" id="atlas-tip" hidden></div>
        <div class="atlas-caption"><strong>${safe(current.label)}</strong>${current.hint ? `<span>${safe(current.hint)}</span>` : ''}</div>
      </div>
      <div class="atlas-views" role="tablist" aria-label="${safe(t('painMap.viewsAria'))}">${VIEWS_2D.map((v) => `<button type="button" role="tab" class="atlas-thumb${v.id === current.id ? ' is-on' : ''}" aria-selected="${v.id === current.id}" data-action="atlas-view" data-view="${v.id}"><img src="${atlasImageUrl(v.id)}" alt="" loading="lazy" decoding="async"><span class="atlas-thumb-label">${safe(v.label)}</span><span class="count" data-view-count="${v.id}" hidden></span></button>`).join('')}</div>
    </div>`;
}
function legacyLocations() {
  const locs = state.painMap.locations || [];
  if (!locs.length) return '';
  return `<div class="callout callout--info">${icon('info')}<div><strong>${safe(t('painMap.legacyTitle'))}</strong><p>${safe(locs.map((id) => regions.find((r) => r.id === id)?.label || id).join(', '))}</p><button type="button" class="btn btn-ghost btn-sm" data-action="clear-legacy">${safe(t('painMap.legacyRemove'))}</button></div></div>`;
}
function structList(marked) {
  return `${section(t('painMap.marked'), marked.length ? t('painMap.markedCount', { count: marked.length }) : t('painMap.markedHint'))}
    <div class="struct-list">${STRUCTURES_3D.map(({ group, label }) => `<div class="struct"><span class="struct-name">${safe(label)}</span><div class="struct-sides">${[['r', t('common.right')], ['l', t('common.left')]].map(([side, sl]) => {
      const key = `${group}_${side}`;
      const on = marked.includes(key);
      return `<button type="button" class="struct-btn struct-btn--${side}${on ? ' is-on' : ''}" data-action="toggle-structure" data-key="${key}" aria-pressed="${on}" aria-label="${safe(t('painMap.sideAria', { name: label, side: sl.toLowerCase() }))}">${safe(sl)}</button>`;
    }).join('')}</div></div>`).join('')}</div>`;
}
function painMap3d() {
  const views = ['front', 'right', 'left', 'back'].map((id) => [id, t(`painMap.views.${id}`)]);
  const V = (k) => safe(t(`painMap.viewer.${k}`));
  return `<div class="viewer-wrap">
      <div class="viewer" id="viewer3d" tabindex="0" role="group" aria-label="${V('aria')}">
        <div class="viewer-loading" id="viewer-loading"><span class="spinner"></span><span>${V('loading')}</span></div>
        <div class="viewer-tip" id="viewer-tip" hidden></div>
        <div class="viewer-layers" role="group" aria-label="${V('layers')}">
          <button type="button" class="layer-btn${viewerLayers.bone ? ' is-on' : ''}" data-action="layer" data-layer="bone" aria-pressed="${viewerLayers.bone}">${V('bones')}</button>
          <button type="button" class="layer-btn${viewerLayers.muscle ? ' is-on' : ''}" data-action="layer" data-layer="muscle" aria-pressed="${viewerLayers.muscle}">${V('muscles')}</button>
        </div>
        <div class="viewer-zoom"><button type="button" class="vbtn" data-action="zoom" data-dir="in" aria-label="${V('zoomIn')}">${icon('plus')}</button><button type="button" class="vbtn" data-action="zoom" data-dir="out" aria-label="${V('zoomOut')}"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 12h14"/></svg></button></div>
        <div class="viewer-bar">
          <button type="button" class="vbtn" data-action="rotate" data-dir="-1" aria-label="${V('rotateLeft')}">${icon('back')}</button>
          <div class="viewer-views" role="group" aria-label="${safe(t('painMap.viewsAria'))}">${views.map(([id, label]) => `<button type="button" class="view-btn" data-action="view" data-view="${id}">${safe(label)}</button>`).join('')}</div>
          <button type="button" class="vbtn" data-action="rotate" data-dir="1" aria-label="${V('rotateRight')}">${icon('next')}</button>
        </div>
      </div>
      <p class="help viewer-help">${V('help')}</p>
    </div>`;
}
function likert(kind, items, start, scale) {
  const answers = state.habits[kind];
  const done = items.filter((_, i) => answers[start + i] !== '' && answers[start + i] != null).length;
  return `${section(t(kind === 'sleep' ? 'habits.sleep' : 'habits.awake'), '', `<span class="section-hint" data-likert-count="${kind}">${safe(t('common.answeredOf', { done, total: items.length }))}</span>`)}
    <div class="likert" style="--cols:${scale.length}">
      <div class="likert-head" aria-hidden="true"><span>${safe(t('habits.activity'))}</span>${scale.map(s => `<span>${safe(s)}</span>`).join('')}</div>
      ${items.map((text, i) => {
        const n = start + i;
        const path = `habits.${kind}.${n}`;
        const v = answers[n] ?? '';
        return `<div class="likert-row${v !== '' ? ' is-answered' : ''}" role="radiogroup" aria-labelledby="lq-${kind}-${n}"><p class="likert-q" id="lq-${kind}-${n}"><span class="likert-num">${n}</span><span>${safe(text)}</span></p><div class="likert-opts">${scale.map((label, idx) => `<label class="likert-opt"><input type="radio" id="h-${kind}-${n}-${idx}" name="${path}" data-model="${path}" value="${idx}" ${v === String(idx) ? 'checked' : ''}><span class="likert-dot" aria-hidden="true"></span><span class="likert-label">${safe(label)}</span></label>`).join('')}</div></div>`;
      }).join('')}
    </div>`;
}
function stageHabits() {
  return `${stageHeader(t('habits.title'), t('habits.sub'))}
    ${callout(t('habits.callout'))}
    ${likert('sleep', obcSleep(), 1, sleepScale())}
    ${likert('awake', obcAwake(), 3, awakeScale())}
    <div class="grid">${field('habits.notes', t('habits.notes'), { type: 'textarea', span: 12, placeholder: t('habits.notesPlaceholder') })}</div>`;
}
function formatValue(value) {
  if (value == null || value === '') return '—';
  if (Array.isArray(value)) return value.length ? value.map(choiceLabel).join(', ') : '—';
  return String(value);
}
const mm = (v) => (v === '' || v == null ? '—' : `${formatNumber(v)} ${t('common.mm')}`);
function summary(title, stageIndex, rows) {
  const done = stageDone(state, stages[stageIndex].id);
  return `<article class="summary"><header class="summary-head"><h3>${safe(title)}</h3><span class="badge ${done ? 'badge--ok' : 'badge--muted'}">${safe(t(done ? 'common.complete' : 'common.incomplete'))}</span><button type="button" class="btn btn-ghost btn-sm" data-stage="${stageIndex}" aria-label="${safe(t('review.editAria', { title }))}">${icon('edit')}<span>${safe(t('common.edit'))}</span></button></header><dl class="summary-list">${rows.map(([k, v]) => `<div><dt>${safe(k)}</dt><dd>${safe(formatValue(v))}</dd></div>`).join('')}</dl></article>`;
}
function stageReview() {
  const p = getProgress(state);
  const sleepDone = Object.values(state.habits.sleep).filter(Boolean).length;
  const awakeDone = Object.values(state.habits.awake).filter(Boolean).length;
  const palpCount = Object.values(state.palpation.items).reduce((sum, item) => sum + ['right', 'left'].reduce((s, side) => s + metrics().filter(([m]) => item[side][m]).length, 0), 0);
  const pattern = openingPatternLabel(state.symptoms.openingPattern);
  const T = (k, p) => t(`review.${k}`, p);
  const pending = stages.slice(0, -1).map((s, i) => [s, i]).filter(([s]) => !stageDone(state, s.id));
  return `${stageHeader(T('title'), T('sub'))}
    <div class="review-top">
      <div class="ring" style="--p:${p.percent}" role="img" aria-label="${safe(T('percentAria', { percent: p.percent }))}"><span>${p.percent}%</span></div>
      <div><p class="review-title">${safe(pending.length ? T('pending', { count: pending.length }) : T('allDone'))}</p><p class="help">${safe(T('answered', { answered: p.answered, total: p.total }))}</p>
      ${pending.length ? `<div class="chips chips--compact">${pending.map(([s, i]) => `<button type="button" class="chip chip--link" data-stage="${i}">${safe(s.label)} ${icon('next')}</button>`).join('')}</div>` : ''}</div>
    </div>
    <div class="summaries">
      ${summary(t('stages.patient'), 0, [[T('name'), state.identity.name], [t('patient.birthDate'), formatDate(state.identity.birthDate)], [t('patient.sex'), state.identity.sex ? t(`patient.${state.identity.sex}`) : ''], [t('patient.profession'), state.identity.profession], [t('patient.contact'), phoneText(state.identity.contactCountry, state.identity.contact)], [T('age'), state.identity.age ? t('common.years', { count: Number(state.identity.age) }) : ''], [T('date'), formatDate(state.identity.date)], [T('professional'), state.identity.professional]])}
      ${summary(t('stages.symptoms'), 1, [[T('headacheRight'), state.symptoms.headache.right], [T('headacheLeft'), state.symptoms.headache.left], [T('pattern'), pattern]])}
      ${summary(T('movements'), 2, [[t('movement.painFreeOpening'), mm(state.movement.painFreeOpening)], [t('movement.maxOpening'), mm(state.movement.maxOpening)], [T('lateralRL'), `${mm(state.movement.lateralRight)} / ${mm(state.movement.lateralLeft)}`], [t('movement.protrusion'), mm(state.movement.protrusion)]])}
      ${summary(t('stages.palpation'), 3, [[T('answers'), t('common.of', { done: palpCount, total: 66 })], [T('notes'), state.palpation.notes]])}
      ${summary(t('stages.painMap'), 4, [[T('painStructures'), (state.painMap.structures || []).map(structureLabel)], ...(state.painMap.locations.length ? [[T('legacyLocations'), state.painMap.locations.map(id => regions.find(r => r.id === id)?.label || id)]] : []), [T('notes'), state.painMap.notes]])}
      ${summary(t('stages.habits'), 5, [[T('duringSleep'), t('common.of', { done: sleepDone, total: 2 })], [T('duringAwake'), t('common.of', { done: awakeDone, total: 19 })]])}
    </div>
    <div class="review-actions">
      <button class="btn btn-primary btn-lg" data-action="print">${icon('print')}<span>${safe(T('print'))}</span></button>
      <button class="btn btn-secondary btn-lg" data-action="save">${icon('cloud')}<span>${safe(T('saveDrive'))}</span></button>
      <button class="btn btn-ghost" data-action="export-pdf">${icon('download')}<span>${safe(T('exportPdf'))}</span></button>
      <button class="btn btn-ghost btn-danger-text" data-action="delete">${icon('trash')}<span>${safe(T('delete'))}</span></button>
    </div>
    <p class="fineprint">${safe(T('fineprint'))}</p>`;
}
const stageViews = [stagePatient, stageSymptoms, stageMovement, stagePalpation, stagePainMap, stageHabits, stageReview];

// ---------- estrutura do app ----------
function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || 'F') + (parts.length > 1 ? parts.at(-1)[0] : '')).toUpperCase();
}
const brDate = (iso) => formatDate(iso);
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
    { action: 'focus-assessment', icon: 'clipboard', label: t('nav.currentForm'), active: view === 'form' },
    { action: 'show-list', icon: 'users', label: t('nav.patients'), active: view === 'list' },
    { action: 'new-form', icon: 'plus', label: t('nav.newForm'), active: false },
  ];
}
function sidebar() {
  return `<aside class="sidebar" aria-label="${safe(t('nav.menu'))}">
    <div class="sidebar-brand">${brandMark()}<div class="brand-text"><span class="brand-name">${APP_NAME}</span><span class="brand-sub">${safe(t('brand.sub'))}</span></div></div>
    <nav class="sidenav" aria-label="${safe(t('nav.main'))}">${navItems().map(n => `<button type="button" class="sidenav-item${n.active ? ' is-active' : ''}" data-action="${n.action}" ${n.active ? 'aria-current="page"' : ''} title="${safe(n.label)}">${icon(n.icon)}<span class="sidenav-label">${safe(n.label)}</span></button>`).join('')}</nav>
    <div class="sidebar-spacer"></div>
    <div class="drive-card">${icon('drive')}<div><strong>Google Drive</strong><span>${safe(t('nav.driveCardText'))}</span></div></div>
    <button type="button" class="account" data-action="account" title="${safe(t('nav.account'))}">${avatar(user)}<span class="account-text"><span class="account-name">${safe(user?.name || t('nav.googleAccount'))}</span><span class="account-email">${safe(user?.email || '')}</span></span>${icon('chevronDown', 'account-chevron')}</button>
  </aside>`;
}
function appbar(title) {
  return `<header class="appbar">${brandMark('brand-mark--sm')}<span class="appbar-title">${safe(title)}</span>${view === 'form' ? syncPill() : ''}<button type="button" class="appbar-account" data-action="account" aria-label="${safe(t('nav.accountAria'))}">${avatar(user, 'avatar--sm')}</button></header>`;
}
function tabbar() {
  return `<nav class="tabbar" aria-label="${safe(t('nav.main'))}">${navItems().map(n => `<button type="button" class="tab${n.active ? ' is-active' : ''}" data-action="${n.action}" ${n.active ? 'aria-current="page"' : ''}>${icon(n.icon)}<span>${safe(n.label)}</span></button>`).join('')}<button type="button" class="tab" data-action="account">${icon('user')}<span>${safe(t('nav.account'))}</span></button></nav>`;
}

function renderLogin() {
  const last = auth.lastUser();
  const L = (k, p) => t(`login.${k}`, p);
  app.innerHTML = `<div class="login">
    <section class="login-hero" aria-hidden="true">
      <div class="login-hero-brand">${brandMark('brand-mark--lg')}<span>${APP_NAME}</span></div>
      <p class="login-hero-title">${safe(L('heroTitle'))}</p>
      <ul class="login-steps"><li><span>1</span>${safe(L('step1'))}</li><li><span>2</span>${safe(L('step2'))}</li><li><span>3</span>${safe(L('step3'))}</li></ul>
    </section>
    <main class="login-main" id="main">
      <div class="login-card">
        <div class="login-top">${languageButton('login-lang')}</div>
        <div class="login-brand">${brandMark()}<div class="brand-text"><span class="brand-name">${APP_NAME}</span><span class="brand-sub">${safe(t('brand.sub'))}</span></div></div>
        <h1>${last ? (last.name ? safe(L('welcomeBackName', { name: last.name.split(' ')[0] })) : safe(L('welcomeBack'))) : safe(L('title'))}</h1>
        <p class="lede">${safe(L('lede'))}</p>
        <button class="btn btn-google btn-lg btn-block" data-action="sign-in" ${busy ? 'disabled aria-busy="true"' : ''}>${busy ? '<span class="spinner" aria-hidden="true"></span>' : googleLogo()}<span>${busy ? safe(busy) : last ? safe(L('continueAs', { who: last.email || last.name })) : safe(L('signIn'))}</span></button>
        ${last ? `<button class="btn btn-ghost btn-block" data-action="switch-account">${safe(L('switchAccount'))}</button>` : ''}
        <ul class="assurances">
          <li>${icon('lock')}<span>${L('assureData')}</span></li>
          <li>${icon('drive')}<span>${safe(L('assureScope'))}</span></li>
        </ul>
        <p class="login-legal"><a href="./privacidade.html" target="_blank" rel="noopener">${safe(L('privacy'))}</a></p>
      </div>
    </main>
  </div><div id="toast-root" class="toast-root" role="status" aria-live="polite"></div>`;
}

function renderProfile() {
  const first = profileFirstTime;
  const suggestion = profile?.professional || user?.name || '';
  const P = (k) => t(`profile.${k}`);
  app.innerHTML = `<div class="login login--single">
    <main class="login-main" id="main">
      <form class="login-card" id="profile-form" novalidate>
        <div class="login-brand">${brandMark()}<div class="brand-text"><span class="brand-name">${APP_NAME}</span><span class="brand-sub">${safe(t('brand.sub'))}</span></div></div>
        <h1>${safe(P(first ? 'titleFirst' : 'title'))}</h1>
        <p class="lede">${P('lede')}</p>
        <div class="field"><label class="label" for="profile-name">${safe(P('fullName'))}<span class="req" aria-hidden="true">*</span></label>
          <input class="input" id="profile-name" name="professional" type="text" autocomplete="name" autocapitalize="words" value="${safe(suggestion)}" placeholder="${safe(P('placeholder'))}" aria-required="true" aria-describedby="profile-help">
          <p class="help" id="profile-help">${safe(P('help'))}</p>
          <p class="field-error" id="profile-error" role="alert" hidden>${safe(P('error'))}</p></div>
        <button class="btn btn-primary btn-lg btn-block" type="submit" ${busy ? 'disabled aria-busy="true"' : ''}>${busy ? '<span class="spinner" aria-hidden="true"></span>' : ''}<span>${busy ? safe(busy) : safe(P(first ? 'saveContinue' : 'save'))}</span></button>
        ${first ? '' : `<button class="btn btn-ghost btn-block" type="button" data-action="profile-cancel">${safe(t('common.cancel'))}</button>`}
        <p class="help profile-note">${icon('drive')}<span>${P('note')}</span></p>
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
  busy = t('common.saving'); renderProfile();
  try { await drive.saveProfile(profile); }
  catch (e) { console.warn('Perfil salvo só neste aparelho por enquanto', e); profilePending = true; }
  busy = '';
  const first = profileFirstTime;
  profileFirstTime = false;
  showList();
  showToast(first ? t('toast.profileFirst', { name: name.split(' ')[0] }) : t('toast.profileUpdated'));
}

function listSkeleton() {
  return Array.from({ length: 4 }, () => `<div class="row row--skeleton" aria-hidden="true"><span class="sk sk-avatar"></span><span class="sk sk-line"></span><span class="sk sk-line sk-short"></span></div>`).join('');
}
function renderList() {
  const term = listQuery.trim().toLowerCase();
  const items = (forms || []).filter(f => !term || f.name.toLowerCase().includes(term));
  const draft = loadDraft();
  const unsynced = draft && !draft.meta.driveFileId && String(draft.identity.name).trim();
  const L = (k, p) => t(`list.${k}`, p);
  let body;
  if (forms === null && !listError) body = listSkeleton();
  else if (listError) body = `<div class="empty">${icon('cloudOff', 'empty-icon')}<p class="empty-title">${safe(L('loadError'))}</p><p class="help">${safe(listError)}</p><button class="btn btn-secondary" data-action="refresh-list">${icon('refresh')}<span>${safe(L('retry'))}</span></button></div>`;
  else if (!items.length) body = term
    ? `<div class="empty">${icon('search', 'empty-icon')}<p class="empty-title">${safe(L('noResults'))}</p><p class="help">${safe(L('noResultsHelp', { query: listQuery }))}</p></div>`
    : `<div class="empty">${icon('clipboard', 'empty-icon')}<p class="empty-title">${safe(L('empty'))}</p><p class="help">${safe(L('emptyHelp'))}</p><button class="btn btn-primary" data-action="new-form">${icon('plus')}<span>${safe(t('nav.newForm'))}</span></button></div>`;
  else body = `<div class="rows-head" aria-hidden="true"><span>${safe(L('colPatient'))}</span><span>${safe(L('colEvaluation'))}</span><span>${safe(L('colModified'))}</span><span></span></div>${items.map(f => {
    const modified = formatDateTime(f.modifiedTime);
    return `<article class="row"><button type="button" class="row-main" data-action="open-form" data-file="${safe(f.fileId)}">${avatar({ name: f.name })}<span class="row-text"><span class="row-name">${safe(f.name)}</span><span class="row-meta">${safe(L('rowMeta', { date: brDate(f.date), modified }))}</span></span></button><span class="row-col">${safe(brDate(f.date))}</span><span class="row-col">${safe(modified)}</span><span class="row-actions"><button type="button" class="btn btn-icon btn-ghost" data-action="print-form" data-file="${safe(f.fileId)}" aria-label="${safe(L('printAria', { name: f.name }))}" title="${safe(L('print'))}">${icon('print')}</button><button type="button" class="btn btn-icon btn-ghost row-open" data-action="open-form" data-file="${safe(f.fileId)}" aria-label="${safe(L('openAria', { name: f.name }))}" title="${safe(L('open'))}">${icon('next')}</button></span></article>`;
  }).join('')}`;
  const count = forms ? L('count', { count: forms.length }) : t('common.loading');
  return `<div class="page">
    <header class="page-header">
      <div><p class="eyebrow">${icon('drive')}${safe(L('folder'))}</p><h1 class="page-title">${safe(L('title'))}</h1><p class="lede">${safe(count)}</p></div>
      <div class="page-actions"><button class="btn btn-primary" data-action="new-form">${icon('plus')}<span>${safe(t('nav.newForm'))}</span></button></div>
    </header>
    ${unsynced ? callout(`${L('unsynced', { name: safe(draft.identity.name) })} <button class="link" data-action="focus-assessment">${safe(L('openAndSave'))}</button>`, 'warn') : ''}
    <div class="toolbar">
      <label class="search">${icon('search')}<span class="sr-only">${safe(L('searchLabel'))}</span><input class="input" id="list-search" type="search" placeholder="${safe(L('searchPlaceholder'))}" value="${safe(listQuery)}" autocomplete="off" enterkeyhint="search"></label>
      <button class="btn btn-secondary btn-icon-text" data-action="refresh-list" title="${safe(L('refreshTitle'))}">${icon('refresh')}<span>${safe(L('refresh'))}</span></button>
    </div>
    <section class="rows" aria-label="${safe(L('rowsAria'))}" aria-busy="${forms === null && !listError}">${body}</section>
  </div>`;
}

function stepNav(progress) {
  const stepOf = t('stages.stepOf', { n: currentStage + 1, total: stages.length });
  return `<nav class="steps" aria-label="${safe(t('form.stepsAria'))}">
    <div class="steps-progress"><span class="steps-progress-label">${safe(t('form.progress'))}</span><strong id="progress-percent">${progress.percent}%</strong><span class="bar"><span class="bar-fill" id="progress-fill" style="width:${progress.percent}%"></span></span></div>
    <ol class="steps-list">${stages.map((stage, index) => {
      const active = currentStage === index;
      const done = stageDone(state, stage.id);
      return `<li><button type="button" class="step${active ? ' is-active' : ''}${done ? ' is-done' : ''}" data-stage="${index}" ${active ? 'aria-current="step"' : ''}><span class="step-num">${done ? icon('check') : index + 1}</span><span class="step-label">${safe(stage.label)}</span></button></li>`;
    }).join('')}</ol>
    <button type="button" class="steps-compact" data-action="steps-sheet" aria-label="${safe(t('form.stepsCompactAria', { n: currentStage + 1, total: stages.length, name: stages[currentStage].label }))}">
      <span class="steps-compact-text"><span class="steps-compact-kicker">${safe(stepOf)}</span><strong>${safe(stages[currentStage].label)}</strong></span>
      <span class="segments" aria-hidden="true">${stages.map((s, i) => `<span class="seg${i === currentStage ? ' is-active' : ''}${stageDone(state, s.id) ? ' is-done' : ''}"></span>`).join('')}</span>
      ${icon('chevronDown')}
    </button>
  </nav>`;
}
function stageActions() {
  const last = currentStage === stages.length - 1;
  return `<div class="stage-actions">
    <button type="button" class="btn btn-secondary" data-action="previous" ${currentStage === 0 ? 'disabled' : ''}>${icon('back')}<span>${safe(t('form.previous'))}</span></button>
    <span class="stage-actions-hint">${currentStage + 1} / ${stages.length}</span>
    ${last
      ? `<button type="button" class="btn btn-primary" data-action="print">${icon('print')}<span>${safe(t('form.printForm'))}</span></button>`
      : `<button type="button" class="btn btn-primary" data-action="next"><span>${safe(t(currentStage === stages.length - 2 ? 'form.toReview' : 'form.next'))}</span>${icon('next')}</button>`}
  </div>`;
}
function renderForm() {
  const progress = getProgress(state);
  const meta = [state.identity.age ? safe(t('common.years', { count: Number(state.identity.age) })) : '', state.identity.date ? safe(t('form.evaluationOn', { date: brDate(state.identity.date) })) : ''].filter(Boolean);
  return `<div class="page page--form">
    <header class="form-header">
      <div class="form-heading"><p class="eyebrow">${safe(t('form.eyebrow'))}</p><h1 class="page-title" id="form-title" data-bind="name">${safe(state.identity.name || t('form.newAssessment'))}</h1>
        <div class="form-meta">${meta.map(m => `<span class="meta">${m}</span>`).join('')}${syncPill()}</div></div>
      <div class="page-actions"><button class="btn btn-secondary" data-action="save">${icon('cloud')}<span>${safe(t('form.save'))}</span></button><button class="btn btn-primary" data-action="print">${icon('print')}<span>${safe(t('form.print'))}</span></button></div>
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
  return `${label} ${t(side === 'r' ? 'common.rightShort' : 'common.leftShort')}`;
}
function pinMarkup(key, pos) {
  return `<span class="atlas-pin" data-x="${pos.x}" data-y="${pos.y}">${safe(shortLabel(key))}</span>`;
}
// Distribui as etiquetas para não ficarem uma por cima da outra; a haste liga cada uma ao seu ponto.
function layoutPins(box) {
  const W = box.clientWidth, H = box.clientHeight;
  const pins = [...box.querySelectorAll('.atlas-pin')];
  box.querySelector('svg')?.remove();
  if (!W || !H || !pins.length) return;
  const base = box.getBoundingClientRect();
  const cap = box.parentElement.querySelector('.atlas-caption')?.getBoundingClientRect();
  const obstacles = cap ? [{ x: cap.left - base.left, y: cap.top - base.top, w: cap.width, h: cap.height }] : [];
  const items = pins.map((el) => ({ ax: +el.dataset.x * W, ay: +el.dataset.y * H, w: el.offsetWidth, h: el.offsetHeight }));
  const rects = placeLabels(items, { width: W, height: H, obstacles });
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'atlas-leaders');
  pins.forEach((el, i) => {
    const r = rects[i], { ax, ay } = items[i];
    el.style.left = `${r.x}px`; el.style.top = `${r.y}px`;
    const p = nearestPoint(r, ax, ay);
    const line = document.createElementNS(NS, 'line');
    Object.entries({ x1: ax, y1: ay, x2: p.x, y2: p.y }).forEach(([k, v]) => line.setAttribute(k, v.toFixed(1)));
    const dot = document.createElementNS(NS, 'circle');
    Object.entries({ cx: ax, cy: ay, r: 3.5 }).forEach(([k, v]) => dot.setAttribute(k, v.toFixed(1)));
    svg.append(line, dot);
  });
  box.prepend(svg);
}
let pinsObserver = null;
async function mountAtlasIfNeeded() {
  const canvas = document.querySelector('#atlas-canvas');
  if (!canvas) return;
  const flat = await import('./anatomy/flat.js');
  const draw = (view) => {
    flat.paint(canvas, view, state.painMap.structures || [], atlasHover);
    const pins = document.querySelector('#atlas-pins');
    if (pins) { pins.innerHTML = (state.painMap.structures || []).filter((k) => view.visible.has(k)).map((k) => pinMarkup(k, view.visible.get(k))).join(''); layoutPins(pins); }
  };
  const cached = flat.readyView(atlasView);
  if (cached) draw(cached); else canvas.parentElement.classList.add('is-loading');
  let view;
  try { view = await flat.loadView(atlasView); } catch (error) { console.error(error); canvas.parentElement.classList.remove('is-loading'); return; }
  if (!document.body.contains(canvas)) return;
  canvas.parentElement.classList.remove('is-loading');
  if (!cached) draw(view);
  // Refaz a distribuição das etiquetas quando a ilustração muda de tamanho (girar o aparelho, janela).
  pinsObserver?.disconnect();
  const pinsBox = document.querySelector('#atlas-pins');
  if (pinsBox && 'ResizeObserver' in window) {
    let lastW = 0, lastH = 0;
    pinsObserver = new ResizeObserver(() => {
      if (!document.body.contains(pinsBox)) { pinsObserver.disconnect(); return; }
      if (pinsBox.clientWidth === lastW && pinsBox.clientHeight === lastH) return;
      lastW = pinsBox.clientWidth; lastH = pinsBox.clientHeight;
      layoutPins(pinsBox);
    });
    pinsObserver.observe(pinsBox);
  }
  document.fonts?.ready.then(() => { if (document.body.contains(pinsBox)) layoutPins(pinsBox); });
  const toFrac = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  canvas.addEventListener('click', (e) => {
    const key = flat.pickAt(view, ...toFrac(e), e.pointerType === 'mouse' ? 6 : 16);
    if (!key) return;
    atlasHover = null;
    toggleStructure(key);
    showToast(t(state.painMap.structures.includes(key) ? 'toast.marked' : 'toast.unmarked', { name: structureLabel(key) }));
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
      onToggle: (key) => { toggleStructure(key); showToast(t(state.painMap.structures.includes(key) ? 'toast.marked' : 'toast.unmarked', { name: structureLabel(key) })); },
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
    if (loading) loading.innerHTML = `${icon('alert')}<span>${safe(t('painMap.viewer.error'))}</span>`;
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
  if (view === 'boot') { app.innerHTML = `<div class="boot">${brandMark('brand-mark--lg')}<span class="spinner" aria-label="${safe(t('common.loading'))}"></span></div>`; return; }
  if (view === 'login') { renderLogin(); return; }
  if (view === 'profile') { renderProfile(); return; }
  const key = focusKey(document.activeElement);
  // Redesenhar a tela não pode mudar a rolagem (o Safari/WebKit volta ao topo ao trocar o conteúdo).
  const scrollY = window.scrollY;
  const title = view === 'list' ? t('list.title') : (state.identity.name || t('form.newAssessment'));
  app.innerHTML = `<a class="skip-link" href="#main">${safe(t('nav.skip'))}</a><div class="shell">${sidebar()}${appbar(title)}<main class="main" id="main">${view === 'list' ? renderList() : renderForm()}</main>${tabbar()}</div><div id="toast-root" class="toast-root" role="status" aria-live="polite"></div>`;
  mountViewerIfNeeded();
  mountAtlasIfNeeded();
  if (key) {
    const el = document.querySelector(key);
    if (el) { el.focus({ preventScroll: true }); if (el.id === 'list-search') el.setSelectionRange(el.value.length, el.value.length); }
  }
  if (Math.abs(window.scrollY - scrollY) > 1) window.scrollTo({ top: scrollY, behavior: 'instant' });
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
  document.querySelectorAll('.segments .seg').forEach((seg, index) => seg.classList.toggle('is-done', stageDone(state, stages[index].id)));
}
/** Hábitos orais: marca a resposta sem redesenhar a etapa (a tela fica onde está). */
function updateHabitInPlace(input) {
  input.closest('.likert-row')?.classList.add('is-answered');
  const kind = input.dataset.model.split('.')[1];
  const radios = [...document.querySelectorAll(`input[type="radio"][name^="habits.${kind}."]`)];
  const total = new Set(radios.map(r => r.name)).size;
  const done = new Set(radios.filter(r => r.checked).map(r => r.name)).size;
  const counter = document.querySelector(`[data-likert-count="${kind}"]`);
  if (counter) counter.textContent = t('common.answeredOf', { done, total });
  updateProgress();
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
    for (const side of ['right', 'left']) for (const [metric] of metrics()) {
      if (!state.palpation.items[item.id][side][metric]) state.palpation.items[item.id][side][metric] = 'N';
    }
  }
  persist(); render();
  showToast(t('toast.filledNo'));
}
function openAccount() {
  const A = (k) => t(`account.${k}`);
  const lang = languageInfo();
  sheet({
    title: A('title'),
    content: `<div class="account-sheet">${avatar(user, 'avatar--lg')}<div><p class="account-name">${safe(user?.name || t('nav.googleAccount'))}</p><p class="help">${safe(user?.email || '')}</p></div></div>
      <div class="account-pro"><div><p class="label">${safe(A('namesOnForms'))}</p><p class="account-pro-name">${safe(profile?.professional || '—')}</p></div><button class="btn btn-secondary btn-sm" data-sheet-action="edit-profile">${icon('edit')}<span>${safe(A('change'))}</span></button></div>
      <div class="account-pro"><div><p class="label">${safe(A('language'))}</p><p class="account-pro-name" lang="${lang.code}">${safe(lang.name)}</p></div><button class="btn btn-secondary btn-sm" data-sheet-action="language" aria-label="${safe(`${A('language')}: ${lang.name}. ${A('change')}`)}">${icon('globe')}<span>${safe(A('change'))}</span></button></div>
      ${callout(A('driveCallout'), 'drive')}
      <button class="btn btn-secondary btn-block" data-sheet-action="sign-out">${icon('logout')}<span>${safe(A('signOut'))}</span></button>`,
    onAction: (action) => {
      if (action === 'sign-out') signOut();
      if (action === 'edit-profile') { profileFirstTime = false; view = 'profile'; render(); }
      if (action === 'language') openLanguageSheet();
    },
  });
}
/** Botão compacto de idioma (tela de login): mostra o código e abre a lista. */
function languageButton(cls = '') {
  const lang = languageInfo();
  return `<button type="button" class="lang-btn ${cls}" data-action="language" aria-label="${safe(`${t('account.language')}: ${lang.name}`)}">${icon('globe')}<span lang="${lang.code}">${safe(lang.name)}</span>${icon('chevronDown')}</button>`;
}
/** Lista de idiomas com busca. Cada idioma aparece no próprio nome ("Deutsch", "日本語"). */
function openLanguageSheet() {
  const A = (k) => t(`account.${k}`);
  const now = getLanguage();
  const items = availableLanguages();
  const d = sheet({
    title: A('languageTitle'),
    content: `<p class="help lang-help">${safe(A('languageHelp'))}</p>
      ${items.length > 8 ? `<label class="search lang-search">${icon('search')}<span class="sr-only">${safe(A('languageSearch'))}</span><input class="input" type="search" placeholder="${safe(A('languageSearch'))}" autocomplete="off" data-lang-filter></label>` : ''}
      <ul class="lang-list" role="listbox" aria-label="${safe(A('languageTitle'))}">${items.map((l) => `<li><button type="button" role="option" class="lang-option${l.code === now ? ' is-on' : ''}" aria-selected="${l.code === now}" data-sheet-action="pick-language" data-code="${l.code}" data-search="${safe(`${l.name} ${l.english} ${l.code}`.toLowerCase())}"><span class="lang-name" lang="${l.code}">${safe(l.name)}</span><span class="lang-en">${safe(l.english)}</span>${l.code === now ? icon('check') : ''}</button></li>`).join('')}</ul>
      <p class="help lang-empty" hidden>${safe(A('languageNone'))}</p>`,
    onAction: async (action, data) => {
      if (action !== 'pick-language' || data.code === now) return;
      const code = await setLanguage(data.code);
      showToast(t('toast.languageChanged', { name: languageInfo(code).name }));
    },
  });
  const filter = d.querySelector('[data-lang-filter]');
  filter?.addEventListener('input', () => {
    const q = filter.value.trim().toLowerCase();
    let shown = 0;
    d.querySelectorAll('.lang-option').forEach((b) => { const ok = !q || b.dataset.search.includes(q); b.parentElement.hidden = !ok; if (ok) shown++; });
    d.querySelector('.lang-empty').hidden = shown > 0;
  });
  (d.querySelector('.lang-option.is-on') || d.querySelector('.lang-option'))?.focus();
}
function openStepsSheet() {
  sheet({
    title: t('form.stepsSheet'),
    content: `<ol class="sheet-steps">${stages.map((stage, index) => {
      const done = stageDone(state, stage.id);
      return `<li><button type="button" class="step${index === currentStage ? ' is-active' : ''}${done ? ' is-done' : ''}" data-sheet-action="goto" data-index="${index}"><span class="step-num">${done ? icon('check') : index + 1}</span><span class="step-label">${safe(stage.label)}</span><span class="step-state">${safe(done ? t('common.complete') : index === currentStage ? t('common.current') : '')}</span></button></li>`;
    }).join('')}</ol>`,
    onAction: (action, data) => { if (action === 'goto') goTo(Number(data.index)); },
  });
}

// ---- fluxo de sessão e fichas
async function painMapImages(target) {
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
  return images;
}
async function printWithImages(target) {
  await printForm(target, { images: await painMapImages(target) });
}
let exportingPdf = false;
async function exportPdfFile() {
  if (exportingPdf) return;
  exportingPdf = true;
  const button = document.querySelector('[data-action="export-pdf"]');
  button?.setAttribute('aria-busy', 'true'); if (button) button.disabled = true;
  showToast(t('toast.generatingPdf'));
  try {
    const { exportPdf } = await import('./pdf.js');
    const done = await exportPdf(state, { images: await painMapImages(state) });
    if (done) showToast(t('toast.pdfDone'));
  } catch (error) {
    console.error(error);
    showToast(t('toast.pdfError'), 'error');
  } finally {
    exportingPdf = false;
    button?.removeAttribute('aria-busy'); if (button) button.disabled = false;
  }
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
  showToast(t(andPrint ? 'toast.preparingPrint' : 'toast.openingForm'));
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
  if (view === 'login') { busy = t('login.preparing'); render(); }
  const hasProfile = await ensureProfile();
  busy = '';
  if (!draft) state = freshState();
  if (!hasProfile) { profileFirstTime = true; view = 'profile'; render(); return; }
  showList();
  if (draft && !draft.meta.driveFileId && String(draft.identity.name).trim()) syncToDrive(false);
}
async function signIn() {
  busy = t('login.connecting'); render();
  try { await afterSignIn(await auth.signIn()); }
  catch (error) { busy = ''; render(); showToast(friendlyError(error), 'error'); }
}
async function signOut() {
  const D = (k, p) => t(`dialogs.${k}`, p);
  const ok = await confirmDialog({ title: D('signOutTitle'), body: D('signOutBody'), confirmLabel: D('signOutConfirm') });
  if (!ok) return;
  await flushPending();
  // Dados de paciente não ficam no aparelho depois de sair (computador compartilhado, LGPD).
  // Se algo não chegou ao Drive (sem internet, ficha sem nome), avisa antes de apagar.
  if (syncStatus === 'dirty' || syncStatus === 'error' || syncStatus === 'offline') {
    const discard = await confirmDialog({
      title: D('unsavedTitle'),
      body: D('unsavedBody'),
      confirmLabel: D('discard'), danger: true,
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
  const ok = await confirmDialog({ title: t('dialogs.deleteTitle', { name: state.identity.name || t('dialogs.unnamed') }), body: t('dialogs.deleteBody'), confirmLabel: t('dialogs.deleteConfirm'), danger: true });
  if (!ok) return;
  clearTimeout(driveTimer);
  try {
    if (state.meta.driveFileId) await drive.trashForm(state.meta.driveFileId);
    localStorage.removeItem(draftKey());
    state = freshState(); forms = null; showToast(t('toast.formDeleted')); showList();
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
    const name = String(value).trim() || t('form.newAssessment');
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
  // A idade sai da data de nascimento (na data da avaliação).
  if ((input.dataset.model === 'identity.birthDate' || input.dataset.model === 'identity.date') && state.identity.birthDate) {
    const age = ageAt(state.identity.birthDate, state.identity.date || new Date().toISOString().slice(0, 10));
    if (age !== '') state.identity.age = age;
  }
  persist();
  if (input.type === 'radio' && input.dataset.model.startsWith('habits.')) { updateHabitInPlace(input); return; }
  if (input.type === 'radio' || input.type === 'date' || input.dataset.model === 'identity.age' || input.dataset.model === 'identity.contactCountry') render();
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
    case 'export-pdf': exportPdfFile(); break;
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
    case 'language': openLanguageSheet(); break;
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

// Trocou o idioma: redesenha a tela atual (o 3D e a ilustração são montados de novo).
onLanguageChange(() => { render(); });

async function boot() {
  render();
  const session = await auth.resume();
  if (session) await afterSignIn(session);
  else { view = 'login'; render(); }
}
boot();
