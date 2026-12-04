import type { Game } from '../core/game.ts';
import { ENTRY_T } from '../core/game.ts';
import type { Color } from '../core/types.ts';
import { Track } from './track.ts';
import type { Pt } from './track.ts';

export const VIEW_W = 420;
export const VIEW_H = 840;

export const PALETTE = ['#ef476f', '#ffd166', '#06d6a0', '#4cc9f0', '#9b5de5', '#f78c6b'];
const BG = '#1b1d2a';
const PANEL = '#262938';
const BELT = '#33374b';
const TEXT = '#e9ebf5';
const MUTED = '#8a8fa8';

export type Action = { kind: 'tap'; col: number } | { kind: 'restart' } | { kind: 'next' };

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
  to: Pt;
  color: string;
}

const CUP_W = 62;
const CUP_H = 44;
const CRATE_Y = 626;

export class Renderer {
  readonly track = new Track(VIEW_W / 2, 440, 340, 300, 50);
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

  private cupPos(game: Game, j: number): Pt {
    const p = this.track.point(game.goalT(j));
    return { x: p.x, y: this.track.top - 22 - CUP_H / 2 };
  }

  private crateLayout(game: Game) {
    const cols = game.sources.length;
    const colW = Math.min(92, (VIEW_W - 24) / cols);
    const x0 = VIEW_W / 2 - (colW * cols) / 2;
    return { colW, x0 };
  }

  consume(game: Game, now: number): void {
    for (const e of game.drainEvents()) {
      if (e.type === 'drop') {
        this.effects.push({
          kind: 'fly', t0: now, dur: 0.22,
          from: this.track.point(e.t), to: this.cupPos(game, e.goal), color: PALETTE[e.color],
        });
      } else if (e.type === 'clear') {
        const p = this.cupPos(game, e.goal);
        this.effects.push({ kind: 'pop', t0: now + 0.2, dur: 0.45, from: p, to: p, color: PALETTE[e.color] });
      } else if (e.type === 'release') {
        const { colW, x0 } = this.crateLayout(game);
        const p = { x: x0 + colW * (e.col + 0.5), y: CRATE_Y + 23 };
        this.effects.push({ kind: 'pulse', t0: now, dur: 0.3, from: p, to: p, color: '#ffffff' });
      }
    }
  }

  render(ctx: CanvasRenderingContext2D, game: Game, levelIndex: number, now: number): void {
    this.hits = [];
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    this.drawHud(ctx, game, levelIndex);
    this.drawRing(ctx, game);
    this.drawCups(ctx, game);
    this.drawCrates(ctx, game);
    this.drawEffects(ctx, now);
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

    const free = game.freeSlots();
    const ratio = free / game.slots.length;
    ctx.textAlign = 'center';
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillStyle = ratio < 0.15 ? '#ff5d73' : ratio < 0.35 ? '#ffd166' : MUTED;
    ctx.fillText(`ring ${game.slots.length - free}/${game.slots.length}`, VIEW_W / 2 + 30, 26);

    roundRect(ctx, VIEW_W - 88, 12, 74, 34, 10, PANEL);
    ctx.fillStyle = TEXT;
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillText('Restart', VIEW_W - 51, 29);
    this.hits.push({ x: VIEW_W - 92, y: 6, w: 84, h: 46, action: { kind: 'restart' } });
  }

  private drawRing(ctx: CanvasRenderingContext2D, game: Game): void {
    const tr = this.track;
    const path = () => {
      ctx.beginPath();
      ctx.roundRect(tr.cx - tr.w / 2, tr.cy - tr.h / 2, tr.w, tr.h, tr.r);
    };
    ctx.lineWidth = 34;
    ctx.strokeStyle = BELT;
    path();
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#41465e';
    path();
    ctx.stroke();

    // slot markers (show belt motion)
    ctx.fillStyle = '#4a4f68';
    for (let i = 0; i < game.slots.length; i++) {
      const p = tr.point(game.slotT(i));
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // drop points
    for (let j = 0; j < game.goals.length; j++) {
      const p = tr.point(game.goalT(j));
      const cup = game.goals[j][0];
      ctx.strokeStyle = cup ? PALETTE[cup.color] : '#41465e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x - 14, p.y - 19);
      ctx.lineTo(p.x + 14, p.y - 19);
      ctx.stroke();
    }

    // entry marker
    const e = tr.point(ENTRY_T);
    ctx.fillStyle = '#5b6180';
    ctx.beginPath();
    ctx.moveTo(e.x - 9, e.y + 26);
    ctx.lineTo(e.x + 9, e.y + 26);
    ctx.lineTo(e.x, e.y + 18);
    ctx.closePath();
    ctx.fill();

    // marbles
    for (let i = 0; i < game.slots.length; i++) {
      const c = game.slots[i];
      if (c === null) continue;
      const p = tr.point(game.slotT(i));
      drawMarble(ctx, p.x, p.y, 11, c);
    }

    // waiting marbles (pouring buffer) inside the ring above the entry
    const n = game.buffer.length;
    for (let k = 0; k < n; k++) {
      drawMarble(ctx, e.x + (k - (n - 1) / 2) * 20, e.y - 34, 8, game.buffer[k]);
    }
  }

  private drawCups(ctx: CanvasRenderingContext2D, game: Game): void {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let j = 0; j < game.goals.length; j++) {
      const col = game.goals[j];
      const p = this.cupPos(game, j);
      const visible = Math.min(col.length, 5);
      for (let k = visible - 1; k >= 0; k--) {
        const cup = col[k];
        const front = k === 0;
        const w = front ? CUP_W : CUP_W - 14;
        const h = front ? CUP_H : 26;
        const y = front ? p.y - h / 2 : p.y - CUP_H / 2 - 8 - k * 30;
        roundRect(ctx, p.x - w / 2, y, w, h, 9, front ? PANEL : '#22253300');
        ctx.lineWidth = front ? 3 : 2;
        ctx.strokeStyle = PALETTE[cup.color];
        ctx.globalAlpha = front ? 1 : 0.55;
        ctx.beginPath();
        ctx.roundRect(p.x - w / 2, y, w, h, 9);
        ctx.stroke();
        const dotR = front ? 6 : 4;
        for (let d = 0; d < cup.capacity; d++) {
          const dx = p.x + (d - (cup.capacity - 1) / 2) * (dotR * 2.6);
          const dy = y + h / 2;
          ctx.beginPath();
          ctx.arc(dx, dy, dotR, 0, Math.PI * 2);
          if (d < cup.filled) {
            ctx.fillStyle = PALETTE[cup.color];
            ctx.fill();
          } else {
            ctx.strokeStyle = PALETTE[cup.color];
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;
      }
      if (col.length > visible) {
        ctx.fillStyle = MUTED;
        ctx.font = '12px system-ui, sans-serif';
        ctx.fillText(`+${col.length - visible}`, p.x, p.y - CUP_H / 2 - 8 - visible * 30 + 8);
      }
      if (col.length === 0) {
        ctx.fillStyle = '#06d6a0';
        ctx.font = '600 20px system-ui, sans-serif';
        ctx.fillText('✓', p.x, p.y);
      }
    }
  }

  private drawCrates(ctx: CanvasRenderingContext2D, game: Game): void {
    const { colW, x0 } = this.crateLayout(game);
    const cw = colW - 12;
    const ch = 46;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let c = 0; c < game.sources.length; c++) {
      const col = game.sources[c];
      const cx = x0 + colW * (c + 0.5);
      const visible = Math.min(col.length, 3);
      for (let k = visible - 1; k >= 0; k--) {
        const crate = col[k];
        const y = CRATE_Y + k * 54;
        const front = k === 0;
        const active = front && game.canTap(c);
        ctx.globalAlpha = front ? (active ? 1 : 0.6) : 0.45;
        roundRect(ctx, cx - cw / 2, y, cw, ch, 10, front ? '#3a3f58' : PANEL);
        if (active) {
          ctx.strokeStyle = '#c9cde0';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(cx - cw / 2, y, cw, ch, 10);
          ctx.stroke();
        }
        const r = Math.min(9, (cw - 10) / (crate.length * 2.4));
        for (let d = 0; d < crate.length; d++) {
          drawMarble(ctx, cx + (d - (crate.length - 1) / 2) * r * 2.4, y + ch / 2, r, crate[d]);
        }
        ctx.globalAlpha = 1;
      }
      if (col.length > visible) {
        ctx.fillStyle = MUTED;
        ctx.font = '12px system-ui, sans-serif';
        ctx.fillText(`+${col.length - visible}`, cx, CRATE_Y + visible * 54 + 8);
      }
      if (col.length > 0) {
        this.hits.push({ x: cx - colW / 2, y: CRATE_Y - 10, w: colW, h: ch + 20, action: { kind: 'tap', col: c } });
      }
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
        const y = f.from.y + (f.to.y - f.from.y) * e - Math.sin(u * Math.PI) * 18;
        ctx.fillStyle = f.color;
        ctx.beginPath();
        ctx.arc(x, y, 10 - u * 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (f.kind === 'pop') {
        ctx.globalAlpha = 1 - u;
        ctx.strokeStyle = f.color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(f.from.x, f.from.y, 20 + u * 40, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else {
        ctx.globalAlpha = 0.5 * (1 - u);
        ctx.strokeStyle = f.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(f.from.x, f.from.y, 18 + u * 30, 0, Math.PI * 2);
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
    ctx.fillText(won ? 'Cleared!' : 'Ring jammed', VIEW_W / 2, 360);
    ctx.fillStyle = MUTED;
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(`${game.moves} moves · ${game.time.toFixed(1)}s`, VIEW_W / 2, 400);
    const bw = 180;
    const bh = 52;
    const bx = VIEW_W / 2 - bw / 2;
    const by = 440;
    roundRect(ctx, bx, by, bw, bh, 14, won ? '#06d6a0' : '#ef476f');
    ctx.fillStyle = BG;
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillText(won ? 'Next level' : 'Try again', VIEW_W / 2, by + bh / 2);
    // overlay swallows all other input
    this.hits = [{ x: bx, y: by, w: bw, h: bh, action: won ? { kind: 'next' } : { kind: 'restart' } }];
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function drawMarble(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: Color): void {
  ctx.fillStyle = PALETTE[c];
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.35, 0, Math.PI * 2);
  ctx.fill();
}
