import { Game } from './core/game.ts';
import { getLevel } from './core/levels.ts';
import { Renderer, VIEW_H, VIEW_W } from './render/renderer.ts';

const SAVE_KEY = 'trucksort.level';

function loadLevel(): number {
  try {
    const v = Number(localStorage.getItem(SAVE_KEY));
    return Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
  } catch {
    return 0;
  }
}

function saveLevel(i: number): void {
  try {
    localStorage.setItem(SAVE_KEY, String(i));
  } catch {
    /* storage unavailable: progress just isn't kept */
  }
}

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const renderer = new Renderer();

// ?level=N (1-based) jumps straight to a level, handy for testing layouts
const urlLevel = Number(new URLSearchParams(location.search).get('level'));
let levelIndex = Number.isFinite(urlLevel) && urlLevel >= 1 ? urlLevel - 1 : loadLevel();
let game = new Game(getLevel(levelIndex));

let dpr = 1;
let scale = 1;
let ox = 0;
let oy = 0;

function resize(): void {
  dpr = window.devicePixelRatio || 1;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  scale = Math.min(vw / VIEW_W, vh / VIEW_H);
  ox = (vw - VIEW_W * scale) / 2;
  oy = (vh - VIEW_H * scale) / 2;
  canvas.width = Math.round(vw * dpr);
  canvas.height = Math.round(vh * dpr);
  canvas.style.width = `${vw}px`;
  canvas.style.height = `${vh}px`;
}
window.addEventListener('resize', resize);
resize();

function startLevel(i: number): void {
  levelIndex = i;
  saveLevel(i);
  game = new Game(getLevel(i));
  renderer.reset();
}

canvas.addEventListener('pointerdown', (e) => {
  const x = (e.clientX - ox) / scale;
  const y = (e.clientY - oy) / scale;
  const action = renderer.hitTest(x, y);
  if (!action) return;
  if (action.kind === 'tap') game.dump(action.box);
  else if (action.kind === 'restart') startLevel(levelIndex);
  else if (action.kind === 'next') startLevel(levelIndex + 1);
});

let last = performance.now();
function frame(nowMs: number): void {
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  const now = nowMs / 1000;
  game.step(dt);
  renderer.consume(game, now);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#1b1d2a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
  renderer.render(ctx, game, levelIndex, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
