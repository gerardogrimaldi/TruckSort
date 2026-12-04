import type { Game } from '../core/game.ts';
import { CLOSE_TIME } from '../core/game.ts';
import { boxRect, makeTrack, RING, VIEW_H, VIEW_W } from '../core/layout.ts';
import type { Pt } from '../core/track.ts';
import type { Color } from '../core/types.ts';

export { VIEW_H, VIEW_W };

export const PALETTE = [
  '#e63946', // red
  '#ffd166', // yellow
  '#06d6a0', // teal
  '#4cc9f0', // sky
  '#9b5de5', // purple
  '#ff8c42', // orange
  '#f15bb5', // pink
  '#8ac926', // lime
  '#f1f1f1', // white
];
const BG = '#171a2b';
const PANEL = '#262a40';
const BELT = '#2e3350';
const TEXT = '#e9ebf5';
const MUTED = '#8a8fa8';

export type Action = { kind: 'tap'; box: number } | { kind: 'restart' } | { kind: 'next' };

interface Hit {
  x: number;
  y: number;
  w: number;
  h: number;
  action: Action;
}

interface Effect {
  kind: 'fly' | 'pop';
  t0: number;
  dur: number;
  from: Pt;
  to: Pt;
  color: string;
}

/** fixed little-cube scatter that makes one block look like a pile */
const CLUSTER: [number, number, number][] = [
  [0, 0, 0.3], [-9, -5, 1.1], [9, -4, 0.7], [-7, 7, 2.0], [7, 8, 1.6], [0, -11, 0.2], [0, 11, 2.5], [-13, 2, 0.9], [13, 2, 1.3],
];

export class Renderer {
  readonly track = makeTrack();
  private hits: Hit[] = [];
  private effects: Effect[] = [];

  hitTest(x: number, y: number): Action | null {
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const h = this.hits[i];
      if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h.action;
    }
    return null;
  }

  reset(): void {
    this.effects = [];
  }

  private compartment(game: Game, j: number, k: number): { x: number; y: number; w: number; h: number } {
    const r = boxRect(j, game.boxes.length);
    const pad = 8;
    const cap = game.level.capacity;
    const w = (r.w - pad * 2 - (cap - 1) * 4) / cap;
    return { x: r.x + pad + k * (w + 4), y: r.y + pad, w, h: r.h - pad * 2 };
  }

  consume(game: Game, now: number): void {
    for (const e of game.drainEvents()) {
      if (e.type === 'dump') {
        const units = game.boxes[e.box].units;
        const to = this.track.point(game.intakes[e.box][1]);
        for (let k = 0; k < e.count; k++) {
          const c = this.compartment(game, e.box, units.length + k);
          this.effects.push({
            kind: 'fly', t0: now + k * 0.05, dur: 0.25,
            from: { x: c.x + c.w / 2, y: c.y + c.h / 2 }, to, color: PALETTE[e.color],
          });
        }
      } else if (e.type === 'intake') {
        const units = game.boxes[e.box].units;
        const c = this.compartment(game, e.box, units.length - 1);
        const from = this.track.point(game.slotT(e.slot));
        this.effects.push({ kind: 'fly', t0: now, dur: 0.22, from, to: { x: c.x + c.w / 2, y: c.y + c.h / 2 }, color: PALETTE[e.color] });
      } else if (e.type === 'sorted') {
        const r = boxRect(e.box, game.boxes.length);
        const p = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
        this.effects.push({ kind: 'pop', t0: now + CLOSE_TIME, dur: 0.5, from: p, to: p, color: PALETTE[e.color] });
      }
    }
  }

  render(ctx: CanvasRenderingContext2D, game: Game, levelIndex: number, now: number): void {
    this.hits = [];
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    this.drawHud(ctx, game, levelIndex);
    this.drawLoop(ctx, game);
    this.drawBoxes(ctx, game);
    this.drawUnits(ctx, game);
    this.drawEffects(ctx, now);
    if (game.status !== 'playing') this.drawOverlay(ctx, game);
  }

  private drawHud(ctx: CanvasRenderingContext2D, game: Game, levelIndex: number): void {
    ctx.textBaseline = 'middle';
    fillRound(ctx, 12, 14, 112, 36, 12, PANEL);
    ctx.fillStyle = TEXT;
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Level ${levelIndex + 1}`, 68, 32);

    // loop load
    const n = game.slots.length;
    const used = game.load();
    const color = used >= n ? '#ff5d73' : used >= n - 1 ? '#ffd166' : TEXT;
    fillRound(ctx, VIEW_W / 2 - 56, 14, 112, 36, 12, PANEL);
    ctx.fillStyle = color;
    ctx.fillText(`loop ${used}/${n}`, VIEW_W / 2, 32);

    fillRound(ctx, VIEW_W - 100, 14, 88, 36, 12, PANEL);
    ctx.fillStyle = TEXT;
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillText('Restart', VIEW_W - 56, 32);
    this.hits.push({ x: VIEW_W - 104, y: 6, w: 96, h: 52, action: { kind: 'restart' } });
  }

  private drawLoop(ctx: CanvasRenderingContext2D, game: Game): void {
    const path = () => {
      ctx.beginPath();
      ctx.roundRect(RING.cx - RING.w / 2, RING.cy - RING.h / 2, RING.w, RING.h, RING.r);
    };
    ctx.lineWidth = 58;
    ctx.strokeStyle = BELT;
    path();
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#3c4266';
    ctx.beginPath();
    ctx.roundRect(RING.cx - RING.w / 2 - 29, RING.cy - RING.h / 2 - 29, RING.w + 58, RING.h + 58, RING.r + 29);
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(RING.cx - RING.w / 2 + 29, RING.cy - RING.h / 2 + 29, RING.w - 58, RING.h - 58, Math.max(4, RING.r - 29));
    ctx.stroke();

    // belt chevrons drifting with the loop (motion cue)
    ctx.strokeStyle = '#363c5c';
    ctx.lineWidth = 2;
    const marks = 48;
    for (let i = 0; i < marks; i++) {
      const t = (game.phase + i / marks) % 1;
      const p = this.track.point(t);
      const q = this.track.point(t + 0.003);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(q.y - p.y, q.x - p.x));
      ctx.beginPath();
      ctx.moveTo(-4, -8);
      ctx.lineTo(4, 0);
      ctx.lineTo(-4, 8);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawBoxes(ctx: CanvasRenderingContext2D, game: Game): void {
    const cap = game.level.capacity;
    for (let j = 0; j < game.boxes.length; j++) {
      const b = game.boxes[j];
      const r = boxRect(j, game.boxes.length);
      if (b.done) {
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = '#33395a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(r.x, r.y, r.w, r.h, 14);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#3e9d7f';
        ctx.font = '700 22px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('✓', r.x + r.w / 2, r.y + r.h / 2);
        continue;
      }
      const tappable = game.canDump(j);
      fillRound(ctx, r.x, r.y + 5, r.w, r.h, 14, '#1f2238'); // shadow
      fillRound(ctx, r.x, r.y, r.w, r.h, 14, '#5a4fa8');
      fillRound(ctx, r.x + 4, r.y + 4, r.w - 8, r.h - 8, 11, '#463d8a');

      const run = game.topRun(j);
      for (let k = 0; k < cap; k++) {
        const c = this.compartment(game, j, k);
        const color = b.units[k];
        if (color === undefined) {
          fillRound(ctx, c.x, c.y, c.w, c.h, 7, '#3a3275');
          continue;
        }
        fillRound(ctx, c.x, c.y, c.w, c.h, 7, PALETTE[color]);
        fillRound(ctx, c.x + 4, c.y + 4, c.w - 8, Math.min(10, c.h * 0.2), 4, 'rgba(255,255,255,0.28)');
        // mark the run that a tap would dump
        if (tappable && k >= b.units.length - run) {
          ctx.strokeStyle = 'rgba(255,255,255,0.85)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(c.x + 1, c.y + 1, c.w - 2, c.h - 2, 7);
          ctx.stroke();
        }
      }

      if (b.closing !== null) {
        const u = Math.min(1, b.closing / (CLOSE_TIME * 0.6));
        const fade = Math.max(0, (b.closing - CLOSE_TIME * 0.6) / (CLOSE_TIME * 0.4));
        ctx.globalAlpha = 1 - fade * 0.6;
        fillRound(ctx, r.x, r.y, r.w * u, r.h, 14, '#7b6fd6');
        if (u >= 1) {
          ctx.fillStyle = '#ffffff';
          ctx.font = '700 20px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('✓', r.x + r.w / 2, r.y + r.h / 2);
        }
        ctx.globalAlpha = 1;
      }

      if (b.units.length > 0) {
        this.hits.push({ x: r.x - 10, y: r.y - 6, w: r.w + 20, h: r.h + 12, action: { kind: 'tap', box: j } });
      }
    }

    // blocks waiting to get onto the loop, shown at the box's right edge
    const waiting = new Map<number, Color[]>();
    for (const p of game.pending) waiting.set(p.origin, [...(waiting.get(p.origin) ?? []), p.color]);
    for (const [j, colors] of waiting) {
      const r = boxRect(j, game.boxes.length);
      colors.forEach((c, k) => drawCluster(ctx, r.x + r.w + 18, r.y + 14 + k * 10, 0.55, c, k));
    }
  }

  private drawUnits(ctx: CanvasRenderingContext2D, game: Game): void {
    for (let i = 0; i < game.slots.length; i++) {
      const u = game.slots[i];
      if (!u) continue;
      const p = this.track.point(game.slotT(i));
      drawCluster(ctx, p.x, p.y, 1, u.color, i);
    }
  }

  private drawEffects(ctx: CanvasRenderingContext2D, now: number): void {
    this.effects = this.effects.filter((f) => now < f.t0 + f.dur);
    for (const f of this.effects) {
      const u = (now - f.t0) / f.dur;
      if (u < 0) continue;
      if (f.kind === 'fly') {
        const e = 1 - (1 - u) * (1 - u);
        const x = f.from.x + (f.to.x - f.from.x) * e;
        const y = f.from.y + (f.to.y - f.from.y) * e - Math.sin(u * Math.PI) * 24;
        for (let k = 0; k < 5; k++) {
          const [dx, dy] = CLUSTER[k];
          cube(ctx, x + dx * 0.7, y + dy * 0.7, 6, f.color, u * 3 + k);
        }
      } else {
        ctx.globalAlpha = 1 - u;
        ctx.strokeStyle = f.color;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.roundRect(f.from.x - 125 - u * 20, f.from.y - 35 - u * 20, 250 + u * 40, 70 + u * 40, 16);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  }

  private drawOverlay(ctx: CanvasRenderingContext2D, game: Game): void {
    ctx.fillStyle = 'rgba(12, 13, 22, 0.75)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const won = game.status === 'won';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = won ? '#06d6a0' : '#ff5d73';
    ctx.font = '700 34px system-ui, sans-serif';
    ctx.fillText(won ? 'Sorted!' : 'Loop jammed', VIEW_W / 2, 360);
    ctx.fillStyle = MUTED;
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(`${game.moves} taps · ${game.time.toFixed(1)}s`, VIEW_W / 2, 400);
    const bw = 180;
    const bh = 52;
    const bx = VIEW_W / 2 - bw / 2;
    const by = 440;
    fillRound(ctx, bx, by, bw, bh, 14, won ? '#06d6a0' : '#ef476f');
    ctx.fillStyle = BG;
    ctx.font = '700 18px system-ui, sans-serif';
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

function cube(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string, rot: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(-s, -s, s * 2, s * 2, s * 0.35);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.fillRect(-s * 0.6, -s * 0.6, s * 0.7, s * 0.4);
  ctx.restore();
}

/** one block on the loop drawn as a pile of little cubes */
function drawCluster(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, c: Color, seed: number): void {
  for (const [dx, dy, rot] of CLUSTER) {
    cube(ctx, x + dx * scale, y + dy * scale, 6 * scale, PALETTE[c], rot + seed);
  }
}
