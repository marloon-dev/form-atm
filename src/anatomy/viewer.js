// Visualizador 3D da cabeça e pescoço (three.js), carregado só quando a pessoa abre a aba 3D.
// - gira 360° (arrastar, botões ou setas do teclado), aproxima com pinça/roda do mouse
// - camadas: ossos e músculos
// - tocar num músculo/ATM marca ou desmarca a estrutura (sem confundir com arrastar)
// - snapshots() gera imagens fixas (frente, direita, esquerda) para a ficha impressa
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { structureLabel } from './structures.js';
import { PAIN_RGB, HOVER_RGB, rgbHex } from './views.js';

import MODEL_URL from './cabeca-pescoco.glb?url';

export const COLORS = {
  bone: 0xe8e0cc,
  teeth: 0xf7f4ec,
  muscle: 0xb4554b,
  joint: 0x5f9fc4,
  disc: 0x2f6f9e, // disco articular: azul escuro
  capsule: 0x9fd0ea, // cápsula articular: azul claro
  selected: rgbHex(PAIN_RGB), // mesma cor da ilustração 2D (#FF7048)
  // Base do material marcado: mais escura que PAIN_RGB porque a luz da cena clareia;
  // na tela o resultado fica igual ao laranja da ilustração.
  selectedBase: 0xe8461e,
  hover: rgbHex(HOVER_RGB),
};

let modelPromise;
function loadModel() {
  modelPromise ||= new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    loader.load(MODEL_URL, (gltf) => resolve(gltf.scene), undefined, reject);
  });
  return modelPromise;
}

// Disco e cápsula são sólidos (sem transparência, que misturava as cores e deixava o outro lado
// aparecer). O disco fica dentro da cápsula: ele é desenhado antes e marca o stencil, e a cápsula
// não pinta por cima dele. Assim o disco aparece como uma "janela" na própria cápsula, igual ao
// mapa de toque da ilustração 2D.
export const ATM_ORDER = { atmDisc: 1, atmCapsule: 2 };
const STENCIL = {
  atmDisc: { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp },
  atmCapsule: { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.KeepStencilOp },
};
export function makeMaterial(kind, group) {
  if (group === 'atmDisc') return new THREE.MeshPhysicalMaterial({ color: COLORS.disc, roughness: 0.4, metalness: 0, ...STENCIL.atmDisc });
  if (group === 'atmCapsule') return new THREE.MeshPhysicalMaterial({ color: COLORS.capsule, roughness: 0.45, metalness: 0, ...STENCIL.atmCapsule });
  const base = {
    bone: { color: COLORS.bone, roughness: 0.78, metalness: 0 },
    teeth: { color: COLORS.teeth, roughness: 0.35, metalness: 0 },
    muscle: { color: COLORS.muscle, roughness: 0.55, metalness: 0, sheen: 0.4, sheenColor: new THREE.Color(0xffc2b5) },
    joint: { color: COLORS.joint, roughness: 0.4, metalness: 0 },
  }[kind] || { color: 0xcccccc };
  return new THREE.MeshPhysicalMaterial(base);
}

export class AnatomyViewer {
  constructor({ onToggle, onHover } = {}) {
    this.onToggle = onToggle;
    this.onHover = onHover;
    this.selected = new Set();
    this.layers = { bone: true, muscle: true };
    this.pickables = [];
    this.hovered = null;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, stencil: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'viewer-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(32, 1, 1, 1000);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a9aa6, 1.4));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(30, 50, 60);
    const rim = new THREE.DirectionalLight(0xcfe9ff, 1.1);
    rim.position.set(-40, 20, -50);
    this.camera.add(key, rim); // a luz acompanha a câmera: o lado visível fica sempre iluminado
    this.scene.add(this.camera);

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.enablePan = false;
    this.controls.minDistance = 28;
    this.controls.maxDistance = 120;
    this.controls.minPolarAngle = Math.PI * 0.18;
    this.controls.maxPolarAngle = Math.PI * 0.82;
    this.controls.rotateSpeed = 0.8;
    this.controls.addEventListener('change', () => this.requestRender());

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.down = null;
    this.canvas.addEventListener('pointerdown', (e) => { this.down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
    this.canvas.addEventListener('pointerup', (e) => this.handleTap(e));
    this.canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !e.buttons) this.handleHover(e); });
    this.canvas.addEventListener('pointerleave', () => this.setHover(null));

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.ready = this.init();
  }

  async init() {
    const model = (await loadModel()).clone(true);
    model.traverse((o) => {
      if (!o.isMesh) return;
      const info = o.userData || {};
      o.userData = { ...info };
      o.material = makeMaterial(info.kind, info.group);
      o.renderOrder = ATM_ORDER[info.group] || 0;
      o.userData.baseColor = o.material.color.getHex();
      o.userData.baseSheen = o.material.sheen;
      if (info.kind === 'muscle' || info.kind === 'joint') this.pickables.push(o);
    });
    this.model = model;
    this.scene.add(model);
    // Enquadra pelo crânio e coluna cervical (o trapézio desce até os ombros e afastaria demais).
    const box = new THREE.Box3();
    model.traverse((o) => { if (o.isMesh && (o.userData.kind === 'bone' || o.userData.kind === 'teeth')) box.expandByObject(o); });
    this.center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    this.radius = Math.max(size.x, size.y, size.z) * 0.62;
    this.controls.target.copy(this.center);
    this.controls.minDistance = this.radius * 0.9;
    this.controls.maxDistance = this.radius * 5;
    this.setView('front', false);
    this.applySelection();
  }

  mount(container) {
    if (this.container) this.resizeObserver.unobserve(this.container);
    this.container = container;
    container.prepend(this.canvas);
    this.resizeObserver.observe(container);
    this.resize();
  }

  resize() {
    if (!this.container) return;
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.requestRender();
  }

  requestRender() {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = null;
      const moving = this.controls.update();
      this.renderer.render(this.scene, this.camera);
      if (moving || this.tween) this.requestRender();
    });
  }

  /** Vistas prontas: frente, direita (lado direito do paciente), esquerda, trás. */
  setView(name, animate = true) {
    const az = { front: 0, right: -Math.PI / 2, left: Math.PI / 2, back: Math.PI }[name] ?? 0;
    this.orbitTo(az, Math.PI / 2 - 0.08, animate, this.fitDistance());
  }

  /** Gira para a esquerda/direita em passos de 45°. */
  rotateBy(delta) {
    const sph = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target));
    this.orbitTo(sph.theta + delta, sph.phi, true);
  }

  fitDistance() {
    const vfov = THREE.MathUtils.degToRad(this.camera.fov) / 2;
    const hfov = Math.atan(Math.tan(vfov) * Math.max(this.camera.aspect, 0.1));
    return (this.radius * 1.02) / Math.sin(Math.min(vfov, hfov));
  }

  orbitTo(theta, phi, animate, radius) {
    const target = this.controls.target;
    const offset = this.camera.position.clone().sub(target);
    const fresh = offset.lengthSq() < 1;
    const from = fresh ? new THREE.Spherical(this.fitDistance(), phi, theta) : new THREE.Spherical().setFromVector3(offset);
    const to = new THREE.Spherical(radius ?? from.radius, phi, theta);
    // Caminho mais curto ao redor da cabeça.
    let d = to.theta - from.theta;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now();
    const dur = animate && !reduce ? 450 : 0;
    const step = () => {
      const k = dur ? Math.min(1, (performance.now() - start) / dur) : 1;
      const e = 1 - Math.pow(1 - k, 3);
      const s = new THREE.Spherical(from.radius + (to.radius - from.radius) * e, from.phi + (to.phi - from.phi) * e, from.theta + d * e);
      this.camera.position.setFromSpherical(s).add(target);
      this.camera.lookAt(target);
      this.renderer.render(this.scene, this.camera);
      if (k < 1) { this.tween = requestAnimationFrame(step); } else { this.tween = null; this.requestRender(); }
    };
    if (this.tween) cancelAnimationFrame(this.tween);
    step();
  }

  zoom(factor) {
    const target = this.controls.target;
    const v = this.camera.position.clone().sub(target);
    const len = THREE.MathUtils.clamp(v.length() * factor, this.controls.minDistance, this.controls.maxDistance);
    this.camera.position.copy(target).add(v.setLength(len));
    this.requestRender();
  }

  setLayer(kind, visible) {
    this.layers[kind] = visible;
    this.model?.traverse((o) => {
      if (!o.isMesh) return;
      const k = o.userData.kind;
      if (kind === 'bone' && (k === 'bone' || k === 'teeth')) o.visible = visible;
      if (kind === 'muscle' && (k === 'muscle' || k === 'joint')) o.visible = visible;
    });
    this.requestRender();
  }

  setSelected(keys) {
    this.selected = new Set(keys);
    this.applySelection();
  }

  applySelection() {
    for (const o of this.pickables) {
      const key = o.name;
      const on = this.selected.has(key);
      const hover = this.hovered === key;
      const m = o.material;
      m.color.setHex(on ? COLORS.selectedBase : hover ? COLORS.hover : o.userData.baseColor);
      // Brilho próprio na mesma cor: o laranja continua vivo mesmo no lado da sombra e com o
      // tratamento de luz da cena, igual ao músculo marcado na ilustração.
      m.emissive.setHex(on ? COLORS.selected : hover ? COLORS.hover : 0x000000);
      m.emissiveIntensity = on ? 0.1 : hover ? 0.08 : 0;
      m.sheen = on ? 0 : o.userData.baseSheen ?? 0; // sem o reflexo rosado do músculo comum
    }
    this.requestRender();
  }

  pick(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const visible = [...this.pickables, ...(this.layers.bone ? this.boneMeshes() : [])].filter((o) => o.visible);
    const hits = this.raycaster.intersectObjects(visible, false);
    let hit = hits[0];
    // A cápsula envolve o disco: tocar onde o disco aparece (a "janela") marca o disco.
    if (hit?.object.userData.group === 'atmCapsule') {
      const inner = hits.find((h) => h.object !== hit.object);
      if (inner?.object.userData.group === 'atmDisc') hit = inner;
    }
    // Osso na frente bloqueia o músculo de trás (como na anatomia real).
    return hit && this.pickables.includes(hit.object) ? hit.object.name : null;
  }

  boneMeshes() {
    this.bones ||= [];
    if (!this.bones.length) this.model?.traverse((o) => { if (o.isMesh && (o.userData.kind === 'bone' || o.userData.kind === 'teeth')) this.bones.push(o); });
    return this.bones;
  }

  handleTap(e) {
    if (!this.down) return;
    const moved = Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y);
    const quick = performance.now() - this.down.t < 500;
    this.down = null;
    if (moved > 6 || !quick) return; // foi arraste, não toque
    const key = this.pick(e);
    if (key) this.onToggle?.(key);
  }

  handleHover(e) {
    this.setHover(this.pick(e), e);
  }

  setHover(key, e) {
    if (key === this.hovered) { if (key && e) this.onHover?.(structureLabel(key), e); return; }
    this.hovered = key;
    this.canvas.style.cursor = key ? 'pointer' : 'grab';
    this.onHover?.(key ? structureLabel(key) : '', e);
    this.applySelection();
  }

  /** Imagens fixas (PNG) da frente, lado direito e lado esquerdo, para a impressão. */
  async snapshots(size = 520) {
    await this.ready;
    const prev = { pos: this.camera.position.clone(), aspect: this.camera.aspect, w: this.canvas.width, h: this.canvas.height, layers: { ...this.layers }, hovered: this.hovered };
    this.hovered = null;
    this.setLayer('bone', true); this.setLayer('muscle', true);
    this.applySelection();
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(size, size, false);
    this.camera.aspect = 1; this.camera.updateProjectionMatrix();
    const shots = {};
    for (const view of ['front', 'right', 'left']) {
      this.setView(view, false);
      this.renderer.render(this.scene, this.camera);
      shots[view] = this.canvas.toDataURL('image/png');
    }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.camera.position.copy(prev.pos);
    this.setLayer('bone', prev.layers.bone); this.setLayer('muscle', prev.layers.muscle);
    this.hovered = prev.hovered;
    this.resize();
    return shots;
  }
}

let shared;
/** Um único visualizador por sessão: trocar de etapa não recarrega o modelo. */
export function getViewer(opts) {
  if (!shared) shared = new AnatomyViewer(opts);
  else Object.assign(shared, opts);
  return shared;
}

/** Gera as imagens para a impressão mesmo se a aba 3D nunca foi aberta. */
export async function snapshotsFor(keys) {
  const v = getViewer({});
  v.setSelected(keys);
  if (!v.container) {
    const off = document.createElement('div');
    off.style.cssText = 'position:fixed;left:-9999px;top:0;width:520px;height:520px';
    document.body.append(off);
    v.mount(off);
    const shots = await v.snapshots();
    off.remove();
    v.container = null;
    return shots;
  }
  return v.snapshots();
}
