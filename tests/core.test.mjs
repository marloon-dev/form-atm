import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, getAtPath, getProgress, setAtPath, stageDone, obcSleep, obcAwake, normalizeState } from '../src/core.js';

test('assessment starts empty and contains every OBC item', () => {
  const state = createInitialState();
  assert.equal(state.identity.name, '');
  assert.equal(obcSleep().length, 2);
  assert.equal(obcAwake().length, 19);
  assert.equal(Object.keys(state.habits.awake).length, 19);
});

test('nested update helper writes and reads model values', () => {
  const state = createInitialState();
  setAtPath(state, 'identity.name', 'Paciente teste');
  assert.equal(getAtPath(state, 'identity.name'), 'Paciente teste');
});

test('progress increases as answered values are added and remains bounded', () => {
  const state = createInitialState();
  const start = getProgress(state);
  state.identity.name = 'Paciente teste';
  state.symptoms.headache.right = ['Nenhum'];
  const next = getProgress(state);
  assert.ok(next.answered > start.answered);
  assert.ok(next.percent >= 0 && next.percent <= 100);
});

test('stage completion follows required identification fields', () => {
  const state = createInitialState();
  assert.equal(stageDone(state, 'patient'), false);
  state.identity.name = 'Paciente teste';
  state.identity.age = '38';
  assert.equal(stageDone(state, 'patient'), true);
});

test('normalizeState keeps saved answers and fills fields added later', async () => {
  const { normalizeState } = await import('../src/core.js');
  const restored = normalizeState({ version: 1, identity: { name: 'Ana' }, habits: { awake: { 3: '2' } } });
  assert.equal(restored.identity.name, 'Ana');
  assert.equal(restored.habits.awake[3], '2');
  assert.equal(restored.habits.awake[21], '');
  assert.ok(restored.meta.id);
  assert.deepEqual(restored.painMap.locations, []);
});

test('normalizeState rejects unknown formats', async () => {
  const { normalizeState } = await import('../src/core.js');
  assert.equal(normalizeState({ version: 99, identity: { name: 'X' } }).identity.name, '');
  assert.equal(normalizeState(null).identity.name, '');
});

test('fileNameFor builds a readable, safe Drive file name', async () => {
  const { fileNameFor } = await import('../src/core.js');
  const state = createInitialState();
  state.identity.name = '  Maria / da: Silva ';
  state.identity.date = '2026-12-15';
  assert.equal(fileNameFor(state), 'Maria da Silva — 2026-12-15.json');
});

test('rótulos das estruturas 3D', async () => {
  const { structureLabel, STRUCTURES_3D } = await import('../src/anatomy/structures.js');
  assert.equal(structureLabel('masseter_r'), 'Masseter — direito');
  assert.equal(structureLabel('atm_l'), 'ATM (disco e cápsula) — esquerdo'); // fichas antigas
  assert.equal(structureLabel('atmDisc_r'), 'Disco articular da ATM — direito');
  assert.equal(structureLabel('atmCapsule_l'), 'Cápsula articular da ATM — esquerdo');
  assert.ok(!STRUCTURES_3D.some((s) => s.group === 'atm'));
  assert.ok(STRUCTURES_3D.length >= 10);
});

test('estado antigo sem structures continua válido', () => {
  const s = normalizeState({ version: 1, painMap: { locations: ['tmj-r'] } });
  assert.deepEqual(s.painMap.structures, []);
});

test('comparação de versões do aviso de atualização', async () => {
  globalThis.__APP_VERSION__ = '1.0.0';
  const { isNewer } = await import('../src/update.js').catch(() => ({}));
  if (!isNewer) return; // update.js depende de módulos do navegador
  assert.equal(isNewer('v1.0.1', '1.0.0'), true);
  assert.equal(isNewer('v1.10.0', '1.9.9'), true);
  assert.equal(isNewer('v1.0.0', '1.0.0'), false);
  assert.equal(isNewer('v0.9.0', '1.0.0'), false);
});

test('ficha antiga: ATM única vira disco + cápsula do mesmo lado', async () => {
  const { normalizeState, createInitialState } = await import('../src/core.js');
  const old = createInitialState();
  old.painMap.structures = ['masseter_r', 'atm_r', 'atm_l', 'atmDisc_l'];
  const s = normalizeState(JSON.parse(JSON.stringify(old)));
  assert.deepEqual(s.painMap.structures, ['masseter_r', 'atmDisc_r', 'atmCapsule_r', 'atmDisc_l', 'atmCapsule_l']);
});

test('age comes from the birth date on the evaluation date', async () => {
  const { ageAt } = await import('../src/core.js');
  assert.equal(ageAt('1990-12-17', '2026-12-16'), 35);
  assert.equal(ageAt('1990-12-16', '2026-12-16'), 36);
  assert.equal(ageAt('', '2026-12-16'), '');
  assert.equal(ageAt('2030-01-01', '2026-12-16'), '');
  assert.equal(createInitialState().identity.birthDate, '');
});

test('contact keeps the country dial code, Portugal by default', async () => {
  const { DIAL_CODES, phoneText } = await import('../src/dial-codes.js');
  assert.equal(createInitialState().identity.contactCountry, 'PT');
  assert.ok(Object.keys(DIAL_CODES).length > 240);
  assert.equal(DIAL_CODES.PT, '351');
  assert.equal(DIAL_CODES.BR, '55');
  assert.equal(phoneText('PT', '912 345 678'), '+351 912 345 678');
  assert.equal(phoneText('BR', ''), '');
  assert.equal(phoneText('PT', '+44 20 7946 0000'), '+44 20 7946 0000');
});

test('contact field shows an example number for the chosen country', async () => {
  const { DIAL_CODES, PHONE_EXAMPLES } = await import('../src/dial-codes.js');
  assert.equal(PHONE_EXAMPLES.PT, '912 345 678');
  for (const code of Object.keys(DIAL_CODES)) assert.ok(PHONE_EXAMPLES[code], `sem exemplo: ${code}`);
});
