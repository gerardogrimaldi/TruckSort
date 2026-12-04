import type { Game } from '../core/game.ts';
import { CLOSE_TIME, ENTRY_T } from '../core/game.ts';
import { cellCenter, cellSize, GRID_PX, makeTrack, RING, VIEW_H, VIEW_W } from '../core/layout.ts';
import type { Pt } from '../core/track.ts';
import type { Box, Color } from '../core/types.ts';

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
const BG = '#1b1d2a';
const PANEL = '#262938';
const BELT = '#33374b';
const TEXT = '#e9ebf5';
const MUTED = '#8a8fa8';

export type Action = { kind: 'send'; col: number } | { kind: 'restart' } | { kind: 'next' };

interface Hit {
  x: number;
  y: number;
  w: number;
  h: number;
  action: Action;
}

interface Effect {
  kind: 'fly' | 'pop' | 'pulse';
  t0: number;
  dur: number;
  from: Pt;
  /** for flying pieces: follow the box in this slot */
  slot?: number;
  to: Pt;
  color: string;
}

const BOX = 40;
const QUEUE_Y = 590;
const QUEUE_STEP = 52;
const QUEUE_VISIBLE = 4;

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

  private queueLayout(game: Game) {
    const cols = game.queues.length;
    const colW = Math.min(90, (VIEW_W - 24) / cols);
    return { colW, x0: VIEW_W / 2 - (colW * cols) / 2 };
  }

  consume(game: Game, now: number): void {
    for (const e of game.drainEvents()) {
      if (e.type === 'pickup') {
        const from = cellCenter(game.level.size, e.cell);
        this.effects.push({
          kind: 'fly', t0: now, dur: 0.2, from, slot: e.slot,
          to: this.track.point(game.slotT(e.slot)), color: PALETTE[e.color],
        });
      } else if (e.type === 'leave') {
        const p = this.track.point(game.slotT(e.slot));
        this.effects.push({ kind: 'pop', t0: now, dur: 0.4, from: p, to: p, color: PALETTE[e.color] });
      } else if (e.type === 'send') {
        const { colW, x0 } = this.queueLayout(game);
        const p = { x: x0 + colW * (e.col + 0.5), y: QUEUE_Y + BOX / 2 };
        this.effects.push({ kind: 'pulse', t0: now, dur: 0.3, from: p, to: p, color: '#ffffff' });
      }
    }
  }

  render(ctx: CanvasRenderingContext2D, game: Game, levelIndex: number, now: number): void {
    this.hits = [];
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    this.drawHud(ctx, game, levelIndex);
    this.drawLoop(ctx, game);
    this.drawGrid(ctx, game);
    this.drawBoxes(ctx, game);
    this.drawQueues(ctx, game);
    this.drawEffects(ctx, game, now);
    if (game.status !== 'playing') this.drawOverlay(ctx, game);
  }

  private drawHud(ctx: CanvasRenderingContext2D, game: Game, levelIndex: number): void {
    ctx.fillStyle = TEXT;
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(game.level.name, 16, 26);
    ctx.fillStyle = MUTED;
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(`#${levelIndex + 1} · moves ${game.moves}`, 16, 48);

    // loop occupancy pips
    const n = game.slots.length;
    const used = game.usedSlots();
    const danger = used >= n ? '#ff5d73' : used === n - 1 ? '#ffd166' : '#6b7190';
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i < used ? danger : '#33374b';
      ctx.beginPath();
      ctx.roundRect(VIEW_W / 2 - (n * 18) / 2 + i * 18 + 20, 20, 14, 14, 3);
      ctx.fill();
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = MUTED;
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText('loop', VIEW_W / 2 + 20 - 2, 46);

    fillRound(ctx, VIEW_W - 88, 12, 74, 34, 10, PANEL);
    ctx.fillStyle = TEXT;
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillText('Restart', VIEW_W - 51, 29);
    this.hits.push({ x: VIEW_W - 92, y: 6, w: 84, h: 46, action: { kind: 'restart' } });
  }

  private drawLoop(ctx: CanvasRenderingContext2D, game: Game): void {
    const path = () => {
      ctx.beginPath();
      ctx.roundRect(RING.cx - RING.w / 2, RING.cy - RING.h / 2, RING.w, RING.h, RING.r);
    };
    ctx.lineWidth = 50;
    ctx.strokeStyle = BELT;
    path();
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#41465e';
    path();
    ctx.stroke();

    // belt chevrons drifting with the loop (motion cue)
    ctx.strokeStyle = '#3f4459';
    ctx.lineWidth = 2;
    const marks = 36;
    for (let i = 0; i < marks; i++) {
      const t = (game.phase * 1 + i / marks) % 1;
      const p = this.track.point(t);
      const q = this.track.point(t + 0.004);
      const ang = Math.atan2(q.y - p.y, q.x - p.x);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(-3, -6);
      ctx.lineTo(3, 0);
      ctx.lineTo(-3, 6);
      ctx.stroke();
      ctx.restore();
    }

    // entry marker
    const e = this.track.point(ENTRY_T);
    ctx.fillStyle = '#6b7190';
    ctx.beginPath();
    ctx.moveTo(e.x - 10, e.y + 40);
    ctx.lineTo(e.x + 10, e.y + 40);
    ctx.lineTo(e.x, e.y + 30);
    ctx.closePath();
    ctx.fill();
  }

  private drawGrid(ctx: CanvasRenderingContext2D, game: Game): void {
    const size = game.level.size;
    const s = cellSize(size);
    fillRound(ctx, RING.cx - GRID_PX / 2 - 8, RING.cy - GRID_PX / 2 - 8, GRID_PX + 16, GRID_PX + 16, 14, '#202331');
    const exposed = game.exposed();
    for (let i = 0; i < game.grid.length; i++) {
      const c = game.grid[i];
      const p = cellCenter(size, i);
      if (c === null) {
        ctx.fillStyle = '#25283a';
        ctx.beginPath();
        ctx.arc(p.x, p.y, s * 0.12, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      ctx.globalAlpha = exposed.has(i) ? 1 : 0.55;
      drawPiece(ctx, p.x, p.y, s * 0.36, c);
      ctx.globalAlpha = 1;
    }
  }

  private drawBoxes(ctx: CanvasRenderingContext2D, game: Game): void {
    for (let i = 0; i < game.slots.length; i++) {
      const box = game.slots[i];
      if (!box) continue;
      const p = this.track.point(game.slotT(i));
      drawBox(ctx, p.x, p.y, BOX, box, game.level.capacity);
    }
  }

  private drawQueues(ctx: CanvasRenderingContext2D, game: Game): void {
    const { colW, x0 } = this.queueLayout(game);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let c = 0; c < game.queues.length; c++) {
      const q = game.queues[c];
      const cx = x0 + colW * (c + 0.5);
      const ready = game.canSend(c);
      const visible = Math.min(q.length, QUEUE_VISIBLE);
      for (let k = visible - 1; k >= 0; k--) {
        const size = k === 0 ? 52 : 40;
        const y = QUEUE_Y + (k === 0 ? 0 : 8 + k * QUEUE_STEP);
        ctx.globalAlpha = k === 0 ? (ready ? 1 : 0.5) : 0.55;
        drawBox(ctx, cx, y + size / 2, size, { color: q[k], filled: 0, closing: null }, game.level.capacity);
        if (k === 0 && ready) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(cx - size / 2 - 5, y - 5, size + 10, size + 10, 12);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      if (q.length > visible) {
        ctx.fillStyle = MUTED;
        ctx.font = '12px system-ui, sans-serif';
        ctx.fillText(`+${q.length - visible}`, cx, QUEUE_Y + 8 + visible * QUEUE_STEP + 10);
      }
      if (q.length > 0) {
        this.hits.push({ x: cx - colW / 2, y: QUEUE_Y - 14, w: colW, h: 240, action: { kind: 'send', col: c } });
      }
    }
  }

  private drawEffects(ctx: CanvasRenderingContext2D, game: Game, now: number): void {
    this.effects = this.effects.filter((f) => now < f.t0 + f.dur);
    for (const f of this.effects) {
      const u = (now - f.t0) / f.dur;
      if (u < 0) continue;
      if (f.kind === 'fly') {
        const to = f.slot !== undefined ? this.track.point(game.slotT(f.slot)) : f.to;
        const e = u * u;
        const x = f.from.x + (to.x - f.from.x) * e;
        const y = f.from.y + (to.y - f.from.y) * e;
        drawPiece(ctx, x, y, 11 - u * 5, 0, f.color);
      } else if (f.kind === 'pop') {
        ctx.globalAlpha = 1 - u;
        ctx.strokeStyle = f.color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(f.from.x, f.from.y, 18 + u * 36, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else {
        ctx.globalAlpha = 0.5 * (1 - u);
        ctx.strokeStyle = f.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(f.from.x, f.from.y, 24 + u * 30, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  }

  private drawOverlay(ctx: CanvasRenderingContext2D, game: Game): void {
    ctx.fillStyle = 'rgba(15, 16, 24, 0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const won = game.status === 'won';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = won ? '#06d6a0' : '#ff5d73';
    ctx.font = '700 34px system-ui, sans-serif';
    ctx.fillText(won ? 'Sorted!' : 'Loop jammed', VIEW_W / 2, 340);
    ctx.fillStyle = MUTED;
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(`${game.moves} boxes · ${game.time.toFixed(1)}s`, VIEW_W / 2, 380);
    const bw = 180;
    const bh = 52;
    const bx = VIEW_W / 2 - bw / 2;
    const by = 420;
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

function drawPiece(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: Color, color?: string): void {
  ctx.fillStyle = color ?? PALETTE[c];
  ctx.beginPath();
  ctx.roundRect(x - r, y - r, r * 2, r * 2, r * 0.35);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath();
  ctx.roundRect(x - r * 0.7, y - r * 0.7, r * 0.8, r * 0.45, r * 0.2);
  ctx.fill();
}

/** Open box with a 2x2 compartment grid; when full, the lid slides shut. */
function drawBox(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, box: Box, capacity: number): void {
  const color = PALETTE[box.color];
  const h = size / 2;
  fillRound(ctx, x - h, y - h, size, size, size * 0.18, '#1e2130');
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(x - h, y - h, size, size, size * 0.18);
  ctx.stroke();

  const cols = 2;
  const cell = (size - 10) / cols;
  for (let k = 0; k < capacity; k++) {
    const cx = x - h + 5 + (k % cols + 0.5) * cell;
    const cy = y - h + 5 + (Math.floor(k / cols) + 0.5) * cell;
    if (k < box.filled) {
      drawPiece(ctx, cx, cy, cell * 0.36, box.color);
    } else {
      ctx.strokeStyle = color;
      ctx.globalAlpha *= 0.45;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(cx - cell * 0.3, cy - cell * 0.3, cell * 0.6, cell * 0.6, 3);
      ctx.stroke();
      ctx.globalAlpha /= 0.45;
    }
  }

  if (box.closing !== null) {
    const u = Math.min(1, box.closing / (CLOSE_TIME * 0.7));
    const lid = size * u;
    fillRound(ctx, x - h, y - h, size, lid, size * 0.18, color);
    if (u >= 1) {
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - h + 6, y);
      ctx.lineTo(x + h - 6, y);
      ctx.stroke();
    }
  }
}
