// Gera o símbolo do Form ATM e o ícone do app, a partir do desenho do usuário (arcadas de frente
// com setas de apertamento), redesenhado em vetor nas cores do sistema.
// Saídas: src/ui/brand-glyph.js (símbolo para o app) e public/assets/icon*.svg.
import { writeFile } from 'node:fs/promises';

const r = (n) => +n.toFixed(1);

// ---- dentes (grade 512, vista frontal) ----
// Superiores: [deslocamento do centro, largura, topo (gengiva), base (borda incisal), pontudo]
const UPPER = [[24, 46, 194, 278, 0], [69, 40, 200, 270, 0], [110, 36, 206, 264, 1], [145, 30, 214, 256, 0]];
// Inferiores: [deslocamento, largura, topo (borda incisal), base (gengiva), pontudo]
const LOWER = [[18, 34, 294, 354, 0], [53, 33, 292, 350, 0], [89, 34, 290, 344, 1], [124, 30, 290, 336, 0]];

function upperTooth(x, w, top, bot, pointed) {
  const h = bot - top;
  const tip = pointed
    ? `L${r(x)} ${r(bot + 4)} L${r(x - w * 0.34)} ${r(bot - 3)}`
    : `Q${r(x)} ${r(bot + 4)} ${r(x - w * 0.32)} ${r(bot - 1)}`;
  return `M${r(x - w * 0.4)} ${r(top + 6)} Q${r(x)} ${r(top - 6)} ${r(x + w * 0.4)} ${r(top + 6)}`
    + ` C${r(x + w * 0.56)} ${r(top + h * 0.45)} ${r(x + w * 0.52)} ${r(bot - 8)} ${r(x + w * (pointed ? 0.34 : 0.32))} ${r(bot - (pointed ? 3 : 1))}`
    + ` ${tip} C${r(x - w * 0.52)} ${r(bot - 8)} ${r(x - w * 0.56)} ${r(top + h * 0.45)} ${r(x - w * 0.4)} ${r(top + 6)}Z`;
}
function lowerTooth(x, w, top, bot, pointed) {
  const h = bot - top;
  const tip = pointed
    ? `L${r(x)} ${r(top - 4)} L${r(x + w * 0.34)} ${r(top + 3)}`
    : `Q${r(x)} ${r(top - 3)} ${r(x + w * 0.34)} ${r(top + 1)}`;
  return `M${r(x - w * 0.34)} ${r(top + (pointed ? 3 : 1))} ${tip}`
    + ` C${r(x + w * 0.54)} ${r(top + 8)} ${r(x + w * 0.54)} ${r(top + h * 0.55)} ${r(x + w * 0.38)} ${r(bot - 6)}`
    + ` Q${r(x)} ${r(bot + 6)} ${r(x - w * 0.38)} ${r(bot - 6)}`
    + ` C${r(x - w * 0.54)} ${r(top + h * 0.55)} ${r(x - w * 0.54)} ${r(top + 8)} ${r(x - w * 0.34)} ${r(top + (pointed ? 3 : 1))}Z`;
}
// Desenha de fora para dentro: os dentes da frente ficam por cima.
const order = (list) => [...list].reverse();
const teeth = [
  ...order(UPPER).flatMap(([d, w, t, b, p]) => [upperTooth(256 - d, w, t, b, p), upperTooth(256 + d, w, t, b, p)]),
  ...order(LOWER).flatMap(([d, w, t, b, p]) => [lowerTooth(256 - d, w, t, b, p), lowerTooth(256 + d, w, t, b, p)]),
];

// ---- gengivas onduladas ----
const GUM_UP = 'M100 240 C94 210 96 178 104 164 C112 148 126 142 150 140 C192 136 222 158 256 158 C290 158 320 136 362 140 C386 142 400 148 408 164 C416 178 418 210 412 240 Z';
const GUM_LOW = 'M106 312 C100 336 100 362 108 378 C116 394 130 402 154 404 C196 408 224 388 256 388 C288 388 316 408 358 404 C382 402 396 394 404 378 C412 362 412 336 406 312 Z';

// ---- setas de apertamento ----
const arrow = (path, hx, hy, a) => {
  const L = 16, s = 0.5;
  const p1 = [hx - L * Math.cos(a - s), hy - L * Math.sin(a - s)];
  const p2 = [hx - L * Math.cos(a + s), hy - L * Math.sin(a + s)];
  return `${path} M${r(p1[0])} ${r(p1[1])} L${hx} ${hy} L${r(p2[0])} ${r(p2[1])}`;
};
const ARROWS = [
  arrow('M50 186 Q46 236 74 262', 74, 262, Math.atan2(262 - 242, 74 - 56)),
  arrow('M50 392 Q46 342 74 316', 74, 316, Math.atan2(316 - 336, 74 - 56)),
  arrow('M462 186 Q466 236 438 262', 438, 262, Math.atan2(262 - 242, 438 - 456)),
  arrow('M462 392 Q466 342 438 316', 438, 316, Math.atan2(316 - 336, 438 - 456)),
].join(' ');

const TEETH = teeth.join(' ');
const STROKE = 9;

/** SVG interno (viewBox 0 0 512 512). */
function glyph({ line, gum, tooth, arrows }) {
  return `<g stroke-linejoin="round" stroke-linecap="round">`
    + `<path d="${GUM_UP} ${GUM_LOW}" fill="${gum}" stroke="${line}" stroke-width="${STROKE}"/>`
    + teeth.map((d) => `<path d="${d}" fill="${tooth}" stroke="${line}" stroke-width="${STROKE * 0.85}"/>`).join('')
    + (arrows ? `<path d="${ARROWS}" fill="none" stroke="${arrows}" stroke-width="${STROKE * 1.1}"/>` : '')
    + `</g>`;
}

const TEAL = '#187c78', TEAL_DARK = '#0e5f5b';
const LIGHT = { line: TEAL, gum: '#8cc8bf', tooth: '#ffffff', arrows: TEAL };
// Na marca do app (quadrado teal): contorno escuro, gengiva clara, setas brancas.
const ON_TEAL = { line: TEAL_DARK, gum: '#bfe3dd', tooth: '#ffffff', arrows: '#ffffff' };

await writeFile(new URL('../src/ui/brand-glyph.js', import.meta.url), `// Gerado por tools/brand.mjs — não editar à mão.
/** Símbolo do Form ATM (viewBox 0 0 512 512) para fundo teal. */
export const BRAND_GLYPH = '${glyph(ON_TEAL)}';
`);

// Ícone: fundo claro (como o desenho original) com leve gradiente teal.
const icon = (scale, rounded) => {
  const size = 1024 * scale;
  const off = (1024 - size) / 2;
  const rx = rounded ? 'rx="228"' : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e3f1ee"/></linearGradient>
    <filter id="soft" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0e5f5b" flood-opacity=".18"/></filter>
  </defs>
  <rect width="1024" height="1024" ${rx} fill="url(#bg)"/>
  <g filter="url(#soft)"><svg x="${off}" y="${off - size * 0.02}" width="${size}" height="${size}" viewBox="0 0 512 512">${glyph(LIGHT)}</svg></g>
</svg>
`;
};
await writeFile(new URL('../public/assets/icon.svg', import.meta.url), icon(0.84, true));
await writeFile(new URL('../public/assets/icon-square.svg', import.meta.url), icon(0.84, false));
await writeFile(new URL('../public/assets/icon-maskable.svg', import.meta.url), icon(0.66, false));
console.log('ok');
