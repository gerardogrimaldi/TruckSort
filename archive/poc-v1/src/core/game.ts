import type { Bucket, Color, GameEvent, LevelDef, Status } from './types.ts';

/** Ring position (0..1, clockwise from bottom center) where marbles enter. */
export const ENTRY_T = 0;
/** Spacing between cup drop points along the ring, centered on the top (t = 0.5). */
export const GOAL_SPACING = 0.065;

export function goalT(index: number, count: number): number {
  return 0.5 + (index - (count - 1) / 2) * GOAL_SPACING;
}

/** True if moving from a to b (unwrapped, a <= b) passes ring position p. */
function crossed(a: number, b: number, p: number): boolean {
  return Math.floor(b - p) > Math.floor(a - p);
}

export class Game {
  readonly level: LevelDef;
  slots: (Color | null)[] = [];
  phase = 0;
  buffer: Color[] = [];
  sources: Color[][][] = [];
  goals: Bucket[][] = [];
  status: Status = 'playing';
  moves = 0;
  time = 0;
  /** seconds the ring has been full without any drop */
  stall = 0;
  /** events since the last drain, consumed by the renderer */
  events: GameEvent[] = [];

  constructor(level: LevelDef) {
    this.level = level;
    this.reset();
  }

  reset(): void {
    const L = this.level;
    this.slots = new Array(L.slots).fill(null);
    this.phase = 0;
    this.buffer = [];
    this.sources = L.sources.map((col) => col.map((crate) => [...crate]));
    this.goals = L.goals.map((col) => col.map((color) => ({ color, capacity: L.capacity, filled: 0 })));
    this.status = 'playing';
    this.moves = 0;
    this.time = 0;
    this.stall = 0;
    this.events = [];
  }

  slotT(i: number): number {
    return (this.phase + i / this.slots.length) % 1;
  }

  goalT(j: number): number {
    return goalT(j, this.goals.length);
  }

  freeSlots(): number {
    let n = 0;
    for (const s of this.slots) if (s === null) n++;
    return n;
  }

  canTap(col: number): boolean {
    return this.status === 'playing' && this.buffer.length === 0 && (this.sources[col]?.length ?? 0) > 0;
  }

  tap(col: number): boolean {
    if (!this.canTap(col)) return false;
    const crate = this.sources[col].shift()!;
    this.buffer.push(...crate);
    this.moves++;
    this.events.push({ type: 'release', col });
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
      const a = p0 + i / n;
      const b = p1 + i / n;
      const piece = this.slots[i];
      if (piece !== null) {
        for (let j = 0; j < this.goals.length; j++) {
          const gt = this.goalT(j);
          if (!crossed(a, b, gt)) continue;
          const cup = this.goals[j][0];
          if (cup && cup.color === piece && cup.filled < cup.capacity) {
            cup.filled++;
            this.slots[i] = null;
            progressed = true;
            this.events.push({ type: 'drop', goal: j, color: piece, t: gt });
            if (cup.filled >= cup.capacity) {
              this.goals[j].shift();
              this.events.push({ type: 'clear', goal: j, color: piece });
            }
            break;
          }
        }
      }
      if (this.slots[i] === null && this.buffer.length > 0 && crossed(a, b, ENTRY_T)) {
        const color = this.buffer.shift()!;
        this.slots[i] = color;
        this.events.push({ type: 'enter', slot: i, color });
      }
    }
    this.phase = p1 % 1;

    if (this.goals.every((col) => col.length === 0)) {
      this.status = 'won';
      this.events.push({ type: 'won' });
      return;
    }

    const full = this.slots.every((s) => s !== null);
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
