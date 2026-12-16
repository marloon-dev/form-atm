// Página de lançamento do Form ATM: navegação, tour de telas, download recomendado e animações.
// Sem dependências; a página funciona por completo mesmo se este script falhar (links de fallback).
const REPO = 'marloon-dev/form-atm';
const RELEASES = `https://github.com/${REPO}/releases/latest`;

/* ---------- barra de navegação ganha borda ao rolar ---------- */
const nav = document.querySelector('.nav');
const onScroll = () => nav.classList.toggle('is-scrolled', window.scrollY > 8);
addEventListener('scroll', onScroll, { passive: true }); onScroll();

/* ---------- tour: abas acessíveis (setas, Home/End) ---------- */
const tabs = [...document.querySelectorAll('.tour-tabs [role="tab"]')];
const panel = document.querySelector('#tour-panel');
const imgD = panel.querySelector('[data-desktop]');
const imgM = panel.querySelector('[data-mobile]');
const capT = panel.querySelector('[data-caption-title]');
const capP = panel.querySelector('[data-caption-text]');
const preload = (src) => new Promise((ok) => { const i = new Image(); i.onload = i.onerror = ok; i.src = src; });

async function select(tab, focus = false) {
  tabs.forEach((t) => { const on = t === tab; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; });
  if (focus) tab.focus();
  tab.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  panel.setAttribute('aria-labelledby', tab.id);
  const shot = tab.dataset.shot;
  const d = `img/desktop-${shot}.webp`, m = `img/mobile-${shot}.webp`;
  panel.classList.add('is-swapping');
  await Promise.all([preload(d), preload(m), new Promise((r) => setTimeout(r, 160))]);
  if (tab.getAttribute('aria-selected') !== 'true') return; // outra aba foi escolhida enquanto carregava
  imgD.src = d; imgM.src = m;
  imgD.alt = `Tela ${tab.dataset.title} no computador`; imgM.alt = `Tela ${tab.dataset.title} no celular`;
  capT.textContent = tab.dataset.title; capP.textContent = tab.dataset.text;
  panel.classList.remove('is-swapping');
}
tabs.forEach((t, i) => {
  t.setAttribute('aria-selected', i === 0); t.tabIndex = i === 0 ? 0 : -1;
  t.addEventListener('click', () => select(t));
  t.addEventListener('keydown', (e) => {
    const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (k) { e.preventDefault(); select(tabs[(i + k + tabs.length) % tabs.length], true); }
    if (e.key === 'Home') { e.preventDefault(); select(tabs[0], true); }
    if (e.key === 'End') { e.preventDefault(); select(tabs[tabs.length - 1], true); }
  });
});
// Pré-carrega as telas do tour quando a seção se aproxima, para a troca ser instantânea.
new IntersectionObserver((entries, obs) => {
  if (!entries.some((e) => e.isIntersecting)) return;
  obs.disconnect();
  tabs.forEach((t) => { preload(`img/desktop-${t.dataset.shot}.webp`); preload(`img/mobile-${t.dataset.shot}.webp`); });
}, { rootMargin: '600px' }).observe(panel);

/* ---------- download recomendado para o aparelho ---------- */
function detect() {
  const ua = navigator.userAgent;
  const p = (navigator.userAgentData?.platform || navigator.platform || '').toLowerCase();
  if (/android/i.test(ua)) return 'android';
  if (/iphone|ipad|ipod/i.test(ua) || (p === 'macintel' && navigator.maxTouchPoints > 1)) return 'ios';
  if (p.includes('mac') || /Mac OS X/.test(ua)) return 'mac';
  if (p.includes('win') || /Windows/.test(ua)) return 'windows';
  if (p.includes('linux') || /Linux|X11/.test(ua)) return 'linux';
  return null;
}
const LABELS = { android: 'Android', mac: 'Mac', windows: 'Windows', linux: 'Linux', ios: 'iPhone e iPad' };
const os = detect();
const card = os && document.querySelector(`.dl[data-platform="${os}"]`);
if (card) {
  card.classList.add('is-recommended');
  const main = card.querySelector('.btn');
  const box = document.querySelector('[data-recommend]');
  const link = box.querySelector('[data-recommend-link]');
  box.querySelector('[data-recommend-title]').textContent = `Form ATM para ${LABELS[os]}`;
  const sync = () => { link.href = main.href; link.textContent = main.textContent.trim(); };
  sync(); box.hidden = false;
  new MutationObserver(sync).observe(main, { attributes: true, childList: true, subtree: true });
  const hero = document.querySelector('[data-hero-download]');
  if (hero) {
    hero.querySelector('span').textContent = os === 'ios' ? 'Usar no iPhone' : `Baixar para ${LABELS[os]}`;
    hero.href = main.href; // baixa direto o instalador do aparelho
  }
}

/* ---------- versão mais recente: links diretos e tamanhos ---------- */
// Os botões já apontam para releases/latest/download/<nome fixo> (baixa direto, mesmo sem este script).
// A API só completa com o tamanho de cada arquivo e a data da versão.
const MATCH = {
  apk: /^Form-ATM-android\.apk$/, dmg: /^Form-ATM-mac\.dmg$/, exe: /^Form-ATM-windows-setup\.exe$/, msi: /^Form-ATM-windows\.msi$/,
  appimage: /^Form-ATM-linux\.AppImage$/, deb: /^Form-ATM-linux\.deb$/, rpm: /^Form-ATM-linux\.rpm$/, sums: /^SHA256SUMS\.txt$/,
};
const mb = (b) => `${(b / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: b > 52428800 ? 0 : 1 })} MB`;
fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } })
  .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
  .then((rel) => {
    const version = String(rel.tag_name || '').replace(/^v/, '');
    for (const [key, re] of Object.entries(MATCH)) {
      const asset = (rel.assets || []).find((a) => re.test(a.name));
      if (!asset) continue;
      document.querySelectorAll(`[data-size="${key}"]`).forEach((s) => { s.textContent = `· ${mb(asset.size)}`; });
    }
    if (version) {
      document.querySelectorAll('[data-version]').forEach((el) => { el.textContent = version; });
      const date = rel.published_at ? new Date(rel.published_at).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
      const line = document.querySelector('[data-release-line]');
      line.textContent = '';
      line.append(`Versão ${version}${date ? `, publicada em ${date}` : ''}. `);
      const all = Object.assign(document.createElement('a'), { href: rel.html_url || RELEASES, textContent: 'O que há de novo' });
      line.append(all, '.');
    }
  })
  .catch(() => { /* sem API (limite ou offline): os links continuam apontando para a página de releases */ });

/* ---------- aparição suave ao rolar ---------- */
if (!matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
  const items = document.querySelectorAll('.section-head, .feature, .tour, .split-copy, .split-art, .privacy li, .dl, .steps li, .faq details, .cta-in');
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('is-visible'); io.unobserve(e.target); }
  }), { rootMargin: '0px 0px -8% 0px' });
  items.forEach((el, i) => { el.classList.add('reveal'); el.style.transitionDelay = `${(i % 3) * 70}ms`; io.observe(el); });
}
