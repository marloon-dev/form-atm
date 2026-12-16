import test from 'node:test';
import assert from 'node:assert/strict';
import { placeLabels } from '../src/anatomy/labels.js';

const hits = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('labels for nearby points do not overlap and stay inside the image', () => {
  const items = [
    { ax: 200, ay: 300, w: 150, h: 22 },
    { ax: 210, ay: 305, w: 170, h: 22 },
    { ax: 205, ay: 310, w: 160, h: 22 },
    { ax: 5, ay: 320, w: 130, h: 22 },
  ];
  const rects = placeLabels(items, { width: 500, height: 600 });
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= 500 && r.y + r.h <= 600, `etiqueta ${i} fora da área`);
    for (let j = i + 1; j < rects.length; j++) assert.ok(!hits(r, rects[j]), `etiquetas ${i} e ${j} se sobrepõem`);
  }
});

test('labels avoid obstacles such as the caption', () => {
  const caption = { x: 10, y: 10, w: 300, h: 60 };
  const [r] = placeLabels([{ ax: 150, ay: 100, w: 120, h: 22 }], { width: 500, height: 600, obstacles: [caption] });
  assert.ok(!hits(r, caption));
});
