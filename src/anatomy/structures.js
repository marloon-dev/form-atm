// Estruturas clicáveis do modelo 3D (os ids batem com os nós do GLB: <grupo>_<lado>).
export const STRUCTURES_3D = [
  { group: 'masseter', label: 'Masseter' },
  { group: 'temporalis', label: 'Temporal' },
  { group: 'pterygoidMedial', label: 'Pterigoideo medial' },
  { group: 'pterygoidLateral', label: 'Pterigoideo lateral' },
  { group: 'atm', label: 'ATM (disco e cápsula)' },
  { group: 'suprahyoid', label: 'Supra-hióideos' },
  { group: 'ecom', label: 'Esternocleidomastóideo (ECOM)' },
  { group: 'suboccipital', label: 'Suboccipitais' },
  { group: 'upperTrapezius', label: 'Trapézio superior' },
  { group: 'splenius', label: 'Esplênio da cabeça' },
];
const SIDES = { r: 'direito', l: 'esquerdo' };

export function structureLabel(key) {
  const [group, side] = String(key).split('_');
  const s = STRUCTURES_3D.find((x) => x.group === group);
  return s ? `${s.label} — ${SIDES[side] || ''}`.replace(/ — $/, '') : key;
}

export const ANATOMY_CREDIT = 'Modelo 3D: Z-Anatomy (CC BY-SA 4.0), baseado em BodyParts3D © The Database Center for Life Science (CC BY 4.0).';
