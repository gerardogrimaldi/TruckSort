/**
 * A closed belt path made of straight lines, rounded bends and hidden tunnels
 * (where the belt leaves one screen edge and comes back at another).
 * t in [0,1) runs along the whole path, tunnels included.
 */
export interface Pt {
  x: number;
  y: number;
}

export type Piece =
  | { kind: 'line'; a: Pt; b: Pt; len: number }
  | { kind: 'arc'; c: Pt; r: number; a0: number; sweep: number; len: number }
  | { kind: 'tunnel'; a: Pt; b: Pt; len: number };

export interface PathPoint extends Pt {
  visible: boolean;
}

export class Path {
  readonly pieces: Piece[];
  readonly length: number;
  private starts: number[];

  constructor(pieces: Piece[]) {
    this.pieces = pieces;
    this.starts = [];
    let s = 0;
    for (const p of pieces) {
      this.starts.push(s);
      s += p.len;
    }
    this.length = s;
  }

  /** length of the visible (non-tunnel) part */
  get visibleLength(): number {
    return this.pieces.reduce((s, p) => s + (p.kind === 'tunnel' ? 0 : p.len), 0);
  }

  point(t: number): PathPoint {
    let d = (((t % 1) + 1) % 1) * this.length;
    let lo = 0;
    let hi = this.pieces.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.starts[mid] <= d) lo = mid;
      else hi = mid - 1;
    }
    const p = this.pieces[lo];
    const u = p.len > 0 ? Math.min(1, (d - this.starts[lo]) / p.len) : 0;
    if (p.kind === 'arc') {
      const a = p.a0 + p.sweep * u;
      return { x: p.c.x + p.r * Math.cos(a), y: p.c.y + p.r * Math.sin(a), visible: true };
    }
    return { x: p.a.x + (p.b.x - p.a.x) * u, y: p.a.y + (p.b.y - p.a.y) * u, visible: p.kind === 'line' };
  }

  /** unit direction of travel at t */
  tangent(t: number): Pt {
    const e = 0.5 / this.length;
    const a = this.point(t - e);
    const b = this.point(t + e);
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
  }

  /** unit normal at t (direction of travel rotated +90°) */
  normal(t: number): Pt {
    const tg = this.tangent(t);
    return { x: -tg.y, y: tg.x };
  }

  /** t of the start of a piece */
  startT(i: number): number {
    return this.starts[i] / this.length;
  }
}

/**
 * Build a path from an orthogonal polyline. Corners get rounded with radius `r`.
 * closed=true: a loop through all points. closed=false: points[0] and points[last] are on
 * screen edges and are joined by a hidden tunnel of length `tunnelLen`.
 */
export function buildPath(points: Pt[], closed: boolean, r: number, tunnelLen = 0): Path {
  const n = points.length;
  const pieces: Piece[] = [];
  const dir = (a: Pt, b: Pt) => {
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: (b.x - a.x) / l, y: (b.y - a.y) / l, l };
  };
  // corner fillets: for vertex i, entry tangent point, exit tangent point, arc
  type Corner = { t1: Pt; t2: Pt; arc: Piece | null };
  const corners: Corner[] = points.map((v, i) => {
    const isEnd = !closed && (i === 0 || i === n - 1);
    if (isEnd) return { t1: v, t2: v, arc: null };
    const a = points[(i - 1 + n) % n];
    const b = points[(i + 1) % n];
    const da = dir(v, a);
    const db = dir(v, b);
    const cross = da.x * db.y - da.y * db.x;
    if (Math.abs(cross) < 1e-6) return { t1: v, t2: v, arc: null }; // straight through
    const rr = Math.min(r, da.l / 2, db.l / 2);
    const t1 = { x: v.x + da.x * rr, y: v.y + da.y * rr };
    const t2 = { x: v.x + db.x * rr, y: v.y + db.y * rr };
    const c = { x: v.x + (da.x + db.x) * rr, y: v.y + (da.y + db.y) * rr };
    const a0 = Math.atan2(t1.y - c.y, t1.x - c.x);
    let a1 = Math.atan2(t2.y - c.y, t2.x - c.x);
    let sweep = a1 - a0;
    while (sweep > Math.PI) sweep -= Math.PI * 2;
    while (sweep < -Math.PI) sweep += Math.PI * 2;
    a1 = a0 + sweep;
    return { t1, t2, arc: { kind: 'arc', c, r: rr, a0, sweep, len: Math.abs(sweep) * rr } };
  });
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const from = corners[i].t2;
    const to = corners[(i + 1) % n].t1;
    const len = Math.hypot(to.x - from.x, to.y - from.y);
    if (len > 0.01) pieces.push({ kind: 'line', a: from, b: to, len });
    const nextArc = corners[(i + 1) % n].arc;
    if (nextArc && (closed || i + 1 < n - 1)) pieces.push(nextArc);
  }
  if (!closed) {
    pieces.push({ kind: 'tunnel', a: points[n - 1], b: points[0], len: tunnelLen });
  }
  return new Path(pieces);
}
