import type { BoxState, Color, Cube, GameEvent, LevelDef, Mover, Status } from './types.ts';

/** mini cubes per block */
export const CUBES = 12;
/** seconds between cubes leaving a box's back */
export const EXIT_GAP = 0.045;
/** seconds for a cube to walk between its compartment and the box's open back */
export const WALK_TIME = 0.3;
/** seconds a sorted box spends closing before it is done */
export const CLOSE_TIME = 1.2;

function crossed(a: number, b: number, p: number): boolean {
  return Math.floor(b - p) > Math.floor(a - p);
}

export class Game {
  readonly level: LevelDef;
  /** track t of each box's open back — the only way in or out */
  readonly backs: number[];
  boxes: BoxState[] = [];
  /** cubes riding the track, each on its own */
  track: Cube[] = [];
  /** cubes walking inside boxes (to or from the back) */
  movers: Mover[] = [];
  phase = 0;
  status: Status = 'playing';
  moves = 0;
  time = 0;
  stall = 0;
  events: GameEvent[] = [];
  private nextId = 1;

  constructor(level: LevelDef) {
    this.level = level;
    this.backs = level.layout.trucks.map((t) => t.t);
    this.reset();
  }

  reset(): void {
    const L = this.level;
    this.boxes = L.boxes.map((blocks) => ({
      cubes: blocks.flatMap((c) => new Array<Color>(CUBES).fill(c)),
      out: 0,
      nextExit: 0,
      closing: null,
      done: false,
      hidden: 0,
    }));
    if (L.hiddenBlocks) {
      for (let j = 0; j < this.boxes.length; j++) {
        // cover the back blocks, but the front color run is always visible
        const b = this.boxes[j];
        b.hidden = Math.min((L.hiddenBlocks[j] ?? 0) * CUBES, b.cubes.length - this.topRun(j));
      }
    }
    this.track = [];
    this.movers = [];
    this.phase = 0;
    this.status = 'playing';
    this.moves = 0;
    this.time = 0;
    this.stall = 0;
    this.events = [];
  }

  get boxCapacity(): number {
    return this.level.capacity * CUBES;
  }

  /** max cubes on the track */
  get trackCapacity(): number {
    return this.level.slots * CUBES;
  }

  cubeT(c: Cube): number {
    return (((this.phase + c.off) % 1) + 1) % 1;
  }

  /** cubes physically on the belt or stepping out onto it */
  load(): number {
    let n = this.track.length;
    for (const m of this.movers) if (m.kind === 'out') n++;
    return n;
  }

  /** room left on the belt right now */
  freeCapacity(): number {
    return this.trackCapacity - this.load();
  }

  /** cubes tapped out but still waiting in their boxes for room on the belt */
  queued(): number {
    let n = 0;
    for (const b of this.boxes) n += b.out;
    return n;
  }

  /** contiguous same-color cubes on top of a box */
  topRun(j: number): number {
    const u = this.boxes[j].cubes;
    if (u.length === 0) return 0;
    const top = u[u.length - 1];
    let n = 0;
    for (let k = u.length - 1; k >= 0 && u[k] === top; k--) n++;
    return n;
  }

  /**
   * Show the front color of box j and cover everything behind it. Same-color blocks right behind
   * the front one show together, since they leave together.
   */
  private reveal(j: number): void {
    const b = this.boxes[j];
    b.hidden = Math.max(0, Math.min(b.hidden, b.cubes.length - this.topRun(j)));
  }

  /** is cube i of box j still covered? */
  isHidden(j: number, i: number): boolean {
    return i < this.boxes[j].hidden;
  }

  isOpen(j: number): boolean {
    const b = this.boxes[j];
    return !b.done && b.closing === null;
  }

  canDump(j: number): boolean {
    return (
      this.status === 'playing' &&
      this.isOpen(j) &&
      this.boxes[j].out === 0 &&
      this.boxes[j].cubes.length > 0 &&
      this.freeCapacity() > 0
    );
  }

  /**
   * Send the whole top color of box j out of its back, one cube at a time. Cubes that don't fit
   * wait at the back and go out by themselves as soon as the belt has room.
   */
  dump(j: number): boolean {
    if (!this.canDump(j)) return false;
    const box = this.boxes[j];
    const n = this.topRun(j);
    box.out = n;
    box.nextExit = Math.max(this.time, box.nextExit);
    this.moves++;
    this.events.push({ type: 'dump', box: j, color: box.cubes[box.cubes.length - 1], count: n });
    return true;
  }

  /** Would box j take this cube right now? */
  accepts(j: number, c: Cube): boolean {
    if (!this.isOpen(j)) return false;
    // cubes actively walking out block the back
    if (this.movers.some((m) => m.box === j && m.kind === 'out')) return false;
    // tapped cubes waiting to leave: only blocked ones (belt full) let matching cubes merge back in
    if (this.boxes[j].out > 0 && this.freeCapacity() > 0) return false;
    const cubes = this.boxes[j].cubes;
    if (cubes.length >= this.boxCapacity) return false;
    if (c.origin === j && c.age < 1) return false; // must ride a full lap before coming back home
    return cubes.length === 0 || cubes[cubes.length - 1] === c.color;
  }

  private isSorted(j: number): boolean {
    const u = this.boxes[j].cubes;
    return u.length === this.boxCapacity && u.every((c) => c === u[0]);
  }

  step(dt: number): void {
    if (this.status !== 'playing') return;
    this.time += dt;
    const d = (this.level.speed / this.level.layout.path.length) * dt;
    let progressed = false;

    for (const b of this.boxes) {
      if (b.closing === null) continue;
      b.closing += dt;
      if (b.closing >= CLOSE_TIME) b.done = true;
    }

    // cubes leave the top of their box one by one and start walking to the back
    for (let j = 0; j < this.boxes.length; j++) {
      const box = this.boxes[j];
      // cubes still walking in finish first, then the tapped ones start leaving
      if (box.out > 0 && this.movers.some((m) => m.box === j && m.kind === 'in')) {
        box.nextExit = Math.max(box.nextExit, this.time);
        continue;
      }
      if (box.out > 0 && this.freeCapacity() <= 0) {
        // belt is full: wait at the back, keep the rhythm once room opens up
        box.nextExit = Math.max(box.nextExit, this.time);
        continue;
      }
      while (box.out > 0 && this.time >= box.nextExit && this.freeCapacity() > 0) {
        const color = box.cubes.pop()!;
        box.out--;
        // the last cube of the front color left: the block behind it is uncovered
        if (box.hidden > 0 && box.cubes.length <= box.hidden) this.reveal(j);
        box.nextExit += EXIT_GAP;
        const cube: Cube = { id: this.nextId++, color, origin: j, age: 0, off: 0, lat: Math.random() * 1.6 - 0.8 };
        this.movers.push({ cube, box: j, index: box.cubes.length, kind: 'out', u: 0 });
      }
    }

    // walks inside boxes
    for (let i = this.movers.length - 1; i >= 0; i--) {
      const m = this.movers[i];
      m.u += dt / WALK_TIME;
      if (m.u < 1) continue;
      this.movers.splice(i, 1);
      if (m.kind === 'out') {
        // steps out of the back onto the belt right there
        m.cube.off = this.backs[m.box] - this.phase;
        this.track.push(m.cube);
      } else {
        this.events.push({ type: 'landed', box: m.box, index: m.index });
      }
    }

    // every cube rides on its own; it drops into a box when it passes that box's open back
    for (let i = this.track.length - 1; i >= 0; i--) {
      const cube = this.track[i];
      const a = this.phase + cube.off;
      const b = a + d;
      cube.age += d;
      for (let j = 0; j < this.boxes.length; j++) {
        if (!crossed(a, b, this.backs[j]) || !this.accepts(j, cube)) continue;
        const box = this.boxes[j];
        // a matching cube merging in means this color has a home here: cancel the blocked send
        box.out = 0;
        box.cubes.push(cube.color);
        this.track.splice(i, 1);
        this.movers.push({ cube, box: j, index: box.cubes.length - 1, kind: 'in', u: 0 });
        progressed = true;
        if (this.isSorted(j)) {
          box.closing = 0;
          this.events.push({ type: 'sorted', box: j, color: cube.color });
        }
        break;
      }
    }
    this.phase = (this.phase + d) % 1;

    if (
      this.track.length === 0 &&
      this.movers.length === 0 &&
      this.boxes.every((b) => b.done || (b.cubes.length === 0 && b.out === 0))
    ) {
      this.status = 'won';
      this.events.push({ type: 'won' });
      return;
    }

    const jammed = this.freeCapacity() <= 0;
    this.stall = jammed && !progressed ? this.stall + dt : 0;
    if (this.stall > this.level.layout.path.length / this.level.speed + WALK_TIME + 0.2) {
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
