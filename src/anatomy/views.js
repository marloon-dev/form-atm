// Vistas das ilustrações 2D do mapa da dor (geradas por tools/render-2d.mjs).
export const IMAGE_SIZE = { width: 1000, height: 1200 };
// Cor das estruturas marcadas com dor, a mesma na ilustração (2D) e na cabeça 3D.
export const PAIN_RGB = [255, 112, 72];   // #FF7048
export const HOVER_RGB = [255, 196, 170]; // #FFC4AA
export const OUTLINE_RGB = [176, 52, 30]; // contorno do músculo marcado
export const rgbHex = ([r, g, b]) => (r << 16) | (g << 8) | b;
export const ID_STEP = 10; // canal vermelho do mapa de ids = (índice + 1) * ID_STEP
import { t } from '../i18n/index.js';

const withText = (v) => Object.defineProperties(v, {
  label: { get: () => t(`painMap.views.${v.id}`), enumerable: true },
  hint: { get: () => (v.deep ? t('painMap.views.deepHint') : ''), enumerable: true },
});
export const VIEWS_2D = [
  withText({ id: 'front', az: 0 }),
  withText({ id: 'right', az: -Math.PI / 2 }),
  withText({ id: 'left', az: Math.PI / 2 }),
  withText({ id: 'back', az: Math.PI, elev: 0.12 }),
  withText({ id: 'deepRight', az: -Math.PI / 2 + 0.3, deep: true, elev: 0 }),
  withText({ id: 'deepLeft', az: Math.PI / 2 - 0.3, deep: true, elev: 0 }),
];
