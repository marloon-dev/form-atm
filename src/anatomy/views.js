// Vistas das ilustrações 2D do mapa da dor (geradas por tools/render-2d.mjs).
export const IMAGE_SIZE = { width: 1000, height: 1200 };
// Cor das estruturas marcadas com dor, a mesma na ilustração (2D) e na cabeça 3D.
export const PAIN_RGB = [255, 112, 72];   // #FF7048
export const HOVER_RGB = [255, 196, 170]; // #FFC4AA
export const OUTLINE_RGB = [176, 52, 30]; // contorno do músculo marcado
export const rgbHex = ([r, g, b]) => (r << 16) | (g << 8) | b;
export const ID_STEP = 10; // canal vermelho do mapa de ids = (índice + 1) * ID_STEP
export const VIEWS_2D = [
  { id: 'front', label: 'Frente', az: 0 },
  { id: 'right', label: 'Direita', az: -Math.PI / 2 },
  { id: 'left', label: 'Esquerda', az: Math.PI / 2 },
  { id: 'back', label: 'Trás', az: Math.PI, elev: 0.12 },
  { id: 'deepRight', label: 'Profundo D', hint: 'Sem a mandíbula e o masseter: pterigoideos e ATM', az: -Math.PI / 2 + 0.3, deep: true, elev: 0 },
  { id: 'deepLeft', label: 'Profundo E', hint: 'Sem a mandíbula e o masseter: pterigoideos e ATM', az: Math.PI / 2 - 0.3, deep: true, elev: 0 },
];
