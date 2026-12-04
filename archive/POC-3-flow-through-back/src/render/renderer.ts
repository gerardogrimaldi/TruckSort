import type { Game } from '../core/game.ts';
import { CLOSE_TIME } from '../core/game.ts';
import { boxRect, compartmentRect, makeTrack, RING, VIEW_H, VIEW_W } from '../core/layout.ts';
import type { Color } from '../core/types.ts';
import { CUBES, Flow } from './flow.ts';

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

export type Action = { kind: 'tap'; box: number } | { kind: 'restart' } | { kind: 'next' };

interface Hit {
  x: number;
  y: number;
  w: number;
  h: number;
  action: Action;
}

const LID_START = 0.42; // seconds into closing when the lid starts sliding (cubes have landed)
const LID_END = 0.72;

export class Renderer {
  readonly track = makeTrack();
  readonly flow = new Flow(this.track);
  private hits: Hit[] = [];
  private last = 0;
  private burstDone = new Set<number>();
  private game: Game | null = null;

  hitTest(x: number, y: number): Action | null {
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const h = this.hits[i];
      if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h.action;
    }
    return null;
  }

  reset(): void {
    this.flow.reset();
  }

  consume(game: Game, now: number): void {
    if (this.game !== game) {
      this.game = game;
      this.burstDone.clear();
    }
    this.flow.sync(game);
    this.flow.handle(game, game.drainEvents(), now);
  }

  render(ctx: CanvasRenderingContext2D, game: Game, levelIndex: number, now: number): void {
    const dt = Math.min(0.05, Math.max(0, now - this.last));
    this.last = now;
    this.flow.update(game, dt, now);
    this.hits = [];

    const bg = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    bg.addColorStop(0, BG_TOP);
    bg.addColorStop(1, BG_BOTTOM);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    this.drawHud(ctx, game, levelIndex);
    this.drawLoop(ctx, game);
    this.drawBoxes(ctx, game, now);
    const s = this.flow.cubeSize(game);
    this.flow.forEachParticle((x, y, rot, c) => cube(ctx, x, y, s, rot, c));
    for (const b of this.flow.bursts) {
      ctx.globalAlpha = Math.min(1, b.life * 2);
      cube(ctx, b.x, b.y, s * 0.9, b.rot, b.color);
      ctx.globalAlpha = 1;
    }
    if (game.status !== 'playing') this.drawOverlay(ctx, game);
  }

  private drawHud(ctx: CanvasRenderingContext2D, game: Game, levelIndex: number): void {
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    pill(ctx, 12, 14, 112, 38);
    ctx.fillStyle = TEXT;
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.fillText(`Level ${levelIndex + 1}`, 68, 33);

    const n = game.level.slots;
    const used = game.load();
    pill(ctx, VIEW_W / 2 - 60, 14, 120, 38);
    // capacity bar inside the pill
    const frac = used / n;
    ctx.fillStyle = frac >= 1 ? '#ff4d6d' : frac >= (n - 1) / n ? '#ffb703' : '#4d5299';
    ctx.beginPath();
    ctx.roundRect(VIEW_W / 2 - 54, 44, 108 * frac, 4, 2);
    ctx.fill();
    ctx.fillStyle = frac >= 1 ? '#ff8fa3' : TEXT;
    ctx.fillText(`loop ${used}/${n}`, VIEW_W / 2, 31);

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
    // outer rail + shadow
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    rr(40);
    ctx.fill();
    ctx.fillStyle = '#5b51b8';
    rr(36);
    ctx.fill();
    ctx.fillStyle = '#3b347f';
    rr(31);
    ctx.fill();
    // inner island
    ctx.fillStyle = '#5b51b8';
    rr(-27);
    ctx.fill();
    ctx.fillStyle = '#232650';
    rr(-33);
    ctx.fill();

    // belt chevrons drifting with the loop (motion cue)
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
      ctx.moveTo(-5, -10);
      ctx.lineTo(4, 0);
      ctx.lineTo(-5, 10);
      ctx.stroke();
      ctx.restore();
    }
    ctx.lineCap = 'butt';
  }

  private drawBoxes(ctx: CanvasRenderingContext2D, game: Game, now: number): void {
    const cap = game.level.capacity;
    const n = game.boxes.length;
    const cs = this.flow.cubeSize(game);
    for (let j = 0; j < n; j++) {
      const b = game.boxes[j];
      const r = boxRect(j, n);
      const cx = r.x + r.w / 2;
      const cy = r.y + r.h / 2;

      if (b.closing !== null && b.closing >= LID_END && !this.burstDone.has(j)) {
        this.burstDone.add(j);
        const top = b.units[0];
        if (top !== undefined) this.flow.burst(cx, cy, top);
      }

      if (b.done) {
        const fade = Math.min(1, (b.closing! - CLOSE_TIME) * 4 + 1);
        ctx.globalAlpha = 0.5 * fade;
        ctx.setLineDash([7, 7]);
        ctx.strokeStyle = '#4b4f8f';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(r.x, r.y, r.w, r.h, 16);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
        continue;
      }

      // squash & stretch bounce
      const bt = now - this.flow.bounce[j];
      const sq = bt >= 0 && bt < 0.45 ? Math.sin(bt * 22) * Math.exp(-bt * 9) * 0.07 : 0;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1 + sq, 1 - sq);
      ctx.translate(-cx, -cy);

      fillRound(ctx, r.x, r.y + 7, r.w, r.h, 16, 'rgba(0,0,0,0.35)');
      fillRound(ctx, r.x, r.y, r.w, r.h, 16, '#7a6ee0');
      fillRound(ctx, r.x + 3, r.y + 3, r.w - 6, r.h - 8, 13, '#6457c8');
      fillRound(ctx, r.x + 6, r.y + 6, r.w - 12, r.h - 14, 11, '#3b3290');
      // closed front (left): thick nose with headlights
      fillRound(ctx, r.x - 8, r.y + 6, 14, r.h - 12, 6, '#8d82ee');
      fillRound(ctx, r.x - 6, r.y + 10, 5, 8, 2, '#ffe9a8');
      fillRound(ctx, r.x - 6, r.y + r.h - 18, 5, 8, 2, '#ffe9a8');
      // open back (right): the only way in and out
      fillRound(ctx, r.x + r.w - 9, r.y + 6, 12, r.h - 12, 3, '#3b3290');
      for (let k = 0; k < cap; k++) {
        const c = compartmentRect(j, n, k, cap);
        fillRound(ctx, c.x, c.y, c.w, c.h, 7, '#2e2775');
        const comp = this.flow.comps[j]?.[k];
        if (comp && comp.color !== null && comp.count > 0) {
          if (comp.count === CUBES) {
            // a full compartment reads as one solid block
            block(ctx, c.x + 1, c.y + 1, c.w - 2, c.h - 2, comp.color);
          } else {
            for (let q = 0; q < comp.count; q++) {
              const p = this.flow.cubePos(game, j, k, q);
              cube(ctx, p.x, p.y, cs, 0, comp.color);
            }
          }
        }
        const out = this.flow.leaving[j]?.[k];
        if (out && out.count > 0) {
          for (let q = 0; q < out.count; q++) {
            const p = this.flow.cubePos(game, j, k, q);
            cube(ctx, p.x, p.y, cs, 0, out.color);
          }
        }
      }

      if (b.closing !== null && b.closing > LID_START) {
        const u = Math.min(1, (b.closing - LID_START) / (LID_END - LID_START));
        const e = 1 - Math.pow(1 - u, 3);
        const fade = Math.max(0, (b.closing - LID_END - 0.1) / (CLOSE_TIME - LID_END - 0.1));
        ctx.globalAlpha = 1 - fade;
        // the back door slides shut from the open end (right) toward the front
        const lx = r.x + r.w * (1 - e);
        fillRound(ctx, lx, r.y, r.w * e, r.h, 16, '#9a8ff5');
        fillRound(ctx, lx + 4, r.y + 4, Math.max(0, r.w * e - 8), r.h * 0.35, 12, 'rgba(255,255,255,0.18)');
        if (u >= 1) {
          ctx.fillStyle = '#ffffff';
          ctx.font = '900 26px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('✓', cx, cy + 1);
        }
        ctx.globalAlpha = 1;
      }
      ctx.restore();

      if (b.units.length > 0 && b.closing === null) {
        this.hits.push({ x: r.x - 10, y: r.y - 6, w: r.w + 20, h: r.h + 12, action: { kind: 'tap', box: j } });
      }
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
