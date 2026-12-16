// Posiciona as etiquetas do mapa da dor sem que uma cubra a outra (nem os pontos marcados nem a legenda).
// Cada etiqueta tenta lugares cada vez mais longe do seu ponto: acima, abaixo, à direita e à esquerda;
// fica no primeiro lugar livre mais próximo. Tudo em pixels da área da ilustração.

const GAP = 12;    // distância mínima entre o ponto e a etiqueta (tamanho da haste)
const MARGIN = 4;  // folga até a borda da ilustração
const PAD = 3;     // folga entre etiquetas
const DOT = 5;     // raio da área protegida em volta de cada ponto

const overlap = (a, b) => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + PAD;
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + PAD;
  return w > 0 && h > 0 ? w * h : 0;
};
/** Ponto da etiqueta mais perto do ponto marcado (onde a haste encosta). */
export const nearestPoint = (r, ax, ay) => ({ x: Math.min(Math.max(ax, r.x), r.x + r.w), y: Math.min(Math.max(ay, r.y), r.y + r.h) });

/**
 * @param items [{ ax, ay, w, h }] ponto marcado e tamanho da etiqueta
 * @param opts { width, height, obstacles: [{ x, y, w, h }] }
 * @returns [{ x, y, w, h }] na mesma ordem de items
 */
export function placeLabels(items, { width, height, obstacles = [] }) {
  const placed = [];
  const blocked = [...obstacles, ...items.map(({ ax, ay }) => ({ x: ax - DOT, y: ay - DOT, w: DOT * 2, h: DOT * 2 }))];
  const clampX = (x, w) => Math.min(Math.max(x, MARGIN), Math.max(MARGIN, width - MARGIN - w));
  const fits = (r) => r.y >= MARGIN && r.y + r.h <= height - MARGIN;
  // De cima para baixo: as etiquetas de cima sobem primeiro e deixam espaço para as de baixo.
  const order = items.map((it, i) => i).sort((a, b) => items[a].ay - items[b].ay || items[a].ax - items[b].ax);
  const out = new Array(items.length);
  for (const i of order) {
    const { ax, ay, w, h } = items[i];
    const step = h + PAD + 1;
    const cands = [];
    for (let k = 0; k < 14; k++) {
      cands.push({ x: ax - w / 2, y: ay - GAP - h - k * step });           // acima
      cands.push({ x: ax - w / 2, y: ay + GAP + k * step });               // abaixo
      for (const s of k ? [-1, 1] : [0]) {
        const y = ay - h / 2 + s * k * step;
        cands.push({ x: ax + GAP, y });                                     // à direita
        cands.push({ x: ax - GAP - w, y });                                 // à esquerda
      }
    }
    let best = null, bestScore = Infinity, fallback = null, fallbackScore = Infinity;
    for (const c of cands) {
      const r = { x: clampX(c.x, w), y: c.y, w, h };
      if (!fits(r)) continue;
      const p = nearestPoint(r, ax, ay);
      const dist = Math.hypot(p.x - ax, p.y - ay);
      const hit = [...placed, ...blocked].reduce((s, o) => s + overlap(r, o), 0);
      if (!hit && dist < bestScore) { best = r; bestScore = dist; }
      const fs = hit * 50 + dist;
      if (fs < fallbackScore) { fallback = r; fallbackScore = fs; }
    }
    const r = best || fallback || { x: clampX(ax - w / 2, w), y: Math.max(MARGIN, ay - GAP - h), w, h };
    placed.push(r);
    out[i] = r;
  }
  return out;
}
