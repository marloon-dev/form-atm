// Estruturas clicáveis do modelo 3D (os ids batem com os nós do GLB: <grupo>_<lado>).
// Nomes anatômicos vêm do arquivo do idioma (structures.*).
import { t } from '../i18n/index.js';

const GROUPS = ['masseter', 'temporalis', 'pterygoidMedial', 'pterygoidLateral', 'atmDisc', 'atmCapsule', 'suprahyoid', 'ecom', 'suboccipital', 'upperTrapezius', 'splenius'];
export const STRUCTURES_3D = GROUPS.map((group) => ({ group, get label() { return t(`structures.${group}`); } }));

export function structureLabel(key) {
  const [group, side] = String(key).split('_');
  if (!GROUPS.includes(group) && group !== 'atm') return key; // 'atm': fichas anteriores à 1.0.2
  const name = t(`structures.${group}`);
  if (side !== 'r' && side !== 'l') return name;
  return t('structures.withSide', { name, side: t(side === 'r' ? 'structures.sideRight' : 'structures.sideLeft') });
}

export const anatomyCredit = () => t('painMap.credit');
