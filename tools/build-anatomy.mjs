// Gera src/anatomy/cabeca-pescoco.glb a partir dos modelos do Z-Anatomy (CC BY-SA 4.0,
// baseados no BodyParts3D © DBCLS, CC BY 4.0).
//
// Uso:  node tools/build-anatomy.mjs <pasta com SkeletalSystem100.fbx, MuscularSystem100.fbx, Joints100.fbx>
// Os FBX vêm de https://github.com/LluisV/Z-Anatomy/tree/PC-Version/Resources/Models/FBX
//
// Saída: um GLB com poucas malhas (ossos, dentes, ATM e grupos musculares por lado), cada nó com
// extras { kind, group, side } para o visualizador saber o que cada parte é.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { weld, simplify, quantize, meshopt, prune, dedup } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';

const dir = process.argv[2];
if (!dir) { console.error('Informe a pasta dos FBX.'); process.exit(1); }
const OUT = new URL('../src/anatomy/cabeca-pescoco.glb', import.meta.url);

const CUT_Y = 136; // abaixo disso (cm) é tronco: fora do modelo

// Grupos musculares (os ids batem com os da ficha sempre que possível).
const MUSCLES = {
  masseter: ['Superficial_part_of_masseter', 'Deep_part_of_masseter'],
  temporalis: ['Temporalis_muscle'],
  pterygoidMedial: ['Medial_pterygoid_muscle'],
  pterygoidLateral: ['Superior_head_of_lateral_pterygoid_muscle', 'Inferior_head_of_lateral_pterygoid_muscle'],
  suprahyoid: ['Anterior_belly_of_digastric_muscle', 'Posterior_belly_of_digastric_muscle', 'Intermediate_tendon_of_digastric_muscle', 'Mylohyoid_muscle', 'Geniohyoid_muscle', 'Stylohyoid_muscle'],
  ecom: ['Sternocleidomastoid_muscle'],
  suboccipital: ['Rectus_posterior_major_capitis_muscle', 'Rectus_posterior_minor_capitis_muscle', 'Obliquus_superior_capitis_muscle', 'Obliquus_inferior_capitis_muscle'],
  upperTrapezius: ['Descending_part_of_trapezius_muscle'],
  splenius: ['Splenius_capitis_muscle'],
};
const JOINT = ['Articular_disc_of_temporomandibular_joint', 'Articular_capsule_of_temporomandibular_joint', 'Lateral_temporomandibular_ligament'];
const TEETH = /tooth|incisor|canine|premolar|molar/i;

async function load(file) {
  const b = await readFile(path.join(dir, file));
  const root = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
  root.updateMatrixWorld(true);
  const meshes = [];
  root.traverse((o) => { if (o.isMesh && o.geometry.attributes.position.count > 36) meshes.push(o); });
  return meshes;
}

/** Geometria só com posição, já no espaço do mundo, sem triângulos abaixo do corte. */
function bake(mesh) {
  let g = mesh.geometry.clone();
  for (const name of Object.keys(g.attributes)) if (name !== 'position') g.deleteAttribute(name);
  g.clearGroups();
  g.applyMatrix4(mesh.matrixWorld);
  g = g.index ? g.toNonIndexed() : g;
  const p = g.attributes.position.array;
  // Malhas espelhadas (lado esquerdo) têm a ordem dos vértices invertida: desinverte para as faces
  // ficarem viradas para fora.
  const mirrored = mesh.matrixWorld.determinant() < 0;
  const kept = [];
  for (let i = 0; i < p.length; i += 9) {
    if (p[i + 1] < CUT_Y && p[i + 4] < CUT_Y && p[i + 7] < CUT_Y) continue;
    const order = mirrored ? [0, 2, 1] : [0, 1, 2];
    for (const v of order) kept.push(p[i + v * 3], p[i + v * 3 + 1], p[i + v * 3 + 2]);
  }
  if (!kept.length) return null;
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(kept, 3));
  return out;
}

const sideOf = (name) => (/r$/.test(name) ? 'r' : /l$/.test(name) ? 'l' : '');
const baseOf = (name) => name.replace(/[rl]$/, '');

const parts = new Map(); // chave -> { kind, group, side, geoms: [] }
function add(key, info, geom) {
  if (!geom) return;
  if (!parts.has(key)) parts.set(key, { ...info, geoms: [] });
  parts.get(key).geoms.push(geom);
}

const box = new THREE.Box3();
console.log('Lendo ossos…');
for (const m of await load('SkeletalSystem100.fbx')) {
  if (/muscle|ligament|tendon|fascia/i.test(m.name)) continue; // áreas de inserção, etc.
  if (/[ij]$/.test(m.name)) continue; // etiquetas e linhas-guia do modelo original
  if (m.parent?.isMesh) continue; // áreas de origem/inserção muscular desenhadas sobre o osso
  box.setFromObject(m);
  if (box.min.y < CUT_Y - 2) continue;
  // Mandíbula, dentes inferiores e zigomático ficam separados: a vista "profunda" os esconde
  // para mostrar os pterigoideos e a ATM (como nos atlas, com o ramo da mandíbula removido).
  if (TEETH.test(m.name)) {
    const lower = /^Lower/i.test(m.name);
    add(lower ? 'teethLower' : 'teeth', { kind: 'teeth', group: lower ? 'teethLower' : 'teeth', side: '' }, bake(m));
  } else if (m.name === 'Mandible') add('mandible', { kind: 'bone', group: 'mandible', side: '' }, bake(m));
  else if (/^Zygomatic_bone[lr]$/.test(m.name)) add('zygomatic', { kind: 'bone', group: 'zygomatic', side: '' }, bake(m));
  else add('bone', { kind: 'bone', group: 'bone', side: '' }, bake(m));
}
console.log('Lendo articulações…');
for (const m of await load('Joints100.fbx')) {
  if (!JOINT.includes(baseOf(m.name))) continue;
  // Lado pela posição, não pelo nome: no FBX o ligamento lateral vem com "r" e "l" trocados.
  // (Neste modelo o lado direito do paciente fica no x negativo, como o disco e a cápsula "r".)
  const side = box.setFromObject(m).getCenter(new THREE.Vector3()).x < 0 ? 'r' : 'l';
  // Disco e cápsula são estruturas separadas na ficha; o ligamento lateral reforça a cápsula.
  const group = baseOf(m.name) === JOINT[0] ? 'atmDisc' : 'atmCapsule';
  add(`${group}_${side}`, { kind: 'joint', group, side }, bake(m));
}
console.log('Lendo músculos…');
const lookup = new Map(Object.entries(MUSCLES).flatMap(([group, names]) => names.map((n) => [n, group])));
for (const m of await load('MuscularSystem100.fbx')) {
  const group = lookup.get(baseOf(m.name));
  if (!group) continue;
  const side = sideOf(m.name);
  add(`${group}_${side}`, { kind: 'muscle', group, side }, bake(m));
}

// Centraliza na cabeça (crânio + mandíbula) para a câmera girar em volta dela.
const merged = [...parts.entries()].map(([key, p]) => {
  let g = mergeGeometries(p.geoms, false);
  g = mergeVertices(g, 1e-4);
  return [key, p, g];
});
const headBox = new THREE.Box3();
for (const [, p, g] of merged) if (p.kind === 'bone' || p.kind === 'teeth') { g.computeBoundingBox(); headBox.union(g.boundingBox); }
const center = headBox.getCenter(new THREE.Vector3());
center.y = (headBox.max.y + 150) / 2; // centro entre o topo da cabeça e a mandíbula

const doc = new Document();
const buffer = doc.createBuffer();
const scene = doc.createScene('cabeca-pescoco');
const material = doc.createMaterial('default');
for (const [key, p, g] of merged) {
  g.translate(-center.x, -center.y, -center.z);
  g.computeVertexNormals();
  const pos = doc.createAccessor().setType('VEC3').setArray(new Float32Array(g.attributes.position.array)).setBuffer(buffer);
  const nor = doc.createAccessor().setType('VEC3').setArray(new Float32Array(g.attributes.normal.array)).setBuffer(buffer);
  const idx = doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(g.index.array)).setBuffer(buffer);
  const prim = doc.createPrimitive().setAttribute('POSITION', pos).setAttribute('NORMAL', nor).setIndices(idx).setMaterial(material);
  const mesh = doc.createMesh(key).addPrimitive(prim);
  const node = doc.createNode(key).setMesh(mesh).setExtras({ kind: p.kind, group: p.group, side: p.side });
  scene.addChild(node);
  console.log(`  ${key.padEnd(22)} ${String(g.attributes.position.count).padStart(7)} vértices`);
}

await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await doc.transform(
  dedup(), weld(),
  simplify({ simplifier: MeshoptSimplifier, ratio: 0.3, error: 0.0008 }),
  prune(), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'high' }),
);
doc.getRoot().getAsset().copyright = 'Z-Anatomy (CC BY-SA 4.0), baseado em BodyParts3D © The Database Center for Life Science (CC BY 4.0). Adaptado para o Form ATM.';

await mkdir(new URL('.', OUT), { recursive: true });
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const glb = await io.writeBinary(doc);
await writeFile(OUT, glb);
console.log(`\nGerado ${OUT.pathname} — ${(glb.byteLength / 1024 / 1024).toFixed(2)} MB`);
