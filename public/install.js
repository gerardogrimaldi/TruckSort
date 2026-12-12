// "Install" prompt for the games (copied to each game's public/install.js by pwa.mjs).
// - First visit: a banner at the top, once. When it goes away it shrinks into a small tab on the right edge.
// - Later visits: only the tab. Tapping it installs.
// - Android / desktop Chrome & Edge: opens the system install dialog. iPhone / iPad: shows the two Safari steps.
// - Nothing shows once the game is installed or when it's opened as the installed app.
// Everything lives in a shadow root so the game's own CSS can't restyle it.
(() => {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (standalone) return;
  const game = location.pathname.split('/').filter(Boolean)[0] || 'site';
  const KEY = 'pwa-install:' + game;
  let st = {};
  try { st = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch {}
  const save = (patch) => { st = { ...st, ...patch }; try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} };
  if (st.installed || st.hidden) return;

  const es = (navigator.language || '').toLowerCase().startsWith('es') || document.documentElement.lang === 'es';
  const T = es
    ? { install: 'Instalar', sub: 'Jugalo como app, sin internet', iosTitle: 'Agregalo a tu inicio', ios1: 'Tocá <b>Compartir</b>', ios2: 'Elegí <b>Agregar a inicio</b>', ok: 'Entendido', close: 'Cerrar', hide: 'No mostrar más' }
    : { install: 'Install', sub: 'Play it as an app, offline', iosTitle: 'Add it to your Home Screen', ios1: 'Tap <b>Share</b>', ios2: 'Choose <b>Add to Home Screen</b>', ok: 'Got it', close: 'Close', hide: "Don't show again" };

  const ua = navigator.userAgent;
  const ios = /iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const icon = new URL('./icons/icon-192.png', location.href).href;
  const name = document.title.split(/\s[—:-]\s|:/)[0].trim();
  let deferred = null;
  let root = null;
  let started = false;

  const css = `
  :host{all:initial}
  *{box-sizing:border-box;margin:0;padding:0;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;-webkit-tap-highlight-color:transparent}
  button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;line-height:1}
  .banner{position:fixed;left:50%;top:calc(env(safe-area-inset-top) + 10px);z-index:2147483647;display:flex;align-items:center;gap:10px;
    width:max-content;max-width:calc(100vw - 20px);padding:6px 6px 6px 6px;border-radius:16px;background:rgba(22,20,42,.94);color:#fff;
    box-shadow:0 10px 30px rgba(0,0,0,.35),inset 0 0 0 1px rgba(255,255,255,.1);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);
    transform:translate(-50%,-150%);transition:transform .45s cubic-bezier(.2,1.25,.4,1),opacity .35s}
  .banner.in{transform:translate(-50%,0)}
  .banner.out{transform:translate(40vw,30vh) scale(.2);opacity:0;transition:transform .5s cubic-bezier(.5,0,.7,.4),opacity .5s}
  .banner .go{display:flex;align-items:center;gap:10px;min-width:0;text-align:left}
  .banner img{width:38px;height:38px;border-radius:10px;flex-shrink:0;display:block}
  .banner .txt{min-width:0;display:flex;flex-direction:column;gap:3px}
  .banner .t1{font-size:15px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .banner .t2{font-size:12px;font-weight:500;opacity:.7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .banner .btn{margin-left:4px;background:#ffc23d;color:#2b2140;font-size:14px;font-weight:800;border-radius:10px;padding:9px 14px;white-space:nowrap}
  .banner .x{width:32px;height:32px;border-radius:8px;font-size:15px;opacity:.55;flex-shrink:0}
  .tab{position:fixed;right:0;top:62%;z-index:2147483646;display:flex;align-items:center;gap:6px;padding:6px 8px 6px 6px;
    border-radius:14px 0 0 14px;background:rgba(22,20,42,.88);box-shadow:-4px 6px 18px rgba(0,0,0,.3),inset 0 0 0 1px rgba(255,255,255,.1);
    transform:translateX(110%);transition:transform .4s cubic-bezier(.2,1.25,.4,1)}
  .tab.in{transform:translateX(0)}
  .tab img{width:30px;height:30px;border-radius:8px;display:block}
  .tab .arrow{width:16px;height:16px;color:#ffc23d}
  .sheet{position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center}
  .card{width:min(420px,100%);margin:10px;margin-bottom:calc(env(safe-area-inset-bottom) + 10px);background:#fff;color:#2b2140;border-radius:22px;padding:18px 20px 14px;
    animation:up .35s cubic-bezier(.2,1.2,.4,1)}
  @keyframes up{from{transform:translateY(110%)}}
  .card h3{font-size:19px;font-weight:800;display:flex;align-items:center;gap:10px;margin-bottom:14px}
  .card h3 img{width:40px;height:40px;border-radius:11px}
  .card ol{list-style:none;display:flex;flex-direction:column;gap:10px;margin-bottom:16px;font-size:16px;line-height:1.3}
  .card li{display:flex;align-items:center;gap:12px}
  .card .n{width:28px;height:28px;border-radius:50%;background:#f1ecff;display:grid;place-items:center;font-weight:800;flex-shrink:0}
  .card svg{width:22px;height:22px;vertical-align:-5px;color:#007aff}
  .card .ok{width:100%;border-radius:14px;padding:13px;background:#2b2140;color:#fff;font-size:16px;font-weight:700}
  .card .hide{display:block;margin:10px auto 0;font-size:13px;color:#8a83a3;padding:4px}`;

  const shareIco = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>';
  const addIco = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';
  const arrowIco = '<svg class="arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v12M6 11l6 6 6-6M5 21h14"/></svg>';

  function mount() {
    if (root) return root;
    const host = document.createElement('div');
    host.id = 'pwa-install';
    document.body.appendChild(host);
    root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${css}</style>`;
    return root;
  }
  const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
  const slideIn = (node) => requestAnimationFrame(() => requestAnimationFrame(() => node.classList.add('in')));

  async function install() {
    if (deferred) {
      const d = deferred;
      deferred = null;
      d.prompt();
      const choice = await d.userChoice.catch(() => null);
      if (choice && choice.outcome === 'accepted') done();
    } else if (ios) iosSheet();
  }

  function done() {
    save({ installed: true });
    if (root) root.host.remove();
    root = null;
  }

  function showTab() {
    const r = mount();
    if (r.querySelector('.tab')) return;
    const tab = el(`<button class="tab" aria-label="${T.install} ${name}"><img src="${icon}" alt="">${arrowIco}</button>`);
    tab.addEventListener('click', install);
    r.appendChild(tab);
    slideIn(tab);
  }

  function showBanner() {
    save({ bannerSeen: true });
    const r = mount();
    const b = el(`<div class="banner" role="dialog" aria-label="${T.install} ${name}">
      <button class="go"><img src="${icon}" alt=""><span class="txt"><span class="t1">${name}</span><span class="t2">${T.sub}</span></span><span class="btn">${T.install}</span></button>
      <button class="x" aria-label="${T.close}">✕</button></div>`);
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      b.classList.add('out');
      setTimeout(() => { b.remove(); showTab(); }, 450);
    };
    b.querySelector('.go').addEventListener('click', () => { close(); install(); });
    b.querySelector('.x').addEventListener('click', close);
    r.appendChild(b);
    slideIn(b);
    setTimeout(close, 9000);
  }

  function iosSheet() {
    const r = mount();
    const s = el(`<div class="sheet"><div class="card" role="dialog" aria-label="${T.iosTitle}">
      <h3><img src="${icon}" alt="">${T.iosTitle}</h3>
      <ol><li><span class="n">1</span><span>${T.ios1} ${shareIco}</span></li><li><span class="n">2</span><span>${T.ios2} ${addIco}</span></li></ol>
      <button class="ok">${T.ok}</button><button class="hide">${T.hide}</button></div></div>`);
    s.addEventListener('click', (e) => {
      const t = e.target;
      if (t.closest && t.closest('.hide')) { save({ hidden: true }); r.host.remove(); root = null; return; }
      if (t === s || (t.closest && t.closest('.ok'))) s.remove();
    });
    r.appendChild(s);
  }

  function start() {
    if (started || !document.body) return;
    started = true;
    if (st.bannerSeen) showTab();
    else showBanner();
  }

  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    setTimeout(start, 1500);
  });
  addEventListener('appinstalled', done);
  if (ios) addEventListener('load', () => setTimeout(start, 2500));
})();
