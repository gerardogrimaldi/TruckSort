import { boxRect, makeTrack, RING } from './layout.ts';
import type { Track } from './track.ts';
import type { BoxState, Color, GameEvent, LevelDef, Status, Unit } from './types.ts';

/** seconds a sorted box spends closing its lid before leaving */
export const CLOSE_TIME = 0.45;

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

/** Where each box touches the loop: [left side t, right side t]. */
export function buildIntakes(count: number): [number, number][] {
  const track = makeTrack();
  const left = RING.cx - RING.w / 2;
  const right = RING.cx + RING.w / 2;
  return Array.from({ length: count }, (_, j) => {
    const r = boxRect(j, count);
    const y = r.y + r.h / 2;
    return [nearestT(track, left, y), nearestT(track, right, y)];
  });
}

interface Pending {
  color: Color;
  origin: number;
}

export class Game {
  readonly level: LevelDef;
  /** [left, right] loop positions per box; dumped blocks enter at the right one */
  readonly intakes: [number, number][];
  boxes: BoxState[] = [];
  slots: (Unit | null)[] = [];
  pending: Pending[] = [];
  phase = 0;
  status: Status = 'playing';
  moves = 0;
  time = 0;
  stall = 0;
  events: GameEvent[] = [];

  constructor(level: LevelDef) {
    this.level = level;
    this.intakes = buildIntakes(level.boxes.length);
    this.reset();
  }

  reset(): void {
    const L = this.level;
    this.boxes = L.boxes.map((b) => ({ units: [...b], closing: null, done: false }));
    this.slots = new Array(L.slots).fill(null);
    this.pending = [];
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

  /** blocks on the loop + blocks waiting to get on */
  load(): number {
    return this.slots.filter((s) => s !== null).length + this.pending.length;
  }

  freeCapacity(): number {
    return this.slots.length - this.load();
  }

  /** contiguous same-color blocks on top of a box */
  topRun(j: number): number {
    const u = this.boxes[j].units;
    if (u.length === 0) return 0;
    const top = u[u.length - 1];
    let n = 0;
    for (let k = u.length - 1; k >= 0 && u[k] === top; k--) n++;
    return n;
  }

  isOpen(j: number): boolean {
    const b = this.boxes[j];
    return !b.done && b.closing === null;
  }

  canDump(j: number): boolean {
    return this.status === 'playing' && this.isOpen(j) && this.boxes[j].units.length > 0 && this.freeCapacity() > 0;
  }

  /** Dump the top color run of box j onto the loop (as much as fits). */
  dump(j: number): boolean {
    if (!this.canDump(j)) return false;
    const n = Math.min(this.topRun(j), this.freeCapacity());
    const units = this.boxes[j].units;
    const color = units[units.length - 1];
    for (let k = 0; k < n; k++) {
      units.pop();
      this.pending.push({ color, origin: j });
    }
    this.moves++;
    this.events.push({ type: 'dump', box: j, color, count: n });
    return true;
  }

  accepts(j: number, u: Unit): boolean {
    if (!this.isOpen(j)) return false;
    const units = this.boxes[j].units;
    if (units.length >= this.level.capacity) return false;
    if (u.origin === j && u.age < 1) return false; // don't fall straight back in
    return units.length === 0 || units[units.length - 1] === u.color;
  }

  private isSorted(j: number): boolean {
    const u = this.boxes[j].units;
    return u.length === this.level.capacity && u.every((c) => c === u[0]);
  }

  step(dt: number): void {
    if (this.status !== 'playing') return;
    this.time += dt;
    const n = this.slots.length;
    const d = this.level.speed * dt;
    const p0 = this.phase;
    const p1 = this.phase + d;
    let progressed = false;

    for (const b of this.boxes) {
      if (b.closing === null) continue;
      b.closing += dt;
      if (b.closing >= CLOSE_TIME) b.done = true;
    }

    for (let i = 0; i < n; i++) {
      const a = p0 + i / n;
      const b = p1 + i / n;
      const unit = this.slots[i];
      if (unit) {
        unit.age += d;
        for (let j = 0; j < this.boxes.length; j++) {
          const [tl, tr] = this.intakes[j];
          if (!crossed(a, b, tl) && !crossed(a, b, tr)) continue;
          if (!this.accepts(j, unit)) continue;
          this.boxes[j].units.push(unit.color);
          this.slots[i] = null;
          progressed = true;
          this.events.push({ type: 'intake', slot: i, box: j, color: unit.color });
          if (this.isSorted(j)) {
            this.boxes[j].closing = 0;
            this.events.push({ type: 'sorted', box: j, color: unit.color });
          }
          break;
        }
      } else if (this.pending.length > 0) {
        const k = this.pending.findIndex((p) => crossed(a, b, this.intakes[p.origin][1]));
        if (k >= 0) {
          const p = this.pending.splice(k, 1)[0];
          this.slots[i] = { color: p.color, origin: p.origin, age: 0 };
          this.events.push({ type: 'enter', slot: i, box: p.origin });
        }
      }
    }
    this.phase = p1 % 1;

    const allSorted = this.boxes.every((b) => b.done || b.units.length === 0);
    if (allSorted && this.load() === 0) {
      this.status = 'won';
      this.events.push({ type: 'won' });
      return;
    }

    const jammed = this.slots.every((s) => s !== null);
    this.stall = jammed && !progressed ? this.stall + dt : 0;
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
