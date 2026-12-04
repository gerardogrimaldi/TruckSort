import type { Game } from '../core/game.ts';
import { CUBES } from '../core/game.ts';
import { BELT_HALF, boxRect, CAB_W, compartmentRect, makeTrack, RING, VIEW_H, VIEW_W } from '../core/layout.ts';
import type { Pt } from '../core/track.ts';
import type { Color } from '../core/types.ts';

export { VIEW_H, VIEW_W };

/** base / light (top face) / dark (side) per color */
export const PALETTE: [string, string, string][] = [
  ['#e63946', '#ff7b86', '#a3202c'], // red
  ['#ffc93c', '#ffe48a', '#c7901a'], // yellow
  ['#06d6a0', '#6ff0cb', '#03936d'], // teal
  ['#3fa9f5', '#93d2ff', '#1f6fb0'], // blue
  ['#9b5de5', '#c9a2ff', '#6a35ac'], // purple
  ['#ff8c42', '#ffbb88', '#c85e1c'], // orange
  ['#f15bb5', '#ff9fd6', '#b0307f'], // pink
  ['#8ac926', '#bff06b', '#5b8a12'], // lime
  ['#f1f1f1', '#ffffff', '#b8b8c8'], // white
];
const BG_TOP = '#20234a';
const BG_BOTTOM = '#141633';
const PANEL = '#2c2f5c';
const TEXT = '#eef0ff';
const MUTED = '#9599c4';

const COLS = 3;
const ROWS = CUBES / COLS;
const LID_TIME = 0.3;
/** half-size of a cube on the belt (about 2-3 across) */
const BELT_CUBE = BELT_HALF * 0.4;

export type Action = { kind: 'tap'; box: number } | { kind: 'restart' } | { kind: 'next' };

interface Hit {
  x: number;
  y: number;
  w: number;
  h: number;
  action: Action;
}

interface Burst {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  spin: number;
  color: Color;
  life: number;
}

export class Renderer {
  readonly track = makeTrack();
  private hits: Hit[] = [];
  private last = 0;
  private game: Game | null = null;
  private bounce: number[] = [];
  private lidStart = new Map<number, number>();
  private burstDone = new Set<number>();
  private bursts: Burst[] = [];
  /** when the level was won (trucks then drive off) */
  private wonAt: number | null = null;

  hitTest(x: number, y: number): Action | null {
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const h = this.hits[i];
      if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h.action;
    }
    return null;
  }

  reset(): void {
    this.game = null;
  }

  consume(game: Game, now: number): void {
    if (this.game !== game) {
      this.game = game;
      this.bounce = game.boxes.map(() => -10);
      this.lidStart.clear();
      this.burstDone.clear();
      this.bursts = [];
      this.wonAt = null;
    }
    for (const e of game.drainEvents()) {
      if (e.type === 'dump') this.bounce[e.box] = now;
      else if (e.type === 'landed' && e.index % CUBES === CUBES - 1) this.bounce[e.box] = now; // a compartment filled
    }
  }

  // ---------- geometry helpers ----------

  private cubeSize(game: Game): number {
    const r = compartmentRect(0, game.boxes.length, 0, game.level.capacity);
    return Math.min(r.w / COLS, r.h / ROWS) * 0.42;
  }

  /** where stack index `index` of box j sits inside its compartment */
  private cellPos(game: Game, j: number, index: number): Pt {
    const comp = Math.floor(index / CUBES);
    const cell = index % CUBES;
    const r = compartmentRect(j, game.boxes.length, comp, game.level.capacity);
    const col = cell % COLS;
    const row = Math.floor(cell / COLS);
    const jx = Math.sin(cell * 12.9 + comp * 3.1) * 1.2;
    const jy = Math.cos(cell * 7.3 + j) * 0.8;
    return { x: r.x + ((col + 0.5) * r.w) / COLS + jx, y: r.y + r.h - ((row + 0.5) * r.h) / ROWS + jy };
  }

  private normal(t: number): Pt {
    const a = this.track.point(t);
    const b = this.track.point(t + 0.002);
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: -(b.y - a.y) / len, y: (b.x - a.x) / len };
  }

  /** a cube's spot on the belt at track t */
  private beltPos(t: number, lat: number): Pt {
    const a = this.track.point(t);
    const n = this.normal(t);
    const l = lat * (BELT_HALF - BELT_CUBE);
    return { x: a.x + n.x * l, y: a.y + n.y * l };
  }

  // ---------- frame ----------

  render(ctx: CanvasRenderingContext2D, game: Game, levelIndex: number, now: number): void {
    const dt = Math.min(0.05, Math.max(0, now - this.last));
    this.last = now;
    this.hits = [];

    const bg = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    bg.addColorStop(0, BG_TOP);
    bg.addColorStop(1, BG_BOTTOM);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    if (game.status === 'won' && this.wonAt === null) this.wonAt = now;

    this.drawHud(ctx, game, levelIndex);
    this.drawLoop(ctx, game);
    this.drawBoxes(ctx, game, now);
    this.drawMovers(ctx, game);
    this.drawTrackCubes(ctx, game);
    this.drawBursts(ctx, game, dt);
    const departed = this.wonAt !== null && now > this.wonAt + this.departTime(game, game.boxes.length);
    if (game.status === 'lost' || departed) this.drawOverlay(ctx, game);
  }

  /** seconds after winning until truck j has driven off */
  private departTime(_game: Game, j: number): number {
    return 0.45 + j * 0.14 + 1.0;
  }

  /** horizontal drive-off offset for truck j once the level is won */
  private driveOff(j: number, now: number): number {
    if (this.wonAt === null) return 0;
    const u = Math.max(0, (now - this.wonAt - 0.45 - j * 0.14) / 1.0);
    return -Math.pow(u, 2.2) * 560;
  }

  private drawHud(ctx: CanvasRenderingContext2D, game: Game, levelIndex: number): void {
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    pill(ctx, 12, 14, 112, 38);
    ctx.fillStyle = TEXT;
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.fillText(`Level ${levelIndex + 1}`, 68, 33);

    const cap = game.trackCapacity;
    const used = game.load();
    const frac = Math.min(1, used / cap);
    pill(ctx, VIEW_W / 2 - 60, 14, 120, 38);
    ctx.fillStyle = frac >= 1 ? '#ff4d6d' : frac >= 0.8 ? '#ffb703' : '#4d5299';
    ctx.beginPath();
    ctx.roundRect(VIEW_W / 2 - 54, 44, 108 * frac, 4, 2);
    ctx.fill();
    ctx.fillStyle = frac >= 1 ? '#ff8fa3' : TEXT;
    ctx.fillText(`loop ${Math.ceil(used / CUBES)}/${game.level.slots}`, VIEW_W / 2, 31);

    pill(ctx, VIEW_W - 100, 14, 88, 38);
    ctx.fillStyle = TEXT;
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText('Restart', VIEW_W - 56, 33);
    this.hits.push({ x: VIEW_W - 104, y: 6, w: 96, h: 54, action: { kind: 'restart' } });
  }

  private drawLoop(ctx: CanvasRenderingContext2D, game: Game): void {
    const rr = (inset: number) => {
      ctx.beginPath();
      ctx.roundRect(RING.cx - RING.w / 2 - inset, RING.cy - RING.h / 2 - inset, RING.w + inset * 2, RING.h + inset * 2, Math.max(6, RING.r + inset));
    };
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    rr(BELT_HALF + 8);
    ctx.fill();
    ctx.fillStyle = '#5b51b8';
    rr(BELT_HALF + 5);
    ctx.fill();
    ctx.fillStyle = '#3b347f';
    rr(BELT_HALF);
    ctx.fill();
    ctx.fillStyle = '#5b51b8';
    rr(-BELT_HALF + 2);
    ctx.fill();
    ctx.fillStyle = '#232650';
    rr(-BELT_HALF - 3);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    const marks = 56;
    for (let i = 0; i < marks; i++) {
      const t = (game.phase + i / marks) % 1;
      const p = this.track.point(t);
      const q = this.track.point(t + 0.003);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(q.y - p.y, q.x - p.x));
      ctx.beginPath();
      ctx.moveTo(-4, -7);
      ctx.lineTo(3, 0);
      ctx.lineTo(-4, 7);
      ctx.stroke();
      ctx.restore();
    }
    ctx.lineCap = 'butt';
  }

  private drawBoxes(ctx: CanvasRenderingContext2D, game: Game, now: number): void {
    const cap = game.level.capacity;
    const n = game.boxes.length;
    const cs = this.cubeSize(game);
    // stack slots currently being walked into (drawn as movers, not in place)
    const walking = new Set<string>();
    for (const m of game.movers) if (m.kind === 'in') walking.add(`${m.box}:${m.index}`);

    for (let j = 0; j < n; j++) {
      const b = game.boxes[j];
      const r = boxRect(j, n);
      const cx = r.x + r.w / 2;
      const cy = r.y + r.h / 2;

      // the back gate waits until every cube has walked in
      if (b.closing !== null && !this.lidStart.has(j) && !game.movers.some((m) => m.box === j)) this.lidStart.set(j, now);
      const lidU = this.lidStart.has(j) ? Math.min(1, (now - this.lidStart.get(j)!) / LID_TIME) : 0;
      if (lidU >= 1 && !this.burstDone.has(j)) {
        this.burstDone.add(j);
        this.burst(r.x + r.w, cy, b.cubes[0] ?? 0);
      }

      const bt = now - this.bounce[j];
      const sq = bt >= 0 && bt < 0.45 ? Math.sin(bt * 22) * Math.exp(-bt * 9) * 0.07 : 0;
      const drive = this.driveOff(j, now);
      // engine shake while pulling away
      const shake = this.wonAt !== null && drive > -2 && now > this.wonAt + 0.2 ? Math.sin(now * 70 + j) * 0.8 : 0;
      ctx.save();
      ctx.translate(drive, shake);
      ctx.translate(cx, cy);
      ctx.scale(1 + sq, 1 - sq);
      ctx.translate(-cx, -cy);

      drawTruck(ctx, r, b.closing !== null && lidU >= 1);

      for (let k = 0; k < cap; k++) {
        const c = compartmentRect(j, n, k, cap);
        fillRound(ctx, c.x, c.y, c.w, c.h, 7, '#2e2775');
        // a compartment that is full of one color and settled reads as one solid block
        const lo = k * CUBES;
        const hi = lo + CUBES;
        let settled = b.cubes.length >= hi;
        for (let i = lo; settled && i < hi; i++) if (b.cubes[i] !== b.cubes[lo] || walking.has(`${j}:${i}`)) settled = false;
        if (settled) {
          block(ctx, c.x + 1, c.y + 1, c.w - 2, c.h - 2, b.cubes[lo]);
          continue;
        }
        for (let i = lo; i < Math.min(hi, b.cubes.length); i++) {
          if (walking.has(`${j}:${i}`)) continue;
          const p = this.cellPos(game, j, i);
          cube(ctx, p.x, p.y, cs, 0, b.cubes[i]);
        }
      }

      if (lidU > 0) {
        // back gate slides down over the opening; the full cargo stays visible
        const e = 1 - Math.pow(1 - lidU, 3);
        const gh = (r.h - 8) * e;
        fillRound(ctx, r.x + r.w - 10, r.y + 4, 16, gh, 4, '#a79cff');
        for (let y = r.y + 10; y < r.y + 4 + gh - 4; y += 7) {
          ctx.fillStyle = 'rgba(60,50,140,0.35)';
          ctx.fillRect(r.x + r.w - 8, y, 12, 2);
        }
      }
      ctx.restore();

      if (b.cubes.length > 0 && b.closing === null && game.status === 'playing') {
        this.hits.push({ x: r.x - 10, y: r.y - 6, w: r.w + 20, h: r.h + 12, action: { kind: 'tap', box: j } });
      }
    }
  }

  /** cubes walking inside a box: along their row ↔ the open back ↔ the belt */
  private drawMovers(ctx: CanvasRenderingContext2D, game: Game): void {
    const cs = this.cubeSize(game);
    for (const m of game.movers) {
      const r = boxRect(m.box, game.boxes.length);
      const cell = this.cellPos(game, m.box, m.index);
      const back = { x: r.x + r.w + 4, y: cell.y };
      const belt = this.beltPos(game.backs[m.box], m.cube.lat);
      const path = m.kind === 'out' ? [cell, back, belt] : [belt, back, cell];
      const u = Math.min(1, m.u);
      const l1 = Math.hypot(path[1].x - path[0].x, path[1].y - path[0].y);
      const l2 = Math.hypot(path[2].x - path[1].x, path[2].y - path[1].y);
      const d = u * (l1 + l2);
      let p: Pt;
      if (d <= l1) {
        const f = l1 ? d / l1 : 1;
        p = { x: path[0].x + (path[1].x - path[0].x) * f, y: path[0].y + (path[1].y - path[0].y) * f };
      } else {
        const f = l2 ? (d - l1) / l2 : 1;
        p = { x: path[1].x + (path[2].x - path[1].x) * f, y: path[1].y + (path[2].y - path[1].y) * f };
      }
      const onBelt = m.kind === 'out' ? u : 1 - u;
      cube(ctx, p.x, p.y, cs + (BELT_CUBE - cs) * onBelt, 0, m.cube.color);
    }
  }

  /** every cube on the belt, each on its own; neighbors nudge each other apart */
  private drawTrackCubes(ctx: CanvasRenderingContext2D, game: Game): void {
    const cubes = game.track;
    const pos: Pt[] = cubes.map((c) => this.beltPos(game.cubeT(c), c.lat));
    const minD = BELT_CUBE * 2.1;
    for (let iter = 0; iter < 2; iter++) {
      for (let a = 0; a < pos.length; a++) {
        for (let b = a + 1; b < pos.length; b++) {
          const dx = pos[b].x - pos[a].x;
          const dy = pos[b].y - pos[a].y;
          const d2 = dx * dx + dy * dy;
          if (d2 >= minD * minD) continue;
          const d = Math.sqrt(d2) || 0.01;
          const push = (minD - d) / 2;
          const nx = d2 > 0 ? dx / d : 1;
          const ny = d2 > 0 ? dy / d : 0;
          pos[a].x -= nx * push;
          pos[a].y -= ny * push;
          pos[b].x += nx * push;
          pos[b].y += ny * push;
        }
      }
      // keep them between the rails
      for (let i = 0; i < pos.length; i++) {
        const t = game.cubeT(cubes[i]);
        const a = this.track.point(t);
        const n = this.normal(t);
        const lat = (pos[i].x - a.x) * n.x + (pos[i].y - a.y) * n.y;
        const max = BELT_HALF - BELT_CUBE;
        if (Math.abs(lat) > max) {
          const over = lat - Math.sign(lat) * max;
          pos[i].x -= n.x * over;
          pos[i].y -= n.y * over;
        }
      }
    }
    for (let i = 0; i < cubes.length; i++) {
      const c = cubes[i];
      const n = this.normal(game.cubeT(c));
      const tilt = Math.sin(c.id * 91.7) * 0.4;
      cube(ctx, pos[i].x, pos[i].y, BELT_CUBE, Math.atan2(n.x, -n.y) + tilt, c.color);
    }
  }

  private burst(x: number, y: number, color: Color): void {
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 160 + Math.random() * 260;
      this.bursts.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 220,
        rot: Math.random() * 6, spin: (Math.random() - 0.5) * 14, color, life: 0.7 + Math.random() * 0.4,
      });
    }
  }

  private drawBursts(ctx: CanvasRenderingContext2D, game: Game, dt: number): void {
    const s = this.cubeSize(game);
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.life -= dt;
      b.vy += 900 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rot += b.spin * dt;
      if (b.life <= 0) {
        this.bursts.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = Math.min(1, b.life * 2);
      cube(ctx, b.x, b.y, s * 0.9, b.rot, b.color);
      ctx.globalAlpha = 1;
    }
  }

  private drawOverlay(ctx: CanvasRenderingContext2D, game: Game): void {
    ctx.fillStyle = 'rgba(10, 11, 30, 0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const won = game.status === 'won';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = won ? '#06d6a0' : '#ff5d73';
    ctx.font = '900 36px system-ui, sans-serif';
    ctx.fillText(won ? 'Sorted!' : 'Loop jammed', VIEW_W / 2, 360);
    ctx.fillStyle = MUTED;
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(`${game.moves} taps · ${game.time.toFixed(1)}s`, VIEW_W / 2, 400);
    const bw = 190;
    const bh = 56;
    const bx = VIEW_W / 2 - bw / 2;
    const by = 440;
    fillRound(ctx, bx, by + 5, bw, bh, 18, 'rgba(0,0,0,0.35)');
    fillRound(ctx, bx, by, bw, bh, 18, won ? '#06d6a0' : '#ef476f');
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 19px system-ui, sans-serif';
    ctx.fillText(won ? 'Next level' : 'Try again', VIEW_W / 2, by + bh / 2);
    this.hits = [{ x: bx, y: by, w: bw, h: bh, action: won ? { kind: 'next' } : { kind: 'restart' } }];
  }
}

function fillRound(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function pill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  fillRound(ctx, x, y + 3, w, h, 14, 'rgba(0,0,0,0.3)');
  fillRound(ctx, x, y, w, h, 14, '#7a6ee0');
  fillRound(ctx, x + 3, y + 3, w - 6, h - 6, 11, PANEL);
}

/** Top-down truck: cab in front (left), cargo bed with an open back (right), wheels out the sides. */
function drawTruck(ctx: CanvasRenderingContext2D, r: { x: number; y: number; w: number; h: number }, sorted: boolean): void {
  const cabX = r.x - CAB_W - 4;
  const wheel = (x: number) => {
    fillRound(ctx, x, r.y - 5, 18, 9, 3, '#15142b');
    fillRound(ctx, x, r.y + r.h - 4, 18, 9, 3, '#15142b');
    fillRound(ctx, x + 4, r.y - 3, 10, 2, 1, '#3a3960');
    fillRound(ctx, x + 4, r.y + r.h + 1, 10, 2, 1, '#3a3960');
  };
  // shadow
  fillRound(ctx, cabX, r.y + 8, r.w + CAB_W + 4, r.h, 16, 'rgba(0,0,0,0.33)');
  // wheels (under the body, poking out the sides)
  wheel(cabX + 10);
  wheel(r.x + 22);
  wheel(r.x + r.w - 46);

  // cab
  fillRound(ctx, cabX, r.y + 3, CAB_W + 14, r.h - 6, 14, '#9488f2');
  fillRound(ctx, cabX + 3, r.y + 6, CAB_W + 8, r.h - 12, 11, '#8073e6');
  // windshield (facing forward = left) with a glint
  const wy = r.y + 10;
  const wh = r.h - 20;
  fillRound(ctx, cabX + 6, wy, 14, wh, 6, '#9fd8ff');
  fillRound(ctx, cabX + 8, wy + 3, 4, wh * 0.45, 2, 'rgba(255,255,255,0.7)');
  // roof
  fillRound(ctx, cabX + 23, wy + 2, CAB_W - 20, wh - 4, 6, '#9a8ff5');
  // headlights + bumper
  fillRound(ctx, cabX - 3, r.y + 8, 6, r.h - 16, 3, '#5a4fa8');
  fillRound(ctx, cabX - 2, r.y + 9, 4, 8, 2, '#fff2b3');
  fillRound(ctx, cabX - 2, r.y + r.h - 17, 4, 8, 2, '#fff2b3');
  // mirrors
  fillRound(ctx, cabX + 16, r.y - 2, 6, 6, 2, '#6457c8');
  fillRound(ctx, cabX + 16, r.y + r.h - 4, 6, 6, 2, '#6457c8');
  if (sorted) {
    // done badge on the cab roof
    const bx = cabX + 23 + (CAB_W - 20) / 2;
    const by = r.y + r.h / 2;
    ctx.fillStyle = '#06d6a0';
    ctx.beginPath();
    ctx.arc(bx, by, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx - 4, by);
    ctx.lineTo(bx - 1, by + 3);
    ctx.lineTo(bx + 4, by - 3);
    ctx.stroke();
    ctx.lineCap = 'butt';
  }

  // cargo bed: rim, inner walls, floor
  fillRound(ctx, r.x, r.y, r.w, r.h, 12, '#7a6ee0');
  fillRound(ctx, r.x + 3, r.y + 3, r.w - 6, r.h - 6, 10, '#5d50c2');
  fillRound(ctx, r.x + 6, r.y + 6, r.w - 12, r.h - 12, 8, '#352d86');
  // rim highlight along the top edge
  fillRound(ctx, r.x + 8, r.y + 1.5, r.w - 24, 2, 1, 'rgba(255,255,255,0.25)');
  // open back (right): the only way in and out
  fillRound(ctx, r.x + r.w - 9, r.y + 6, 12, r.h - 12, 3, '#2a2370');
}

/** a mini cube with a lit top face and shaded side, for a chunky 3D read */
function cube(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, rot: number, c: Color): void {
  const [base, light, dark] = PALETTE[c];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.roundRect(-s, -s + s * 0.25, s * 2, s * 2, s * 0.45);
  ctx.fill();
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.roundRect(-s, -s, s * 2, s * 1.85, s * 0.45);
  ctx.fill();
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.roundRect(-s * 0.7, -s * 0.75, s * 0.9, s * 0.5, s * 0.25);
  ctx.fill();
  ctx.restore();
}

/** a full compartment: one solid glossy block */
function block(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: Color): void {
  const [base, light, dark] = PALETTE[c];
  fillRound(ctx, x, y + 3, w, h - 3, 7, dark);
  fillRound(ctx, x, y, w, h - 5, 7, base);
  fillRound(ctx, x + 5, y + 4, w - 10, Math.min(12, h * 0.18), 5, light);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(x + 5, y + h * 0.35, 4, h * 0.4);
}
