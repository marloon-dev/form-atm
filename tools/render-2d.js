// Desenha as vistas 2D a partir do modelo 3D: imagem bonita (webp) + mapa de ids (png) por vista.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import MODEL_URL from '../src/anatomy/cabeca-pescoco.glb?url';
import { makeMaterial, ATM_ORDER } from '../src/anatomy/viewer.js';
import { STRUCTURES_3D } from '../src/anatomy/structures.js';
import { VIEWS_2D, ID_STEP, IMAGE_SIZE } from '../src/anatomy/views.js';

const { width: W, height: H } = IMAGE_SIZE;
const SS = 2; // supersampling
const KEYS = STRUCTURES_3D.flatMap((s) => ['r', 'l'].map((side) => `${s.group}_${side}`));
// Vistas profundas: sem o arco zigomático, o masseter e o temporal; a mandíbula fica inteira, como os demais ossos.
const DEEP_HIDE = new Set(['zygomatic', 'masseter', 'temporalis']);

const gltf = await new Promise((res, rej) => { const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder); l.load(MODEL_URL, res, undefined, rej); });
const model = gltf.scene;
const meshes = [];
model.traverse((o) => { if (o.isMesh) meshes.push(o); });

const scene = new THREE.Scene();
scene.add(model);
const camera = new THREE.PerspectiveCamera(24, W / H, 1, 2000);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a9aa6, 1.35));
const key = new THREE.DirectionalLight(0xffffff, 2.3); key.position.set(35, 55, 60);
const fill = new THREE.DirectionalLight(0xfff3ea, 0.5); fill.position.set(-50, 0, 30);
const rim = new THREE.DirectionalLight(0xcfe9ff, 1.0); rim.position.set(-30, 30, -60);
camera.add(key, fill, rim); scene.add(camera);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, stencil: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W * SS, H * SS, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.setClearColor(0x000000, 0);

const idRenderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, stencil: true, preserveDrawingBuffer: true });
idRenderer.setPixelRatio(1);
idRenderer.setSize(W, H, false);
idRenderer.setClearColor(0x000000, 0);

const pretty = new Map(meshes.map((m) => [m, makeMaterial(m.userData.kind, m.userData.group)]));
// Cápsula translúcida desenhada por último e sem gravar profundidade: no mapa de toque, o disco
// aparece por dentro dela (área do disco = disco; borda da cápsula = cápsula).

const idMat = (r) => new THREE.ShaderMaterial({ vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}', fragmentShader: `void main(){gl_FragColor=vec4(${(r / 255).toFixed(6)},0.0,0.0,1.0);}` });
// Mapa de toque: o disco é desenhado antes da cápsula e marca o stencil; a cápsula (que o envolve)
// não pinta por cima dele. Assim a área do disco é do disco e a borda da cápsula é da cápsula.
const ids = new Map(meshes.map((m) => {
  const i = KEYS.indexOf(m.name);
  const mat = idMat(i >= 0 ? (i + 1) * ID_STEP : 0);
  if (m.userData.group === 'atmDisc') Object.assign(mat, { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp });
  if (m.userData.group === 'atmCapsule') Object.assign(mat, { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.KeepStencilOp });
  return [m, mat];
}));
const order = (m) => ATM_ORDER[m.userData.group] || 0;

function frame(boxOf, pad) {
  const box = new THREE.Box3();
  for (const m of meshes) if (m.visible && boxOf(m)) box.expandByObject(m);
  return { center: box.getCenter(new THREE.Vector3()), size: box.getSize(new THREE.Vector3()).multiplyScalar(pad) };
}
const toDataURL = (canvas, type, q) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(canvas, 0, 0, W, H); return c.toDataURL(type, q); };

const out = {};
for (const view of VIEWS_2D) {
  for (const m of meshes) m.visible = true;
  const { center, size } = view.deep
    ? frame((m) => /^(pterygoid|atm|masseter|temporalis)/.test(m.name) || m.userData.group === 'mandible', 1.08)
    : frame((m) => m.userData.kind === 'bone' || m.userData.kind === 'teeth', 1.0);
  for (const m of meshes) m.visible = !(view.deep && DEEP_HIDE.has(m.userData.group));
  const vfov = THREE.MathUtils.degToRad(camera.fov) / 2;
  const half = Math.max(size.y / 2, size.x / 2 / camera.aspect, size.z / 2 / camera.aspect) * (view.deep ? 1.05 : 0.98);
  const dist = half / Math.tan(vfov) + Math.max(size.x, size.z) / 2;
  const phi = Math.PI / 2 - (view.elev ?? 0.06);
  camera.position.setFromSpherical(new THREE.Spherical(dist, phi, view.az)).add(center);
  camera.lookAt(center);
  camera.updateMatrixWorld();

  for (const m of meshes) { m.material = pretty.get(m); m.renderOrder = order(m); }
  renderer.render(scene, camera);
  const image = toDataURL(renderer.domElement, 'image/webp', 0.9);
  for (const m of meshes) { m.material = ids.get(m); m.renderOrder = order(m); }
  idRenderer.render(scene, camera);
  const idmap = idRenderer.domElement.toDataURL('image/png');
  out[view.id] = { image, idmap };
}
window.__out = { keys: KEYS, views: out };
window.__done = true;
