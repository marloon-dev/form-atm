// Ilustrações 2D do mapa da dor: imagem anatômica + mapa de ids (gerados por tools/render-2d.mjs).
// Sem WebGL: funciona em qualquer aparelho e também gera as imagens da ficha impressa.
import { VIEWS_2D, ID_STEP, IMAGE_SIZE, PAIN_RGB, HOVER_RGB, OUTLINE_RGB } from './views.js';
import KEYS from './2d/keys.json';

const { width: W, height: H } = IMAGE_SIZE;
const URLS = import.meta.glob('./2d/*.{webp,png}', { eager: true, query: '?url', import: 'default' });
const MIN_VISIBLE = 250; // pixels para considerar a estrutura visível numa vista

const SELECTED = PAIN_RGB;
const HOVER = HOVER_RGB;
const OUTLINE = OUTLINE_RGB;

export const imageUrl = (id) => URLS[`./2d/${id}.webp`];

const cache = new Map();
const ready = new Map();

function loadImg(src) {
  return new Promise((resolve, reject) => { const img = new Image(); img.decoding = 'async'; img.onload = () => resolve(img); img.onerror = reject; img.src = src; });
}

/** Carrega uma vista (imagem + mapa de toque). Fica em cache. */
export function loadView(id) {
  if (!cache.has(id)) {
    cache.set(id, (async () => {
      const [img, map] = await Promise.all([loadImg(URLS[`./2d/${id}.webp`]), loadImg(URLS[`./2d/${id}-id.png`])]);
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(map, 0, 0);
      const d = g.getImageData(0, 0, W, H).data;
      const ids = new Uint8Array(W * H);
      const n = KEYS.length + 1;
      const sx = new Float64Array(n), sy = new Float64Array(n), count = new Uint32Array(n);
      for (let p = 0, i = 0; p < ids.length; p++, i += 4) {
        if (d[i + 3] < 128) continue;
        const k = Math.round(d[i] / ID_STEP);
        if (k > 0 && k < n) { ids[p] = k; sx[k] += p % W; sy[k] += (p / W) | 0; count[k]++; }
      }
      const visible = new Map();
      for (let k = 1; k < n; k++) if (count[k] >= MIN_VISIBLE) visible.set(KEYS[k - 1], { x: sx[k] / count[k] / W, y: sy[k] / count[k] / H, px: count[k] });
      const view = { id, img, ids, visible };
      ready.set(id, view);
      return view;
    })());
  }
  return cache.get(id);
}

/** Vista já carregada (para redesenhar sem piscar). */
export const readyView = (id) => ready.get(id);

/** Estruturas visíveis em cada vista (para os contadores das miniaturas). */
export async function visibleIn(id) { return (await loadView(id)).visible; }

/** Desenha a vista com as estruturas marcadas (laranja, com contorno) e a destacada pelo ponteiro. */
export function paint(canvas, view, selected = [], hovered = null, { background = null } = {}) {
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const g = canvas.getContext('2d');
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  g.clearRect(0, 0, W, H);
  if (background) { g.fillStyle = background; g.fillRect(0, 0, W, H); }
  g.drawImage(view.img, 0, 0);

  const sel = new Set(selected.map((k) => KEYS.indexOf(k) + 1).filter((k) => k > 0));
  const hov = hovered ? KEYS.indexOf(hovered) + 1 : 0;
  if (!sel.size && !hov) return;

  const tint = new ImageData(W, H);
  const line = new ImageData(W, H);
  const t = tint.data, l = line.data, ids = view.ids;
  for (let p = 0; p < ids.length; p++) {
    const k = ids[p];
    if (!k || (!sel.has(k) && k !== hov)) continue;
    const c = sel.has(k) ? SELECTED : HOVER;
    const i = p * 4;
    t[i] = c[0]; t[i + 1] = c[1]; t[i + 2] = c[2]; t[i + 3] = 255;
    if (sel.has(k)) {
      const x = p % W;
      const edge = (x > 0 && ids[p - 1] !== k) || (x < W - 1 && ids[p + 1] !== k) || (p >= W && ids[p - W] !== k) || (p < ids.length - W && ids[p + W] !== k);
      if (edge) { l[i] = OUTLINE[0]; l[i + 1] = OUTLINE[1]; l[i + 2] = OUTLINE[2]; l[i + 3] = 255; }
    }
  }
  const layer = (data) => { const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').putImageData(data, 0, 0); return c; };
  const tintC = layer(tint);
  // "color" mantém a luz e a sombra da ilustração e troca só o tom.
  g.globalCompositeOperation = 'color';
  g.drawImage(tintC, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 0.3;
  g.drawImage(tintC, 0, 0);
  g.globalAlpha = 0.9;
  g.drawImage(layer(line), 0, 0);
  g.globalAlpha = 1;
}

/** Qual estrutura está no ponto (fx, fy entre 0 e 1)? Tolerância de alguns pixels para o dedo. */
export function pickAt(view, fx, fy, radius = 14) {
  const x0 = Math.round(fx * W), y0 = Math.round(fy * H);
  if (x0 < 0 || y0 < 0 || x0 >= W || y0 >= H) return null;
  const direct = view.ids[y0 * W + x0];
  if (direct) return KEYS[direct - 1];
  let best = null, bestD = Infinity;
  for (let dy = -radius; dy <= radius; dy += 2) {
    for (let dx = -radius; dx <= radius; dx += 2) {
      const x = x0 + dx, y = y0 + dy;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const k = view.ids[y * W + x];
      const d = dx * dx + dy * dy;
      if (k && d < bestD) { bestD = d; best = k; }
    }
  }
  return best ? KEYS[best - 1] : null;
}

/** Imagens (JPEG) para a ficha impressa, com as marcações. */
export async function printImages(selected, ids = ['front', 'right', 'left', 'back']) {
  const out = {};
  const canvas = document.createElement('canvas');
  const small = document.createElement('canvas');
  small.width = W / 2; small.height = H / 2;
  for (const id of ids) {
    const view = await loadView(id);
    paint(canvas, view, selected, null, { background: '#ffffff' });
    const g = small.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(canvas, 0, 0, small.width, small.height);
    out[id] = small.toDataURL('image/jpeg', 0.86);
  }
  return out;
}

export { VIEWS_2D, KEYS };
