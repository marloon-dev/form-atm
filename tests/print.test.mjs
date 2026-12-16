import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/core.js';

// print.js importa platform.js, que usa @capacitor/core; em Node só precisamos do HTML.
const { buildPrintDocument } = await import('../src/print.js');

test('printed form contains every section and the answers, without signature lines', () => {
  const state = createInitialState();
  state.identity.name = 'Paciente Teste';
  state.identity.date = '2026-12-15';
  state.movement.maxOpening = 42;
  state.habits.awake[3] = '4';
  state.palpation.items.masseter.right.pain = 'S';
  state.painMap.locations = ['templeR'];
  const html = buildPrintDocument(state);
  for (const text of ['Paciente Teste', '15/12/2026', '42 mm', 'O tempo todo', 'Masseter', 'Têmpora direita', 'Hábitos orais (OBC)']) {
    assert.ok(html.includes(text), `faltou: ${text}`);
  }
  assert.ok(html.includes('class="marker"'));
  assert.ok(!html.includes('Assinatura'), 'a ficha não deve ter campos de assinatura');
});

test('printed form escapes HTML typed in the fields', () => {
  const state = createInitialState();
  state.identity.name = '<img src=x onerror=alert(1)>';
  const html = buildPrintDocument(state);
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes('&lt;img src=x'));
});
