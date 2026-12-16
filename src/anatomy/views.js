// Vistas das ilustrações 2D do mapa da dor (geradas por tools/render-2d.mjs).
export const IMAGE_SIZE = { width: 1000, height: 1200 };
export const ID_STEP = 10; // canal vermelho do mapa de ids = (índice + 1) * ID_STEP
export const VIEWS_2D = [
  { id: 'front', label: 'Frente', az: 0 },
  { id: 'right', label: 'Direita', az: -Math.PI / 2 },
  { id: 'left', label: 'Esquerda', az: Math.PI / 2 },
  { id: 'back', label: 'Trás', az: Math.PI, elev: 0.12 },
  { id: 'deepRight', label: 'Profundo D', hint: 'Sem a mandíbula e o masseter: pterigoideos e ATM', az: -Math.PI / 2 + 0.3, deep: true, elev: 0 },
  { id: 'deepLeft', label: 'Profundo E', hint: 'Sem a mandíbula e o masseter: pterigoideos e ATM', az: Math.PI / 2 - 0.3, deep: true, elev: 0 },
];
