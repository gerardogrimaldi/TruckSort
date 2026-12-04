import { boxRect, makeTrack, RING } from './layout.ts';
import type { Track } from './track.ts';
import type { BoxState, GameEvent, LevelDef, Status, Unit } from './types.ts';

/** seconds a sorted box spends closing before it is done */
export const CLOSE_TIME = 1.0;
/** spacing (in track t) between blocks dumped together, so they line up on the belt */
const DUMP_SPACING = 0.028;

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

/** Track position of each box's open back (boxes sit against the right side of the loop). */
export function buildBacks(count: number): number[] {
  const track = makeTrack();
  const right = RING.cx + RING.w / 2;
  return Array.from({ length: count }, (_, j) => {
    const r = boxRect(j, count);
    return nearestT(track, right, r.y + r.h / 2);
  });
}

export class Game {
  readonly level: LevelDef;
  /** track t of each box's open back — the only way in or out */
  readonly backs: number[];
  boxes: BoxState[] = [];
  /** blocks riding the track */
  track: Unit[] = [];
  phase = 0;
  status: Status = 'playing';
  moves = 0;
  time = 0;
  stall = 0;
  events: GameEvent[] = [];

  constructor(level: LevelDef) {
    this.level = level;
    this.backs = buildBacks(level.boxes.length);
    this.reset();
  }

  reset(): void {
    const L = this.level;
    this.boxes = L.boxes.map((b) => ({ units: [...b], closing: null, done: false }));
    this.track = [];
    this.phase = 0;
    this.status = 'playing';
    this.moves = 0;
    this.time = 0;
    this.stall = 0;
    this.events = [];
  }

  unitT(u: Unit): number {
    return (((this.phase + u.off) % 1) + 1) % 1;
  }

  /** blocks on the track */
  load(): number {
    return this.track.length;
  }

  freeCapacity(): number {
    return this.level.slots - this.track.length;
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

  /**
   * Dump the top color run of box j (as much as the track can take). The blocks go out through
   * the box's back straight onto the belt at that spot, lined up one behind the other.
   */
  dump(j: number): boolean {
    if (!this.canDump(j)) return false;
    const n = Math.min(this.topRun(j), this.freeCapacity());
    const box = this.boxes[j];
    const color = box.units[box.units.length - 1];
    this.moves++;
    this.events.push({ type: 'dump', box: j, color, count: n, top: box.units.length - 1 });
    for (let k = 0; k < n; k++) {
      box.units.pop();
      // first block out sits at the back; later ones line up just upstream of it
      const unit: Unit = { color, origin: j, age: 0, off: this.backs[j] - this.phase - k * DUMP_SPACING };
      this.track.push(unit);
      this.events.push({ type: 'enter', unit, box: j, comp: box.units.length });
    }
    return true;
  }

  accepts(j: number, u: Unit): boolean {
    if (!this.isOpen(j)) return false;
    const units = this.boxes[j].units;
    if (units.length >= this.level.capacity) return false;
    if (u.origin === j && u.age < 1) return false; // must ride a full lap before coming back home
    return units.length === 0 || units[units.length - 1] === u.color;
  }

  private isSorted(j: number): boolean {
    const u = this.boxes[j].units;
    return u.length === this.level.capacity && u.every((c) => c === u[0]);
  }

  step(dt: number): void {
    if (this.status !== 'playing') return;
    this.time += dt;
    const d = this.level.speed * dt;
    let progressed = false;

    for (const b of this.boxes) {
      if (b.closing === null) continue;
      b.closing += dt;
      if (b.closing >= CLOSE_TIME) b.done = true;
    }

    for (let i = this.track.length - 1; i >= 0; i--) {
      const unit = this.track[i];
      const a = this.phase + unit.off;
      const b = a + d;
      unit.age += d;
      for (let j = 0; j < this.boxes.length; j++) {
        // a block only gets into a box through its open back
        if (!crossed(a, b, this.backs[j]) || !this.accepts(j, unit)) continue;
        this.boxes[j].units.push(unit.color);
        this.track.splice(i, 1);
        progressed = true;
        this.events.push({ type: 'intake', unit, box: j, color: unit.color, comp: this.boxes[j].units.length - 1 });
        if (this.isSorted(j)) {
          this.boxes[j].closing = 0;
          this.events.push({ type: 'sorted', box: j, color: unit.color });
        }
        break;
      }
    }
    this.phase = (this.phase + d) % 1;

    if (this.boxes.every((b) => b.done || b.units.length === 0) && this.track.length === 0) {
      this.status = 'won';
      this.events.push({ type: 'won' });
      return;
    }

    const jammed = this.freeCapacity() <= 0;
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
