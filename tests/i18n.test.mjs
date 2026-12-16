// Confere os arquivos de idioma: mesmas chaves do pt-BR, mesmos {marcadores},
// listas do OBC completas e nenhum HTML inesperado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { LANGUAGES, matchLanguage } from '../src/i18n/languages.js';

const dir = new URL('../src/i18n/locales/', import.meta.url);
const load = (f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
const base = load('pt-BR.json');
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));

function flatten(obj, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (k === '_meta') continue;
    if (v && typeof v === 'object' && !Array.isArray(v) && !('other' in v)) flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}
const placeholders = (v) => [...new Set([...JSON.stringify(v).matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort().join(',');
const tags = (v) => [...JSON.stringify(v).matchAll(/<\/?(\w+)/g)].map((m) => m[1]).sort().join(',');
const flatBase = flatten(base);

for (const file of files) {
  const code = file.replace('.json', '');
  test(`idioma ${code}: chaves, marcadores e listas`, () => {
    assert.ok(LANGUAGES.some((l) => l.code === code), `${code} não está em languages.js`);
    const data = load(file);
    assert.ok(data._meta?.name, 'falta _meta.name');
    assert.ok(data._meta?.obcSource, 'falta _meta.obcSource');
    const flat = flatten(data);
    for (const [key, value] of Object.entries(flatBase)) {
      assert.ok(key in flat, `${code}: falta a chave ${key}`);
      assert.equal(placeholders(flat[key]), placeholders(value), `${code}: marcadores diferentes em ${key}`);
      assert.equal(tags(flat[key]), tags(value), `${code}: HTML diferente em ${key}`);
      if (Array.isArray(value)) assert.equal(flat[key].length, value.length, `${code}: tamanho de ${key}`);
      if (value && typeof value === 'object' && 'other' in value) assert.ok(flat[key].other, `${code}: plural sem "other" em ${key}`);
    }
    for (const key of Object.keys(flat)) assert.ok(key in flatBase, `${code}: chave a mais ${key}`);
  });
}

test('idioma do aparelho escolhe o mais próximo', () => {
  const all = LANGUAGES.map((l) => l.code);
  assert.equal(matchLanguage(['pt-PT'], all), 'pt-PT');
  assert.equal(matchLanguage(['pt'], all), 'pt-BR');
  assert.equal(matchLanguage(['pt-AO'], all), 'pt-BR');
  assert.equal(matchLanguage(['es-MX', 'en'], all), 'es');
  assert.equal(matchLanguage(['zh-HK'], all), 'zh-TW');
  assert.equal(matchLanguage(['xx', 'de-AT'], all), 'de');
  assert.equal(matchLanguage(['xx'], all), 'pt-BR');
  assert.equal(matchLanguage(['de'], ['pt-BR', 'en']), 'pt-BR');
});
