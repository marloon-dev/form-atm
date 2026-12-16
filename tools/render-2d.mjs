// Gera src/anatomy/2d/*.webp (ilustrações) e *-id.png (mapas de toque) + keys.json.
// Precisa do servidor de desenvolvimento rodando (npm run dev) e do Google Chrome instalado.
// Uso: node tools/render-2d.mjs [url-base]   (padrão http://localhost:5747)
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, mkdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const base = process.argv[2] || 'http://localhost:5747';
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const profile = await mkdtemp(path.join(os.tmpdir(), 'formatm-render-'));
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(CHROME, ['--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  let target;
  for (let i = 0; i < 60 && !target; i++) { await sleep(250); try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch {} }
  if (!target) throw new Error('Chrome não respondeu');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let n = 0; const pending = new Map();
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); pending.get(m.id)?.(m); pending.delete(m.id); });
  const send = (method, params = {}) => new Promise((r) => { const id = ++n; pending.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  await send('Page.navigate', { url: `${base}/tools/render-2d.html` });
  for (let i = 0; i < 240; i++) {
    await sleep(500);
    const r = await send('Runtime.evaluate', { expression: 'window.__done === true' });
    if (r.result?.result?.value) break;
    if (i === 239) throw new Error('Tempo esgotado ao desenhar');
  }
  const r = await send('Runtime.evaluate', { expression: 'JSON.stringify(window.__out)', returnByValue: true });
  const data = JSON.parse(r.result.result.value);
  const dir = new URL('../src/anatomy/2d/', import.meta.url);
  await mkdir(dir, { recursive: true });
  const bin = (url) => Buffer.from(url.split(',')[1], 'base64');
  let total = 0;
  for (const [id, v] of Object.entries(data.views)) {
    const img = bin(v.image), map = bin(v.idmap);
    await writeFile(new URL(`${id}.webp`, dir), img);
    await writeFile(new URL(`${id}-id.png`, dir), map);
    total += img.length + map.length;
    console.log(`${id.padEnd(10)} imagem ${(img.length / 1024).toFixed(0)} KB · mapa ${(map.length / 1024).toFixed(0)} KB`);
  }
  await writeFile(new URL('keys.json', dir), JSON.stringify(data.keys));
  console.log(`Total ${(total / 1024).toFixed(0)} KB`);
  ws.close();
} finally {
  chrome.kill();
  await sleep(300);
  await rm(profile, { recursive: true, force: true });
}
