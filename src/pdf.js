// Exportar PDF: monta a mesma ficha A4 da impressão e gera um arquivo .pdf.
// Cada bloco da ficha (cabeçalho, seções, assinaturas) vira uma imagem e é colocado
// página a página, sem cortar uma seção no meio, como na impressão.
import { buildPrintBody, PRINT_CSS } from './print.js';
import { isNative, isTauri } from './platform.js';
import { t } from './i18n/index.js';

const PAGE = { w: 210, h: 297, mx: 13, top: 14, bottom: 16 }; // mm, igual ao @page da impressão
const CONTENT_MM = PAGE.w - 2 * PAGE.mx;
const PX_PER_MM = 96 / 25.4;
const SCALE = 2; // nitidez das letras no PDF

export function pdfFileName(state) {
  const base = (state.identity.name || t('print.fileBase')).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'avaliacao-atm';
  const date = (state.identity.date || '').replace(/[^0-9-]/g, '');
  return `${base}${date ? `-${date}` : ''}-form-atm.pdf`;
}

async function renderPdf(state, opts) {
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([import('jspdf'), import('html2canvas-pro')]);

  // A ficha é montada fora da tela, na largura útil da folha A4.
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = `position:fixed;left:-10000px;top:0;width:${Math.round(CONTENT_MM * PX_PER_MM)}px;background:#fff`;
  host.innerHTML = `<style>${PRINT_CSS.replace(/@page\{[^}]*\}/, '')}</style>${buildPrintBody(state, opts)}`;
  document.body.append(host);
  try {
    await Promise.all([...host.querySelectorAll('img')].map((img) => img.complete ? null : new Promise((r) => { img.onload = img.onerror = r; })));
    if (document.fonts?.ready) await document.fonts.ready;

    const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    doc.setProperties({ title: t('print.pdfTitle', { name: state.identity.name || t('print.patientFallback') }), creator: 'Form ATM' });
    const blocks = [...host.querySelector('.p-doc').children];
    const usable = PAGE.h - PAGE.top - PAGE.bottom;
    let y = PAGE.top;
    let first = true;

    for (const el of blocks) {
      const style = getComputedStyle(el);
      const gap = first ? 0 : parseFloat(style.marginTop || '0') / PX_PER_MM;
      const canvas = await html2canvas(el, { scale: SCALE, backgroundColor: '#ffffff', logging: false, useCORS: true });
      const hMm = canvas.height / SCALE / PX_PER_MM;
      const wMm = canvas.width / SCALE / PX_PER_MM;

      if (hMm <= usable) {
        // Não cabe no que sobrou da página: vai inteiro para a próxima.
        if (!first && y + gap + hMm > PAGE.h - PAGE.bottom) { doc.addPage(); y = PAGE.top; }
        else y += gap;
        doc.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', PAGE.mx, y, wMm, hMm, undefined, 'FAST');
        y += hMm;
      } else {
        // Bloco maior que uma página (raro): corta em fatias da altura da página.
        if (!first) { doc.addPage(); y = PAGE.top; }
        const slicePx = Math.floor(usable * PX_PER_MM * SCALE);
        for (let top = 0; top < canvas.height; top += slicePx) {
          const part = document.createElement('canvas');
          part.width = canvas.width; part.height = Math.min(slicePx, canvas.height - top);
          part.getContext('2d').drawImage(canvas, 0, -top);
          if (top > 0) { doc.addPage(); y = PAGE.top; }
          const partMm = part.height / SCALE / PX_PER_MM;
          doc.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', PAGE.mx, y, wMm, partMm, undefined, 'FAST');
          y += partMm;
        }
      }
      first = false;
    }

    // Rodapé com número da página.
    const pages = doc.getNumberOfPages();
    doc.setFontSize(7); doc.setTextColor(122, 136, 146);
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      doc.text(`${i} / ${pages}`, PAGE.w - PAGE.mx, PAGE.h - 8, { align: 'right' });
    }
    return doc;
  } finally {
    host.remove();
  }
}

/** Gera o PDF da ficha e entrega conforme o aparelho. Devolve false se a pessoa cancelar. */
export async function exportPdf(state, opts = {}) {
  const doc = await renderPdf(state, opts);
  const name = pdfFileName(state);

  if (isTauri()) {
    // Computador: janela "Salvar como" do sistema.
    const { invoke } = await import('@tauri-apps/api/core');
    const bytes = new Uint8Array(doc.output('arraybuffer'));
    return invoke('save_pdf', bytes, { headers: { 'file-name': name } });
  }

  if (isNative()) {
    // Android/iOS: grava no cache do app e abre o compartilhar (Drive, Arquivos, WhatsApp, e-mail…).
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
    const data = doc.output('datauristring').split(',')[1];
    const { uri } = await Filesystem.writeFile({ path: name, data, directory: Directory.Cache });
    try {
      await Share.share({ title: name, files: [uri], dialogTitle: t('print.shareTitle') });
    } catch (error) {
      if (/cancel/i.test(String(error?.message || error))) return false;
      throw error;
    }
    return true;
  }

  // Navegador: no celular, oferece compartilhar; no computador, baixa o arquivo.
  const blob = doc.output('blob');
  const file = typeof File === 'function' ? new File([blob], name, { type: 'application/pdf' }) : null;
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch && file && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return true; }
    catch (error) { if (error?.name === 'AbortError') return false; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}
