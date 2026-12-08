import type { Game } from '../core/game.ts';
import { CUBES } from '../core/game.ts';
import {
  BELT_HALF,
  CAB_LEN,
  CARGO,
  CARGO_LEN,
  compartmentLocal,
  PLAY,
  toLocal,
  toWorld,
  TRUCK_LEN,
  TRUCK_W,
  VIEW_H,
  VIEW_W,
} from '../core/layout.ts';
import type { TruckSpot } from '../core/layout.ts';
import type { Path, Pt } from '../core/path.ts';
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
/** the belt's chevrons drift at this fraction of the real belt speed (looks calmer; cubes keep full speed) */
const CHEVRON_SPEED = 0.35;
/** half-size of a cube on the belt (about 2-3 across) */
const BELT_CUBE = BELT_HALF * 0.42;

export type Action = { kind: 'tap'; box: number } | { kind: 'restart' } | { kind: 'next' };

interface Hit {
  spot?: TruckSpot;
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
  private hits: Hit[] = [];
  private last = 0;
  private lastPhase = 0;
  private chevronPhase = 0;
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
      // trucks are rotated: test in the truck's own frame
      const p = h.spot ? toLocal(h.spot, { x, y }) : { x, y };
      if (p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h) return h.action;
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

  private path(game: Game): Path {
    return game.level.layout.path;
  }

  private spot(game: Game, j: number): TruckSpot {
    return game.level.layout.trucks[j];
  }

  private cubeSize(game: Game): number {
    const r = compartmentLocal(0, game.level.capacity);
    return Math.min(r.w / COLS, r.h / ROWS) * 0.42;
  }

  /** where stack index `index` of a box sits, in that truck's local frame */
  private cellLocal(game: Game, index: number): Pt {
    const comp = Math.floor(index / CUBES);
    const cell = index % CUBES;
    const r = compartmentLocal(comp, game.level.capacity);
    const col = cell % COLS;
    const row = Math.floor(cell / COLS);
    const jx = Math.sin(cell * 12.9 + comp * 3.1) * 0.8;
    const jy = Math.cos(cell * 7.3) * 0.6;
    return { x: r.x + ((col + 0.5) * r.w) / COLS + jx, y: r.y + r.h - ((row + 0.5) * r.h) / ROWS + jy };
  }

  /** a cube's spot on the belt at track t (lat -1..1 across the belt) */
  private beltPos(path: Path, t: number, lat: number): Pt & { visible: boolean } {
    const a = path.point(t);
    const n = path.normal(t);
    const l = lat * (BELT_HALF - BELT_CUBE);
    return { x: a.x + n.x * l, y: a.y + n.y * l, visible: a.visible };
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

    // everything on the board is clipped to the play area: belts that leave the screen get cut
    ctx.save();
    ctx.beginPath();
    ctx.rect(PLAY.x, PLAY.y, PLAY.w, PLAY.h);
    ctx.clip();
    this.drawBelt(ctx, game);
    this.drawTrucks(ctx, game, now);
    this.drawMovers(ctx, game);
    this.drawTrackCubes(ctx, game);
    this.drawBursts(ctx, game, dt);
    ctx.restore();

    this.drawHud(ctx, game, levelIndex);
    const departed = this.wonAt !== null && now > this.wonAt + 0.45 + game.boxes.length * 0.14 + 1.0;
    if (game.status === 'lost' || departed) this.drawOverlay(ctx, game);
  }

  /** forward drive-off distance for truck j once the level is won */
  private driveOff(j: number, now: number): number {
    if (this.wonAt === null) return 0;
    const u = Math.max(0, (now - this.wonAt - 0.45 - j * 0.14) / 1.0);
    return Math.pow(u, 2.2) * 700;
  }

  private drawHud(ctx: CanvasRenderingContext2D, game: Game, levelIndex: number): void {
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    pill(ctx, 12, 14, 112, 38);
    ctx.fillStyle = TEXT;
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.fillText(`Level ${levelIndex + 1}`, 68, 33);

    // special levels (8, 9, 10 of every set) get a small tag under the level number
    const tag = game.level.name.split(' · ')[1]
    if (tag && tag !== 'Breather') {
      ctx.font = '800 11px system-ui, sans-serif'
      const w = ctx.measureText(tag.toUpperCase()).width + 18
      ctx.fillStyle = tag === 'Final' ? '#ff4d6d' : '#ffb703'
      ctx.beginPath()
      ctx.roundRect(68 - w / 2, 56, w, 18, 9)
      ctx.fill()
      ctx.fillStyle = '#1b1d3a'
      ctx.fillText(tag.toUpperCase(), 68, 65.5)
      ctx.font = '800 16px system-ui, sans-serif'
    }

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

  /** stroke the visible part of the belt path (tunnels are skipped) */
  private tracePath(ctx: CanvasRenderingContext2D, path: Path): void {
    ctx.beginPath();
    let pen = false;
    for (const p of path.pieces) {
      if (p.kind === 'tunnel') {
        pen = false;
        continue;
      }
      if (p.kind === 'line') {
        if (!pen) ctx.moveTo(p.a.x, p.a.y);
        ctx.lineTo(p.b.x, p.b.y);
      } else {
        const sx = p.c.x + p.r * Math.cos(p.a0);
        const sy = p.c.y + p.r * Math.sin(p.a0);
        if (!pen) ctx.moveTo(sx, sy);
        ctx.arc(p.c.x, p.c.y, p.r, p.a0, p.a0 + p.sweep, p.sweep < 0);
      }
      pen = true;
    }
    if (path.pieces.every((p) => p.kind !== 'tunnel')) ctx.closePath();
  }

  private drawBelt(ctx: CanvasRenderingContext2D, game: Game): void {
    const path = this.path(game);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'butt';
    const layers: [number, string][] = [
      [BELT_HALF * 2 + 16, 'rgba(0,0,0,0.25)'],
      [BELT_HALF * 2 + 10, '#5b51b8'],
      [BELT_HALF * 2, '#3b347f'],
    ];
    for (const [w, color] of layers) {
      ctx.lineWidth = w;
      ctx.strokeStyle = color;
      this.tracePath(ctx, path);
      ctx.stroke();
    }
    // chevrons drifting with the belt
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    const step = 30;
    const n = Math.floor(path.length / step);
    // follow the belt's movement, but slowed down
    const moved = (((game.phase - this.lastPhase) % 1) + 1) % 1;
    this.lastPhase = game.phase;
    this.chevronPhase = (this.chevronPhase + moved * CHEVRON_SPEED) % 1;
    for (let i = 0; i < n; i++) {
      const t = (this.chevronPhase + i / n) % 1;
      const p = path.point(t);
      if (!p.visible) continue;
      const tg = path.tangent(t);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(tg.y, tg.x));
      ctx.beginPath();
      ctx.moveTo(-3, -6);
      ctx.lineTo(3, 0);
      ctx.lineTo(-3, 6);
      ctx.stroke();
      ctx.restore();
    }
    ctx.lineCap = 'butt';
  }

  private drawTrucks(ctx: CanvasRenderingContext2D, game: Game, now: number): void {
    const cap = game.level.capacity;
    const cs = this.cubeSize(game);
    const walking = new Set<string>();
    for (const m of game.movers) if (m.kind === 'in') walking.add(`${m.box}:${m.index}`);

    for (let j = 0; j < game.boxes.length; j++) {
      const b = game.boxes[j];
      const s = this.spot(game, j);

      // the back gate waits until every cube has walked in
      if (b.closing !== null && !this.lidStart.has(j) && !game.movers.some((m) => m.box === j)) this.lidStart.set(j, now);
      const lidU = this.lidStart.has(j) ? Math.min(1, (now - this.lidStart.get(j)!) / LID_TIME) : 0;
      if (lidU >= 1 && !this.burstDone.has(j)) {
        this.burstDone.add(j);
        const p = toWorld(s, { x: 0, y: 0 });
        this.burst(p.x, p.y, b.cubes[0] ?? 0);
      }

      const bt = now - this.bounce[j];
      const sq = bt >= 0 && bt < 0.45 ? Math.sin(bt * 22) * Math.exp(-bt * 9) * 0.07 : 0;
      const drive = this.driveOff(j, now);
      const shake = this.wonAt !== null && now > this.wonAt + 0.2 && drive < 2 ? Math.sin(now * 70 + j) * 0.8 : 0;

      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.translate(-drive, shake); // drive forward = local -x
      const mid = -TRUCK_LEN / 2;
      ctx.translate(mid, 0);
      ctx.scale(1 + sq, 1 - sq);
      ctx.translate(-mid, 0);

      drawTruck(ctx, b.closing !== null && lidU >= 1);

      for (let k = 0; k < cap; k++) {
        const c = compartmentLocal(k, cap);
        fillRound(ctx, c.x, c.y, c.w, c.h, 5, '#2e2775');
        const lo = k * CUBES;
        const hi = lo + CUBES;
        if (game.isHidden(j, lo)) {
          covered(ctx, c.x + 1, c.y + 1, c.w - 2, c.h - 2, s.angle);
          continue;
        }
        let settled = b.cubes.length >= hi;
        for (let i = lo; settled && i < hi; i++) if (b.cubes[i] !== b.cubes[lo] || walking.has(`${j}:${i}`)) settled = false;
        if (settled) {
          block(ctx, c.x + 1, c.y + 1, c.w - 2, c.h - 2, b.cubes[lo]);
          continue;
        }
        for (let i = lo; i < Math.min(hi, b.cubes.length); i++) {
          if (walking.has(`${j}:${i}`)) continue;
          const p = this.cellLocal(game, i);
          cube(ctx, p.x, p.y, cs, 0, b.cubes[i]);
        }
      }

      if (lidU > 0) {
        // back gate slides across the opening; the full cargo stays visible
        const e = 1 - Math.pow(1 - lidU, 3);
        const gh = (TRUCK_W - 8) * e;
        fillRound(ctx, -9, -TRUCK_W / 2 + 4, 12, gh, 3, '#a79cff');
        for (let y = -TRUCK_W / 2 + 9; y < -TRUCK_W / 2 + gh; y += 6) {
          ctx.fillStyle = 'rgba(60,50,140,0.35)';
          ctx.fillRect(-7, y, 8, 1.5);
        }
      }
      ctx.restore();

      if (b.cubes.length > 0 && b.closing === null && game.status === 'playing') {
        this.hits.push({ spot: s, x: -TRUCK_LEN - 6, y: -TRUCK_W / 2 - 6, w: TRUCK_LEN + 12, h: TRUCK_W + 12, action: { kind: 'tap', box: j } });
      }
    }
  }

  /** cubes walking inside a truck: along their row ↔ the open back ↔ the belt */
  private drawMovers(ctx: CanvasRenderingContext2D, game: Game): void {
    const cs = this.cubeSize(game);
    const path = this.path(game);
    for (const m of game.movers) {
      const s = this.spot(game, m.box);
      const cellL = this.cellLocal(game, m.index);
      const cell = toWorld(s, cellL);
      const back = toWorld(s, { x: 2, y: cellL.y });
      const belt = this.beltPos(path, game.backs[m.box], m.cube.lat);
      const pts = m.kind === 'out' ? [cell, back, belt] : [belt, back, cell];
      const u = Math.min(1, m.u);
      const l1 = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const l2 = Math.hypot(pts[2].x - pts[1].x, pts[2].y - pts[1].y);
      const d = u * (l1 + l2);
      let p: Pt;
      if (d <= l1) {
        const f = l1 ? d / l1 : 1;
        p = { x: pts[0].x + (pts[1].x - pts[0].x) * f, y: pts[0].y + (pts[1].y - pts[0].y) * f };
      } else {
        const f = l2 ? (d - l1) / l2 : 1;
        p = { x: pts[1].x + (pts[2].x - pts[1].x) * f, y: pts[1].y + (pts[2].y - pts[1].y) * f };
      }
      const onBelt = m.kind === 'out' ? u : 1 - u;
      cube(ctx, p.x, p.y, cs + (BELT_CUBE - cs) * onBelt, s.angle, m.cube.color);
    }
  }

  /** every visible cube on the belt, each on its own; neighbors nudge each other apart */
  private drawTrackCubes(ctx: CanvasRenderingContext2D, game: Game): void {
    const path = this.path(game);
    const items = game.track
      .map((c) => ({ c, t: game.cubeT(c), p: this.beltPos(path, game.cubeT(c), c.lat) }))
      .filter((it) => it.p.visible);
    const minD = BELT_CUBE * 2.1;
    for (let iter = 0; iter < 2; iter++) {
      for (let a = 0; a < items.length; a++) {
        for (let b = a + 1; b < items.length; b++) {
          const pa = items[a].p;
          const pb = items[b].p;
          const dx = pb.x - pa.x;
          const dy = pb.y - pa.y;
          const d2 = dx * dx + dy * dy;
          if (d2 >= minD * minD) continue;
          const d = Math.sqrt(d2) || 0.01;
          const push = (minD - d) / 2;
          const nx = d2 > 0 ? dx / d : 1;
          const ny = d2 > 0 ? dy / d : 0;
          pa.x -= nx * push;
          pa.y -= ny * push;
          pb.x += nx * push;
          pb.y += ny * push;
        }
      }
      for (const it of items) {
        const a = path.point(it.t);
        const n = path.normal(it.t);
        const lat = (it.p.x - a.x) * n.x + (it.p.y - a.y) * n.y;
        const max = BELT_HALF - BELT_CUBE;
        if (Math.abs(lat) > max) {
          const over = lat - Math.sign(lat) * max;
          it.p.x -= n.x * over;
          it.p.y -= n.y * over;
        }
      }
    }
    for (const it of items) {
      const tg = path.tangent(it.t);
      const tilt = Math.sin(it.c.id * 91.7) * 0.4;
      cube(ctx, it.p.x, it.p.y, BELT_CUBE, Math.atan2(tg.y, tg.x) + tilt, it.c.color);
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
    const s = this.cubeSize(game) * 1.3;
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
      cube(ctx, b.x, b.y, s, b.rot, b.color);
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
  ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
  ctx.fill();
}

function pill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  fillRound(ctx, x, y + 3, w, h, 14, 'rgba(0,0,0,0.3)');
  fillRound(ctx, x, y, w, h, 14, '#7a6ee0');
  fillRound(ctx, x + 3, y + 3, w - 6, h - 6, 11, PANEL);
}

/**
 * Top-down truck in its local frame: open back at x = 0 (facing the belt), cargo bed along -x,
 * cab at the front (x = -TRUCK_LEN), wheels poking out the sides.
 */
function drawTruck(ctx: CanvasRenderingContext2D, sorted: boolean): void {
  const W = TRUCK_W;
  const y0 = -W / 2;
  const cabX = -TRUCK_LEN;
  const wheel = (x: number) => {
    fillRound(ctx, x, y0 - 4, 16, 8, 3, '#15142b');
    fillRound(ctx, x, y0 + W - 4, 16, 8, 3, '#15142b');
  };
  fillRound(ctx, cabX, y0 + 6, TRUCK_LEN, W, 12, 'rgba(0,0,0,0.33)'); // shadow
  wheel(cabX + 9);
  wheel(-CARGO_LEN + 16);
  wheel(-36);

  // cab
  fillRound(ctx, cabX, y0 + 3, CAB_LEN + 10, W - 6, 11, '#9488f2');
  fillRound(ctx, cabX + 3, y0 + 6, CAB_LEN + 4, W - 12, 9, '#8073e6');
  fillRound(ctx, cabX + 5, y0 + 9, 10, W - 18, 5, '#9fd8ff'); // windshield
  fillRound(ctx, cabX + 7, y0 + 11, 3, (W - 18) * 0.45, 1.5, 'rgba(255,255,255,0.7)');
  fillRound(ctx, cabX + 18, y0 + 10, CAB_LEN - 18, W - 20, 5, '#9a8ff5'); // roof
  fillRound(ctx, cabX - 3, y0 + 7, 5, W - 14, 2, '#5a4fa8'); // bumper
  fillRound(ctx, cabX - 2, y0 + 8, 3, 6, 1.5, '#fff2b3'); // headlights
  fillRound(ctx, cabX - 2, y0 + W - 14, 3, 6, 1.5, '#fff2b3');
  fillRound(ctx, cabX + 13, y0 - 2, 5, 5, 2, '#6457c8'); // mirrors
  fillRound(ctx, cabX + 13, y0 + W - 3, 5, 5, 2, '#6457c8');
  if (sorted) {
    const bx = cabX + 18 + (CAB_LEN - 18) / 2;
    ctx.fillStyle = '#06d6a0';
    ctx.beginPath();
    ctx.arc(bx, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx - 3.5, 0);
    ctx.lineTo(bx - 1, 2.8);
    ctx.lineTo(bx + 3.5, -2.8);
    ctx.stroke();
    ctx.lineCap = 'butt';
  }

  // cargo bed
  fillRound(ctx, CARGO.x, CARGO.y, CARGO.w, CARGO.h, 9, '#7a6ee0');
  fillRound(ctx, CARGO.x + 3, CARGO.y + 3, CARGO.w - 6, CARGO.h - 6, 7, '#5d50c2');
  fillRound(ctx, CARGO.x + 5, CARGO.y + 5, CARGO.w - 10, CARGO.h - 10, 6, '#352d86');
  fillRound(ctx, CARGO.x + 7, CARGO.y + 1.2, CARGO.w - 20, 1.8, 1, 'rgba(255,255,255,0.25)');
  // open back: the only way in and out
  fillRound(ctx, -8, y0 + 5, 10, W - 10, 3, '#2a2370');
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

/** a block whose color is still a secret: a dark crate with a "?" that stays upright */
function covered(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, angle: number): void {
  fillRound(ctx, x, y + 2, w, h - 2, 5, '#1c1850');
  fillRound(ctx, x, y, w, h - 4, 5, '#4a4290');
  fillRound(ctx, x + 3, y + 3, w - 6, Math.min(8, h * 0.18), 3, 'rgba(255,255,255,0.12)');
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2 - 1);
  ctx.rotate(-angle);
  ctx.fillStyle = 'rgba(238,240,255,0.75)';
  ctx.font = `700 ${Math.round(Math.min(w, h) * 0.6)}px Fredoka, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 0);
  ctx.restore();
}

/** a full compartment: one solid glossy block */
function block(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: Color): void {
  const [base, light, dark] = PALETTE[c];
  fillRound(ctx, x, y + 2, w, h - 2, 5, dark);
  fillRound(ctx, x, y, w, h - 4, 5, base);
  fillRound(ctx, x + 3, y + 3, w - 6, Math.min(8, h * 0.18), 3, light);
}
