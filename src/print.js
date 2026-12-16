// Ficha completa para impressão (A4), para arquivar no fichário físico.
// O mesmo HTML serve ao navegador/macOS (impresso dentro da página) e ao Android/iOS (plugin de impressão).
import {
  APP_NAME, obcSleep, obcAwake, palpationGroups, regions, sleepScale, awakeScale,
  openingPatternLabel, choiceLabel, faceSvgMarkup,
} from './core.js';
import { isNative, isTauri } from './platform.js';
import { structureLabel, anatomyCredit } from './anatomy/structures.js';
import { phoneText } from './dial-codes.js';
import { t, formatDate, formatNumber, getLanguage, languageInfo } from './i18n/index.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const list = (v) => (Array.isArray(v) && v.length ? v.map(choiceLabel).join(', ') : '—');
const val = (v, suffix = '') => (v === '' || v == null ? '—' : `${typeof v === 'number' || /^\d+(\.\d+)?$/.test(String(v)) ? formatNumber(v) : v}${suffix}`);
const brDate = (iso) => formatDate(iso);
const notes = (title, text) => (String(text || '').trim() ? `<div class="p-notes"><b>${esc(title)}:</b> ${esc(text)}</div>` : '');
const yn = (v) => (v === 'S' ? t('common.yes') : v === 'N' ? t('common.no') : '—');

export const PRINT_CSS = `
@page{size:A4;margin:14mm 13mm 16mm}
.p-doc{font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;color:#1d2b36;font-size:9.5pt;line-height:1.35}
.p-head{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #1b3042;padding-bottom:6px;margin-bottom:10px}
.p-brand{font-size:15pt;font-weight:800;color:#1b3042;letter-spacing:-.3px}.p-brand small{display:block;font-size:8pt;font-weight:600;color:#187c78;letter-spacing:.6px;text-transform:uppercase}
.p-meta{text-align:right;font-size:8pt;color:#51626f}
.p-id{display:grid;grid-template-columns:3fr 1fr 1.3fr;gap:4px 12px;border:1px solid #c9d3da;border-radius:6px;padding:7px 9px;margin-bottom:8px}
.p-id div{font-size:8pt;color:#51626f}.p-id b{display:block;font-size:10pt;color:#1d2b36;font-weight:650}
.p-sec{break-inside:avoid;margin-top:9px}
.p-sec h2{font-size:10pt;color:#fff;background:#1b3042;padding:3px 8px;margin:0 0 5px;border-radius:3px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.p-sec h2{display:flex;justify-content:space-between;align-items:baseline}.p-who{font-size:8pt;font-weight:500;opacity:.85}
.p-sec h3{font-size:9pt;margin:6px 0 3px;color:#187c78}
.p-table{width:100%;border-collapse:collapse;font-size:8.5pt}
.p-table th,.p-table td{border:1px solid #c9d3da;padding:3px 5px;text-align:center;vertical-align:top}
.p-table th{background:#eef3f5;font-weight:700;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.p-table td:first-child,.p-table th:first-child{text-align:left}
.p-grid2{display:grid;grid-template-columns:1fr 1fr;gap:4px 14px}
.p-row{display:flex;gap:6px}.p-row span{color:#51626f;min-width:38%}.p-row b{font-weight:600}
.p-notes{margin-top:4px;font-size:8.5pt;padding:4px 6px;background:#f5f8f9;border-left:3px solid #187c78;-webkit-print-color-adjust:exact;print-color-adjust:exact;white-space:pre-wrap}
.p-map{display:grid;grid-template-columns:110px 1fr;gap:12px;align-items:start}
.p-map svg{width:110px;height:176px}.p-map .figure-outline{fill:#fff;stroke:#8fa3ab;stroke-width:2}.p-map .figure-line{fill:none;stroke:#b8c7cc;stroke-width:1.2}.p-map .marker{fill:#d67862;stroke:#fff;stroke-width:2;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.p-obc td:nth-child(1){width:4%;text-align:center}.p-obc td:nth-child(2){text-align:left}.p-obc td:nth-child(3){width:26%}
.p-3d{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:6px}.p-3d figure{margin:0;text-align:center;border:1px solid #c9d3da;border-radius:6px;padding:4px}.p-3d img{width:100%;height:auto;display:block}.p-3d figcaption{font-size:7.5pt;color:#51626f}
.p-credit{font-size:6.5pt;color:#7a8892;margin-top:3px}
.p-foot{margin-top:12px;font-size:7pt;color:#7a8892;text-align:center}
`;


export function buildPrintBody(state, { images = null } = {}) {
  const s = state.symptoms;
  const m = state.movement;
  const pattern = openingPatternLabel(s.openingPattern) || '—';
  const moveRow = (label, value, pain) => `<tr><td>${esc(label)}</td><td>${esc(val(value, ` ${t('common.mm')}`))}</td><td>${esc(pain ? list(pain.right) : '')}</td><td>${esc(pain ? list(pain.left) : '')}</td></tr>`;
  const palpRows = (items) => items.map((it) => {
    const r = state.palpation.items[it.id] || { right: {}, left: {} };
    return `<tr><td>${esc(it.label)}</td>${['right', 'left'].map((side) => ['pain', 'referred', 'spread'].map((k) => `<td>${yn(r[side]?.[k])}</td>`).join('')).join('')}</tr>`;
  }).join('');
  const obcRows = (items, start, kind, scale) => items.map((text, i) => {
    const n = start + i;
    const answer = state.habits[kind][n];
    return `<tr><td>${n}</td><td>${esc(text)}</td><td>${answer === '' || answer == null ? '—' : esc(scale[Number(answer)])}</td></tr>`;
  }).join('');
  const who = `<span class="p-who">${esc(state.identity.name || '')}${state.identity.date ? ` · ${esc(brDate(state.identity.date))}` : ''}</span>`;
  const structures = (state.painMap.structures || []).map(structureLabel);
  const marked = state.painMap.locations.map((id) => regions.find((r) => r.id === id)?.label || id);
  const L = (k, p) => esc(t(`print.${k}`, p));
  const age = state.identity.age === '' || state.identity.age == null ? '—' : t('common.years', { count: Number(state.identity.age), n: state.identity.age });
  const info = languageInfo();

  return `<article class="p-doc" lang="${getLanguage()}" dir="${info.dir || 'ltr'}">
  <header class="p-head"><div class="p-brand">${APP_NAME}<small>${L('subtitle')}</small></div><div class="p-meta">${L('formOf', { date: brDate(state.identity.date) })}</div></header>
  <section class="p-id">
    <div>${L('patient')}<b>${esc(state.identity.name || '—')}</b></div><div>${L('age')}<b>${esc(age)}</b></div><div>${L('evalDate')}<b>${esc(brDate(state.identity.date))}</b></div>
    <div>${L('birthDate')}<b>${esc(state.identity.birthDate ? brDate(state.identity.birthDate) : '—')}</b></div><div>${L('sex')}<b>${esc(state.identity.sex ? t(`patient.${state.identity.sex}`) : '—')}</b></div><div>${L('profession')}<b>${esc(state.identity.profession || '—')}</b></div>
    <div>${L('professional')}<b>${esc(state.identity.professional || '—')}</b></div><div style="grid-column:2/-1">${L('contact')}<b>${esc(phoneText(state.identity.contactCountry, state.identity.contact) || '—')}</b></div>
  </section>
  ${notes(t('print.initialNotes'), state.identity.notes)}

  <section class="p-sec"><h2>${L('symptoms')}${who}</h2>
    <table class="p-table"><thead><tr><th></th><th>${esc(t('common.rightSide'))}</th><th>${esc(t('common.leftSide'))}</th></tr></thead><tbody>
      <tr><td>${L('headache30')}</td><td>${esc(list(s.headache.right))}${s.headache.otherRight ? ` — ${esc(s.headache.otherRight)}` : ''}</td><td>${esc(list(s.headache.left))}${s.headache.otherLeft ? ` — ${esc(s.headache.otherLeft)}` : ''}</td></tr>
      <tr><td>${L('soundsOpen')}</td><td>${esc(list(s.sounds.openRight))}</td><td>${esc(list(s.sounds.openLeft))}</td></tr>
      <tr><td>${L('soundsLateral')}</td><td>${esc(list(s.sounds.lateralRight))}</td><td>${esc(list(s.sounds.lateralLeft))}</td></tr>
      <tr><td>${L('locking')}</td><td>${esc(list(s.locking.right))}</td><td>${esc(list(s.locking.left))}</td></tr>
    </tbody></table>
    <div class="p-row" style="margin-top:4px"><span>${L('pattern')}</span><b>${esc(pattern)}</b></div>
    ${notes(t('print.notes'), s.notes)}
  </section>

  <section class="p-sec"><h2>${L('movement')}${who}</h2>
    <div class="p-row"><span>${L('toothRef')}</span><b>${esc(m.toothReference || '—')}</b></div>
    <table class="p-table" style="margin-top:4px"><thead><tr><th>${L('movementCol')}</th><th>${L('measure')}</th><th>${L('painRight')}</th><th>${L('painLeft')}</th></tr></thead><tbody>
      ${moveRow(t('movement.painFreeOpening'), m.painFreeOpening)}
      ${moveRow(t('movement.maxOpening'), m.maxOpening, m.pain.maxOpening)}
      ${moveRow(t('movement.lateralRight'), m.lateralRight, m.pain.lateralRight)}
      ${moveRow(t('movement.lateralLeft'), m.lateralLeft, m.pain.lateralLeft)}
      ${moveRow(t('movement.protrusion'), m.protrusion, m.pain.protrusion)}
    </tbody></table>
  </section>

  <section class="p-sec"><h2>${L('palpation')}${who}</h2>
    <table class="p-table"><thead><tr><th rowspan="2">${L('structure')}</th><th colspan="3">${esc(t('common.rightSide'))}</th><th colspan="3">${esc(t('common.leftSide'))}</th></tr><tr>${[0, 1].map(() => `<th>${esc(t('palpation.pain'))}</th><th>${esc(t('palpation.referredShort'))}</th><th>${esc(t('palpation.spread'))}</th>`).join('')}</tr></thead><tbody>
      <tr><th colspan="7">${esc(t('palpation.muscles'))}</th></tr>${palpRows(palpationGroups.muscles)}
      <tr><th colspan="7">${esc(t('palpation.atm'))}</th></tr>${palpRows(palpationGroups.atm)}
      <tr><th colspan="7">${esc(t('palpation.accessory'))}</th></tr>${palpRows(palpationGroups.accessory)}
    </tbody></table>
    ${notes(t('print.notes'), state.palpation.notes)}
  </section>

  <section class="p-sec"><h2>${L('painMap')}${who}</h2>
    <div class="p-row"><span>${L('painStructures')}</span><b>${esc(structures.length ? structures.join(', ') : '—')}</b></div>
    ${marked.length ? `<div class="p-map">${faceSvgMarkup(state.painMap.locations)}<div class="p-row"><span>${L('legacyLocations')}</span><b>${esc(marked.join(', '))}</b></div></div>` : ''}
    ${images ? `<div class="p-3d" style="grid-template-columns:repeat(${Object.keys(images).length},1fr)">${Object.entries(images).map(([k, src]) => { const l = esc(t(`print.views.${k}`)); return `<figure><img src="${src}" alt="${l}"><figcaption>${l}</figcaption></figure>`; }).join('')}</div><div class="p-credit">${esc(anatomyCredit())}</div>` : ''}
    ${notes(t('print.pathNotes'), state.painMap.notes)}
  </section>

  <section class="p-sec"><h2>${L('habits')}${who}</h2>
    <h3>${L('duringSleep')}</h3>
    <table class="p-table p-obc"><tbody>${obcRows(obcSleep(), 1, 'sleep', sleepScale())}</tbody></table>
    <h3>${L('duringAwake')}</h3>
    <table class="p-table p-obc"><tbody>${obcRows(obcAwake(), 3, 'awake', awakeScale())}</tbody></table>
    ${notes(t('print.notes'), state.habits.notes)}
  </section>

  <div class="p-foot">${L('footer', { app: APP_NAME })}</div>
</article>`;
}

export function buildPrintDocument(state, opts) {
  return `<!doctype html><html lang="${getLanguage()}" dir="${languageInfo().dir || 'ltr'}"><head><meta charset="utf-8"><title>${esc(t('print.docTitle', { name: state.identity.name || t('print.patientFallback') }))}</title><style>body{margin:0}${PRINT_CSS}</style></head><body>${buildPrintBody(state, opts)}</body></html>`;
}

/** Abre a impressão do sistema (dá para escolher a impressora ou "Salvar como PDF"). */
export async function printForm(state, opts = {}) {
  if (isNative()) {
    const { Printer } = await import('@capgo/capacitor-printer');
    await Printer.printHtml({ name: t('print.docTitle', { name: state.identity.name || t('print.patientFallback') }), html: buildPrintDocument(state, opts) });
    return;
  }
  let root = document.querySelector('#print-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'print-root';
    document.body.append(root);
  }
  // #print-root fica oculto na tela e é a única coisa visível na impressão (ver styles.css).
  root.innerHTML = buildPrintBody(state, opts);
  // Espera as imagens do 3D carregarem antes de abrir a impressão.
  await Promise.all([...root.querySelectorAll('img')].map((img) => img.complete ? null : new Promise((r) => { img.onload = img.onerror = r; })));
  if (isTauri()) {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('print_page');
  } else {
    window.print();
  }
}
