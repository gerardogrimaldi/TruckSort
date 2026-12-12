// "Install" pill for the games (copied to each game's public/install.js by pwa.mjs).
// Android / desktop Chrome & Edge: opens the system install dialog.
// iPhone / iPad: shows the two Safari steps (Share -> Add to Home Screen).
// Hidden when already installed; slides away by itself; shows at most 3 times per game; ✕ = never again.
(() => {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (standalone) return;
  const game = location.pathname.split('/').filter(Boolean)[0] || 'site';
  const KEY = 'pwa-install:' + game;
  let st = {};
  try { st = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch {}
  const save = (patch) => { st = { ...st, ...patch }; try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} };
  if (st.never || (st.shown || 0) >= 3) return;

  const es = (navigator.language || '').toLowerCase().startsWith('es') || document.documentElement.lang === 'es';
  const T = es
    ? { install: 'Instalar', sub: 'Jugalo como app, sin internet', iosTitle: 'Agregalo a tu inicio', ios1: 'Tocá <b>Compartir</b>', ios2: 'Elegí <b>Agregar a inicio</b>', ok: 'Entendido', close: 'Cerrar' }
    : { install: 'Install', sub: 'Play it as an app, offline', iosTitle: 'Add it to your Home Screen', ios1: 'Tap <b>Share</b>', ios2: 'Choose <b>Add to Home Screen</b>', ok: 'Got it', close: 'Close' };

  const ua = navigator.userAgent;
  const ios = /iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  let deferred = null;
  let pill = null;
  let shownThisVisit = false;

  const css = `
  .pwa-pill{position:fixed;left:50%;top:calc(env(safe-area-inset-top) + 10px);z-index:2147483647;display:flex;align-items:center;gap:10px;
    padding:7px 8px 7px 7px;border-radius:999px;background:rgba(20,18,40,.92);color:#fff;font:600 15px/1.15 system-ui,-apple-system,sans-serif;
    box-shadow:0 8px 24px rgba(0,0,0,.35),inset 0 0 0 1px rgba(255,255,255,.12);transform:translate(-50%,-160%);transition:transform .45s cubic-bezier(.2,1.3,.4,1);
    -webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);width:max-content;max-width:calc(100vw - 20px)}
  .pwa-pill.in{transform:translate(-50%,0)}
  .pwa-pill button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;padding:0}
  .pwa-pill .go{display:flex;align-items:center;gap:10px;text-align:left;min-width:0}
  .pwa-pill .txt{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
  .pwa-pill img{width:36px;height:36px;border-radius:10px;flex-shrink:0}
  .pwa-pill small{display:block;font-weight:500;font-size:12px;opacity:.75}
  .pwa-pill .btn{background:#ffc23d;color:#2b2140;font-weight:800;border-radius:999px;padding:8px 14px;white-space:nowrap}
  .pwa-pill .x{width:30px;height:30px;border-radius:50%;opacity:.6;font-size:16px}
  .pwa-sheet{position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center;font:16px/1.35 system-ui,-apple-system,sans-serif}
  .pwa-sheet .card{width:min(440px,100%);margin:10px;margin-bottom:calc(env(safe-area-inset-bottom) + 10px);background:#fff;color:#2b2140;border-radius:22px;padding:18px 20px 16px;
    animation:pwaUp .35s cubic-bezier(.2,1.2,.4,1)}
  @keyframes pwaUp{from{transform:translateY(110%)}}
  .pwa-sheet h3{margin:0 0 12px;font-size:19px;display:flex;align-items:center;gap:10px}
  .pwa-sheet h3 img{width:40px;height:40px;border-radius:11px}
  .pwa-sheet ol{margin:0 0 14px;padding:0;list-style:none;display:flex;flex-direction:column;gap:10px}
  .pwa-sheet li{display:flex;align-items:center;gap:12px}
  .pwa-sheet li span.n{width:28px;height:28px;border-radius:50%;background:#f1ecff;display:grid;place-items:center;font-weight:800;flex-shrink:0}
  .pwa-sheet svg{width:22px;height:22px;vertical-align:-5px;color:#007aff}
  .pwa-sheet .ok{width:100%;border:0;border-radius:14px;padding:12px;background:#2b2140;color:#fff;font:700 16px system-ui,-apple-system,sans-serif;cursor:pointer}`;

  const shareIco = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>';
  const addIco = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';
  const icon = './icons/icon-192.png';

  function hide() {
    if (!pill) return;
    const p = pill;
    pill = null;
    p.classList.remove('in');
    setTimeout(() => p.remove(), 500);
  }

  function iosSheet() {
    const s = document.createElement('div');
    s.className = 'pwa-sheet';
    s.innerHTML = `<div class="card" role="dialog" aria-label="${T.iosTitle}">
      <h3><img src="${icon}" alt="">${T.iosTitle}</h3>
      <ol><li><span class="n">1</span><span>${T.ios1} ${shareIco}</span></li><li><span class="n">2</span><span>${T.ios2} ${addIco}</span></li></ol>
      <button class="ok">${T.ok}</button></div>`;
    s.addEventListener('click', (e) => { if (e.target === s || e.target.closest('.ok')) s.remove(); });
    document.body.appendChild(s);
  }

  function show() {
    if (shownThisVisit || !document.body) return;
    shownThisVisit = true;
    save({ shown: (st.shown || 0) + 1 });
    if (!document.getElementById('pwa-install-css')) {
      const style = document.createElement('style');
      style.id = 'pwa-install-css';
      style.textContent = css;
      document.head.appendChild(style);
    }
    pill = document.createElement('div');
    pill.className = 'pwa-pill';
    pill.innerHTML = `<button class="go"><img src="${icon}" alt=""><span class="txt">${document.title.split(/[—:-]/)[0].trim()}<small>${T.sub}</small></span><span class="btn">${T.install}</span></button><button class="x" aria-label="${T.close}">✕</button>`;
    pill.querySelector('.x').addEventListener('click', () => { save({ never: true }); hide(); });
    pill.querySelector('.go').addEventListener('click', async () => {
      const d = deferred;
      hide();
      if (d) {
        deferred = null;
        d.prompt();
        const choice = await d.userChoice.catch(() => null);
        if (choice && choice.outcome === 'accepted') save({ never: true });
      } else if (ios) iosSheet();
    });
    document.body.appendChild(pill);
    requestAnimationFrame(() => requestAnimationFrame(() => pill && pill.classList.add('in')));
    setTimeout(hide, 12000);
  }

  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    setTimeout(show, 1500);
  });
  addEventListener('appinstalled', () => { save({ never: true }); hide(); });
  if (ios) addEventListener('load', () => setTimeout(show, 2500));
})();
