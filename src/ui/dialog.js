// Diálogos acessíveis com <dialog> nativo (foco preso, Esc fecha, funciona em todos os webviews).
// Substituem window.confirm, que não aparece em alguns apps nativos.
import { icon } from './icons.js';
import { t } from '../i18n/index.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function open(html, { sheet = false, label = '' } = {}) {
  const dialog = document.createElement('dialog');
  dialog.className = `dialog ${sheet ? 'dialog--sheet' : ''}`;
  if (label) dialog.setAttribute('aria-label', label);
  dialog.innerHTML = html;
  document.body.append(dialog);
  dialog.addEventListener('close', () => setTimeout(() => dialog.remove(), 200));
  // Toque fora do painel fecha.
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close('cancel'); });
  dialog.showModal();
  return dialog;
}

/** Confirmação: devolve true se a pessoa confirmar. */
export function confirmDialog({ title, body = '', confirmLabel = t('common.confirm'), cancelLabel = t('common.cancel'), danger = false }) {
  return new Promise((resolve) => {
    const d = open(`<form method="dialog" class="dialog-panel">
      <div class="dialog-icon ${danger ? 'is-danger' : ''}">${icon(danger ? 'alert' : 'info')}</div>
      <h2 class="dialog-title">${esc(title)}</h2>
      ${body ? `<p class="dialog-body">${esc(body)}</p>` : ''}
      <div class="dialog-actions">
        <button class="btn btn-secondary" value="cancel" autofocus>${esc(cancelLabel)}</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" value="ok">${esc(confirmLabel)}</button>
      </div></form>`, { label: title });
    d.addEventListener('close', () => resolve(d.returnValue === 'ok'));
  });
}

/** Painel livre (folha inferior no celular, janela central no computador). */
export function sheet({ title, content, onAction }) {
  const d = open(`<div class="dialog-panel dialog-panel--sheet">
      <div class="sheet-grip" aria-hidden="true"></div>
      <header class="sheet-head"><h2 class="dialog-title">${esc(title)}</h2><button class="btn btn-icon btn-ghost" data-close aria-label="${esc(t('common.close'))}">${icon('x')}</button></header>
      <div class="sheet-body">${content}</div></div>`, { sheet: true, label: title });
  d.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) { d.close(); return; }
    const el = e.target.closest('[data-sheet-action]');
    if (el) { d.close(); onAction?.(el.dataset.sheetAction, el.dataset); }
  });
  return d;
}
