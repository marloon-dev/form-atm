// Lista as malhas (estruturas anatômicas) de um FBX do Z-Anatomy. Uso: node tools/fbx-list.mjs arquivo.fbx [filtro]
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';

globalThis.self ??= globalThis;
const [file, filter = ''] = process.argv.slice(2);
const buf = await readFile(file);
const loader = new FBXLoader();
loader.manager.setURLModifier(() => 'data:,'); // ignora texturas
const root = loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
const re = new RegExp(filter, 'i');
root.traverse((o) => {
  if (o.isMesh && re.test(o.name)) console.log(`${o.name}\t${o.geometry.attributes.position.count}`);
});
