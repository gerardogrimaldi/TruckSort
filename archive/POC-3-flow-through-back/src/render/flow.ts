import type { Game } from '../core/game.ts';
import { boxRect, compartmentRect } from '../core/layout.ts';
import type { Pt, Track } from '../core/track.ts';
import type { Color, GameEvent, Unit } from '../core/types.ts';

/**
 * Purely visual "mini cube" layer. Every block in the rules is drawn as CUBES little cubes that
 * move individually with spring lag, so piles stretch and stream along the belt and pour into
 * compartments one cube at a time. The rules never wait for this layer.
 */
export const CUBES = 12;
const COLS = 3;
const ROWS = CUBES / COLS;

interface Group {
  ps: P[];
  mode: 'wait' | 'ride';
  box: number;
  unit: Unit | null;
  /** set once the block was taken by a box: late-spawned cubes go straight there */
  intake: { box: number; comp: number } | null;
}

interface P {
  x: number;
  y: number;
  color: Color;
  rot: number;
  spin: number;
  /** spring stiffness — the spread is what makes piles stretch and trail */
  k: number;
  /** offset within a pile: along the belt / across the belt */
  along: number;
  across: number;
  seed: number;
  group: Group;
  next: { box: number; comp: number; cell: number } | null;
  delay: number;
  /** waypoints walked at constant speed: along the row inside the box and through the open back */
  via: { x: number; y: number; box: number }[];
  speed: number;
}

interface Spawn {
  at: number;
  box: number;
  comp: number;
  cell: number;
  color: Color;
  group: Group;
}

interface Comp {
  color: Color | null;
  count: number; // cubes visibly inside
  reserved: number; // cubes assigned to land here (cell index allocator)
}

export interface Burst {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  spin: number;
  color: Color;
  life: number;
}

export class Flow {
  comps: Comp[][] = [];
  /** cubes still pouring out of a compartment after a dump (drawn until they leave) */
  leaving: { color: Color; count: number }[][] = [];
  /** per-box squash/bounce start time */
  bounce: number[] = [];
  bursts: Burst[] = [];

  private particles: P[] = [];
  private spawns: Spawn[] = [];
  private riding = new Map<Unit, Group>();
  private game: Game | null = null;
  private track: Track;

  constructor(track: Track) {
    this.track = track;
  }

  /** (Re)build visual state for a new or restarted game. */
  sync(game: Game): void {
    if (this.game === game) return;
    this.game = game;
    const cap = game.level.capacity;
    this.comps = game.boxes.map((b) =>
      Array.from({ length: cap }, (_, k) => {
        const c = b.units[k];
        return c === undefined ? { color: null, count: 0, reserved: 0 } : { color: c, count: CUBES, reserved: CUBES };
      }),
    );
    this.leaving = game.boxes.map(() => Array.from({ length: cap }, () => ({ color: 0, count: 0 })));
    this.bounce = game.boxes.map(() => -10);

    this.bursts = [];
    this.particles = [];
    this.spawns = [];
    this.riding = new Map();
  }

  reset(): void {
    this.game = null;
  }

  cubePos(game: Game, box: number, comp: number, cell: number): Pt {
    const r = compartmentRect(box, game.boxes.length, comp, game.level.capacity);
    const cw = r.w / COLS;
    const ch = r.h / ROWS;
    const col = cell % COLS;
    const row = Math.floor(cell / COLS);
    // tiny fixed jitter so stacks look poured, not printed
    const jx = Math.sin(cell * 12.9 + comp * 3.1) * 1.2;
    const jy = Math.cos(cell * 7.3 + box) * 0.8;
    return { x: r.x + (col + 0.5) * cw + jx, y: r.y + r.h - (row + 0.5) * ch + jy };
  }

  cubeSize(game: Game): number {
    const r = compartmentRect(0, game.boxes.length, 0, game.level.capacity);
    return Math.min(r.w / COLS, r.h / ROWS) * 0.42;
  }

  private newParticle(x: number, y: number, color: Color, group: Group): P {
    const seed = Math.random() * 1000;
    return {
      x, y, color, group, seed,
      rot: Math.random() * 6,
      spin: (Math.random() - 0.5) * 6,
      k: 7 + Math.random() * 9,
      along: (Math.random() - 0.5) * 30,
      across: (Math.random() - 0.5) * 30,
      next: null,
      delay: 0,
      via: [],
      speed: 520 + Math.random() * 220,
    };
  }

  /** the open back of a box at a given row height — every cube in or out passes here */
  backPoint(game: Game, box: number, y: number): { x: number; y: number; box: number } {
    const r = boxRect(box, game.boxes.length);
    return { x: r.x + r.w + 4, y, box };
  }

  private sendToBox(p: P, box: number, comp: number, delay: number): void {
    const c = this.comps[box][comp];
    p.next = { box, comp, cell: c.reserved++ };
    p.delay = delay;
    // in through the open back at the cell's row, then straight along the row inside the box
    const cell = this.cubePos(this.game!, box, comp, p.next.cell);
    p.via = [this.backPoint(this.game!, box, cell.y), { x: cell.x, y: cell.y, box }];
  }

  handle(game: Game, events: GameEvent[], now: number): void {
    for (const e of events) {
      if (e.type === 'dump') {
        // blocks wait inside the box until the loop has room at the back opening
        this.bounce[e.box] = now;
      } else if (e.type === 'enter') {
        // the block goes out through the back straight onto the belt
        const group: Group = { ps: [], mode: 'ride', box: e.box, unit: e.unit, intake: null };
        this.riding.set(e.unit, group);
        const vis = this.comps[e.box][e.comp];
        const inside = vis.count;
        this.leaving[e.box][e.comp] = { color: vis.color ?? e.unit.color, count: inside };
        this.comps[e.box][e.comp] = { color: null, count: 0, reserved: 0 };
        // cubes still on their way into this compartment turn around and leave with the block
        for (const p of this.particles) {
          if (!p.next || p.next.box !== e.box || p.next.comp !== e.comp) continue;
          p.next = null;
          p.delay = 0;
          p.group = group;
          p.via = p.x <= this.backPoint(game, e.box, p.y).x ? [this.backPoint(game, e.box, p.y)] : [];
          group.ps.push(p);
        }
        for (let q = 0; q < inside; q++) {
          this.spawns.push({ at: now + q * 0.012, box: e.box, comp: e.comp, cell: inside - 1 - q, color: e.unit.color, group });
        }
      } else if (e.type === 'intake') {
        const comp = e.comp;
        this.comps[e.box][comp] = { color: e.color, count: 0, reserved: 0 };
        let group = this.riding.get(e.unit);
        this.riding.delete(e.unit);
        if (!group) {
          group = { ps: [], mode: 'ride', box: e.box, unit: e.unit, intake: null };
          const p = this.track.point(game.unitT(e.unit));
          for (let q = 0; q < CUBES; q++) group.ps.push(this.addParticle(p.x, p.y, e.color, group));
        }
        group.intake = { box: e.box, comp };
        // the pile stops at this box's back door and pours in from there
        group.mode = 'wait';
        group.box = e.box;
        // nearest cubes go first so the pile pours in as a stream
        const target = this.cubePos(game, e.box, comp, 0);
        const sorted = [...group.ps].sort(
          (a, b) => (a.x - target.x) ** 2 + (a.y - target.y) ** 2 - ((b.x - target.x) ** 2 + (b.y - target.y) ** 2),
        );
        sorted.forEach((p, q) => this.sendToBox(p, e.box, comp, q * 0.014));
      } else if (e.type === 'sorted') {
        this.bounce[e.box] = now + 0.35;
      }
    }
  }

  private addParticle(x: number, y: number, color: Color, group: Group): P {
    const p = this.newParticle(x, y, color, group);
    this.particles.push(p);
    return p;
  }

  private targetOf(game: Game, p: P, time: number): Pt {
    if (p.next && p.delay <= 0) return this.cubePos(game, p.next.box, p.next.comp, p.next.cell);
    const g = p.group;
    const wob = Math.sin(time * 4 + p.seed) * 1.6;
    if (g.mode === 'ride' && g.unit) {
      const t = game.unitT(g.unit);
      const a = this.track.point(t);
      const b = this.track.point(t + 0.002);
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const tx = (b.x - a.x) / len;
      const ty = (b.y - a.y) / len;
      const along = p.along * 1.3;
      const across = p.across * 0.8 + wob;
      return { x: a.x + tx * along - ty * across, y: a.y + ty * along + tx * across };
    }
    // waiting on the belt beside its box
    const w = this.track.point(game.backs[g.box]);
    return { x: w.x - 4 + p.across * 0.6, y: w.y + p.along * 0.7 + wob };
  }

  update(game: Game, dt: number, time: number): void {
    // release queued dump cubes
    for (let i = this.spawns.length - 1; i >= 0; i--) {
      const s = this.spawns[i];
      if (s.at > time) continue;
      this.spawns.splice(i, 1);
      const l = this.leaving[s.box][s.comp];
      l.count = Math.min(l.count, s.cell);
      const pos = this.cubePos(game, s.box, s.comp, s.cell);
      const p = this.addParticle(pos.x, pos.y, s.color, s.group);
      p.k = 10 + Math.random() * 8;
      s.group.ps.push(p);
      if (s.group.intake) this.sendToBox(p, s.group.intake.box, s.group.intake.comp, 0);
      // out along its row inside the box, through the open back, then onto the track
      p.via.unshift(this.backPoint(game, s.box, pos.y));
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      if (p.next) p.delay -= dt;
      const flying = p.next !== null && p.delay <= 0;

      // walk through the doorway at constant speed (exiting, or entering once released)
      if (p.via.length > 0 && (!p.next || flying)) {
        const w = p.via[0];
        const dx = w.x - p.x;
        const dy = w.y - p.y;
        const d = Math.hypot(dx, dy);
        const step = p.speed * dt;
        if (d <= step) {
          p.x = w.x;
          p.y = w.y;
          p.via.shift();
          if (p.via.length === 0 && flying) {
            const c = this.comps[p.next!.box][p.next!.comp];
            c.color = p.color;
            c.count = Math.min(CUBES, c.count + 1);
            if (c.count === CUBES) this.bounce[p.next!.box] = Math.max(this.bounce[p.next!.box], time - 0.05);
            this.particles.splice(i, 1);
            continue;
          }
        } else {
          p.x += (dx / d) * step;
          p.y += (dy / d) * step;
        }
        p.rot += p.spin * dt;
        continue;
      }

      const tgt = this.targetOf(game, p, time);
      const k = flying ? 18 : p.k;
      const f = 1 - Math.exp(-k * dt);
      const dx = (tgt.x - p.x) * f;
      const dy = (tgt.y - p.y) * f;
      p.x += dx;
      p.y += dy;
      p.rot += p.spin * dt + (dx - dy) * 0.02;
      if (flying) {
        p.rot *= 1 - Math.min(1, dt * 12); // settle square when landing
        if (Math.hypot(tgt.x - p.x, tgt.y - p.y) < 2.5) {
          const c = this.comps[p.next!.box][p.next!.comp];
          c.color = p.color;
          c.count = Math.min(CUBES, c.count + 1);
          if (c.count === CUBES) this.bounce[p.next!.box] = Math.max(this.bounce[p.next!.box], time - 0.05);
          this.particles.splice(i, 1);
        }
      }
    }

    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.life -= dt;
      b.vy += 900 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rot += b.spin * dt;
      if (b.life <= 0) this.bursts.splice(i, 1);
    }
  }

  burst(x: number, y: number, color: Color): void {
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 160 + Math.random() * 260;
      this.bursts.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 220,
        rot: Math.random() * 6, spin: (Math.random() - 0.5) * 14, color, life: 0.7 + Math.random() * 0.4,
      });
    }
  }

  /** draw order: pass a callback that draws one cube */
  forEachParticle(fn: (x: number, y: number, rot: number, color: Color) => void): void {
    for (const p of this.particles) fn(p.x, p.y, p.rot, p.color);
  }
}
