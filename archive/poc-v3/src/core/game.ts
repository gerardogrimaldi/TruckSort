import { cellCenter, makeTrack, RING } from './layout.ts';
import type { Track } from './track.ts';
import type { Box, Color, GameEvent, LevelDef, Status } from './types.ts';

/** Ring position (0..1, clockwise from bottom center) where boxes enter. */
export const ENTRY_T = 0;
/** seconds a full box spends closing its lid before leaving the loop */
export const CLOSE_TIME = 0.35;

/**
 * A lane is a straight line of grid cells facing one side of the loop.
 * A box crossing the lane's point on the loop can grab the first piece in that line.
 */
export interface Lane {
  t: number;
  cells: number[]; // ordered from the loop inward
}

function crossed(a: number, b: number, p: number): boolean {
  return Math.floor(b - p) > Math.floor(a - p);
}

function nearestT(track: Track, x: number, y: number): number {
  let best = 0;
  let bestD = Infinity;
  const N = 4000;
  for (let i = 0; i < N; i++) {
    const p = track.point(i / N);
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i / N;
    }
  }
  return best;
}

export function buildLanes(size: number): Lane[] {
  const track = makeTrack();
  const top = RING.cy - RING.h / 2;
  const bottom = RING.cy + RING.h / 2;
  const left = RING.cx - RING.w / 2;
  const right = RING.cx + RING.w / 2;
  const lanes: Lane[] = [];
  const idx = (r: number, c: number) => r * size + c;
  for (let k = 0; k < size; k++) {
    const colX = cellCenter(size, idx(0, k)).x;
    const rowY = cellCenter(size, idx(k, 0)).y;
    lanes.push({ t: nearestT(track, colX, top), cells: Array.from({ length: size }, (_, r) => idx(r, k)) });
    lanes.push({ t: nearestT(track, colX, bottom), cells: Array.from({ length: size }, (_, r) => idx(size - 1 - r, k)) });
    lanes.push({ t: nearestT(track, left, rowY), cells: Array.from({ length: size }, (_, c) => idx(k, c)) });
    lanes.push({ t: nearestT(track, right, rowY), cells: Array.from({ length: size }, (_, c) => idx(k, size - 1 - c)) });
  }
  return lanes;
}

export class Game {
  readonly level: LevelDef;
  readonly lanes: Lane[];
  grid: (Color | null)[] = [];
  slots: (Box | null)[] = [];
  queues: Color[][] = [];
  /** box waiting to enter the loop */
  pending: Color | null = null;
  phase = 0;
  status: Status = 'playing';
  moves = 0;
  time = 0;
  stall = 0;
  events: GameEvent[] = [];

  constructor(level: LevelDef) {
    this.level = level;
    this.lanes = buildLanes(level.size);
    this.reset();
  }

  reset(): void {
    const L = this.level;
    this.grid = [...L.grid];
    this.slots = new Array(L.slots).fill(null);
    this.queues = L.queues.map((q) => [...q]);
    this.pending = null;
    this.phase = 0;
    this.status = 'playing';
    this.moves = 0;
    this.time = 0;
    this.stall = 0;
    this.events = [];
  }

  slotT(i: number): number {
    return (this.phase + i / this.slots.length) % 1;
  }

  usedSlots(): number {
    return this.slots.filter((s) => s !== null).length + (this.pending !== null ? 1 : 0);
  }

  /** first piece of each lane — the ones a passing box can grab */
  exposed(): Set<number> {
    const out = new Set<number>();
    for (const lane of this.lanes) {
      const cell = lane.cells.find((c) => this.grid[c] !== null);
      if (cell !== undefined) out.add(cell);
    }
    return out;
  }

  canSend(col: number): boolean {
    return (
      this.status === 'playing' &&
      this.pending === null &&
      (this.queues[col]?.length ?? 0) > 0 &&
      this.slots.some((s) => s === null)
    );
  }

  send(col: number): boolean {
    if (!this.canSend(col)) return false;
    this.pending = this.queues[col].shift()!;
    this.moves++;
    this.events.push({ type: 'send', col });
    return true;
  }

  step(dt: number): void {
    if (this.status !== 'playing') return;
    this.time += dt;
    const n = this.slots.length;
    const p0 = this.phase;
    const p1 = this.phase + this.level.speed * dt;
    let progressed = false;

    for (let i = 0; i < n; i++) {
      const box = this.slots[i];
      if (box && box.closing !== null) {
        box.closing += dt;
        if (box.closing >= CLOSE_TIME) {
          this.slots[i] = null;
          this.events.push({ type: 'leave', slot: i, color: box.color });
        }
        continue;
      }
      const a = p0 + i / n;
      const b = p1 + i / n;
      if (box) {
        for (const lane of this.lanes) {
          if (!crossed(a, b, lane.t)) continue;
          const cell = lane.cells.find((c) => this.grid[c] !== null);
          if (cell === undefined || this.grid[cell] !== box.color) continue;
          this.grid[cell] = null;
          box.filled++;
          progressed = true;
          this.events.push({ type: 'pickup', cell, slot: i, color: box.color });
          if (box.filled >= this.level.capacity) {
            box.closing = 0;
            this.events.push({ type: 'full', slot: i, color: box.color });
            break;
          }
        }
      } else if (this.pending !== null && crossed(a, b, ENTRY_T)) {
        this.slots[i] = { color: this.pending, filled: 0, closing: null };
        this.pending = null;
        this.events.push({ type: 'enter', slot: i });
      }
    }
    this.phase = p1 % 1;

    if (this.grid.every((c) => c === null) && this.slots.every((s) => s === null || s.closing !== null)) {
      if (this.slots.every((s) => s === null)) {
        this.status = 'won';
        this.events.push({ type: 'won' });
      }
      return;
    }

    const full = this.slots.every((s) => s !== null && s.closing === null);
    this.stall = full && !progressed ? this.stall + dt : 0;
    if (this.stall > 1 / this.level.speed + 0.1) {
      this.status = 'lost';
      this.events.push({ type: 'lost' });
    }
  }

  drainEvents(): GameEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }
}
