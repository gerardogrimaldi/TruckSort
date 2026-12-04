import { BACK_GAP, BELT_HALF, PLAY, toLocal, TRUCK_LEN, TRUCK_W, truckCorners } from './layout.ts';
import type { Layout, TruckSpot } from './layout.ts';
import { buildPath, Path } from './path.ts';
import type { Pt } from './path.ts';
import { mulberry32 } from './rng.ts';

/**
 * Level layout generator: picks a track shape, builds the belt path, then parks trucks beside it
 * (inside or outside, on straights or bends, any rotation) with their open backs facing the belt.
 * Everything must fit the play area without overlaps; otherwise it tries again.
 */

export type ShapeKind = 'rect' | 'poly' | 'serpentine' | 'wrapline' | 'wrapserp';

const CORNER_R = 30;
const GRID = 30; // snap step for track vertices
const MARGIN = BELT_HALF + 8; // keep closed tracks this far from the play edges

type Rng = () => number;

const ri = (rng: Rng, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));
const snap = (v: number) => Math.round(v / GRID) * GRID;
const pick = <T>(rng: Rng, xs: T[]): T => xs[Math.floor(rng() * xs.length)];

const L = PLAY.x;
const R = PLAY.x + PLAY.w;
const T = PLAY.y;
const B = PLAY.y + PLAY.h;

// ---------------------------------------------------------------- shapes

function rectShape(rng: Rng): Pt[] {
  const w = snap(ri(rng, 150, R - L - 2 * MARGIN));
  const h = snap(ri(rng, 240, B - T - 2 * MARGIN));
  const x0 = snap(ri(rng, L + MARGIN, R - MARGIN - w));
  const y0 = snap(ri(rng, T + MARGIN, B - MARGIN - h));
  return [
    { x: x0, y: y0 },
    { x: x0 + w, y: y0 },
    { x: x0 + w, y: y0 + h },
    { x: x0, y: y0 + h },
  ];
}

/** L / U / T and friends: a rectangle of coarse cells with 1-2 notches cut from its border */
function polyShape(rng: Rng): Pt[] | null {
  const cell = 60;
  const cols = Math.floor((R - L - 2 * MARGIN) / cell); // 6
  const rows = Math.floor((B - T - 2 * MARGIN) / cell); // 12
  const gw = ri(rng, 4, cols);
  const gh = ri(rng, 6, rows);
  const filled: boolean[][] = Array.from({ length: gh }, () => new Array(gw).fill(true));
  const notches = ri(rng, 1, 2);
  for (let k = 0; k < notches; k++) {
    // a notch touches one side: corner (L shape) or middle of a side (U / T shapes)
    const side = ri(rng, 0, 3);
    const nw = ri(rng, 1, Math.max(1, Math.floor(gw / 2)));
    const nh = ri(rng, 2, Math.max(2, Math.floor(gh / 2)));
    let x0 = 0;
    let y0 = 0;
    if (side === 0) { x0 = ri(rng, 0, gw - nw); y0 = 0; }
    if (side === 1) { x0 = gw - nw; y0 = ri(rng, 0, gh - nh); }
    if (side === 2) { x0 = ri(rng, 0, gw - nw); y0 = gh - nh; }
    if (side === 3) { x0 = 0; y0 = ri(rng, 0, gh - nh); }
    for (let y = y0; y < y0 + nh; y++) for (let x = x0; x < x0 + nw; x++) filled[y][x] = false;
  }
  const poly = traceBoundary(filled);
  if (!poly) return null;
  const ox = snap(ri(rng, L + MARGIN, R - MARGIN - gw * cell));
  const oy = snap(ri(rng, T + MARGIN, B - MARGIN - gh * cell));
  return poly.map((p) => ({ x: ox + p.x * cell, y: oy + p.y * cell }));
}

/** Trace the outline of a set of filled cells; null if it isn't one simple piece. */
function traceBoundary(f: boolean[][]): Pt[] | null {
  const h = f.length;
  const w = f[0].length;
  const at = (x: number, y: number) => y >= 0 && y < h && x >= 0 && x < w && f[y][x];
  let count = 0;
  let sx = -1;
  let sy = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (f[y][x]) {
        count++;
        if (sx < 0) {
          sx = x;
          sy = y;
        }
      }
  if (count === 0) return null;
  // connectivity check (flood fill) and no holes (empty cells must reach the outside)
  const seen = new Set<string>();
  const stack = [[sx, sy]];
  while (stack.length) {
    const [x, y] = stack.pop()!;
    const k = `${x},${y}`;
    if (seen.has(k) || !at(x, y)) continue;
    seen.add(k);
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  if (seen.size !== count) return null;
  const out = new Set<string>();
  const st2 = [[-1, -1]];
  while (st2.length) {
    const [x, y] = st2.pop()!;
    const k = `${x},${y}`;
    if (out.has(k) || x < -1 || y < -1 || x > w || y > h || at(x, y)) continue;
    out.add(k);
    st2.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!f[y][x] && !out.has(`${x},${y}`)) return null;

  // walk the boundary clockwise along cell edges, starting at the top-left corner of (sx, sy)
  const pts: Pt[] = [];
  let x = sx;
  let y = sy;
  let d = 0; // 0 right, 1 down, 2 left, 3 up
  const dx = [1, 0, -1, 0];
  const dy = [0, 1, 0, -1];
  // cell to the right-hand side / left-hand side of an edge heading d from vertex (x, y)
  const inside = (vx: number, vy: number, dir: number) => {
    // the filled cell must be on the right of travel (clockwise walk)
    if (dir === 0) return at(vx, vy) && !at(vx, vy - 1);
    if (dir === 1) return at(vx - 1, vy) && !at(vx, vy);
    if (dir === 2) return at(vx - 1, vy - 1) && !at(vx - 1, vy);
    return at(vx, vy - 1) && !at(vx - 1, vy - 1);
  };
  for (let guard = 0; guard < 4 * (w + 1) * (h + 1); guard++) {
    // prefer turning right, then straight, then left
    const order = [(d + 1) % 4, d, (d + 3) % 4, (d + 2) % 4];
    let moved = false;
    for (const nd of order) {
      if (inside(x, y, nd)) {
        if (nd !== d || pts.length === 0) pts.push({ x, y });
        d = nd;
        x += dx[d];
        y += dy[d];
        moved = true;
        break;
      }
    }
    if (!moved) return null;
    if (x === sx && y === sy) break;
  }
  // drop collinear points
  const clean = pts.filter((p, i) => {
    const a = pts[(i - 1 + pts.length) % pts.length];
    const b = pts[(i + 1) % pts.length];
    return !((a.x === p.x && p.x === b.x) || (a.y === p.y && p.y === b.y));
  });
  return clean.length >= 4 ? clean : null;
}

/** Zigzag rows closed by a return run down one side */
function serpentineShape(rng: Rng): Pt[] {
  const rows = pick(rng, [2, 2, 3]) * 2; // even number of rows so it ends on the spine side
  const spineLeft = rng() < 0.5;
  const xs = snap(spineLeft ? L + MARGIN : R - MARGIN);
  const near = snap(spineLeft ? xs + 90 : xs - 90);
  const far = snap(spineLeft ? R - MARGIN : L + MARGIN);
  const top = snap(ri(rng, T + MARGIN, T + 60));
  const bottom = snap(ri(rng, B - 60, B - MARGIN));
  const step = (bottom - top) / (rows - 1);
  const pts: Pt[] = [{ x: xs, y: top }];
  for (let i = 0; i < rows; i++) {
    const y = snap(top + i * step);
    const goingFar = i % 2 === 0;
    if (i === 0) pts.push({ x: far, y });
    else {
      const prev = pts[pts.length - 1];
      pts.push({ x: prev.x, y });
      pts.push({ x: goingFar ? far : near, y });
    }
  }
  pts.push({ x: xs, y: pts[pts.length - 1].y });
  // collapse duplicate points
  return pts.filter((p, i) => i === 0 || p.x !== pts[i - 1].x || p.y !== pts[i - 1].y);
}

/** An open run that enters from one screen edge and leaves through another (any pair). */
function wrapLineShape(rng: Rng): Pt[] {
  const edges = ['top', 'right', 'bottom', 'left'] as const;
  const a = pick(rng, [...edges]);
  let b = pick(rng, [...edges]);
  if (b === a) b = edges[(edges.indexOf(a) + 2) % 4];
  const o = 40; // extend past the edge so the belt is visibly cut
  const edgePoint = (e: (typeof edges)[number], along: number): Pt =>
    e === 'top' ? { x: along, y: T - o } : e === 'bottom' ? { x: along, y: B + o } : e === 'left' ? { x: L - o, y: along } : { x: R + o, y: along };
  const randX = () => snap(ri(rng, L + 70, R - 70));
  const randY = () => snap(ri(rng, T + 90, B - 90));
  const start = edgePoint(a, a === 'top' || a === 'bottom' ? randX() : randY());
  const end = edgePoint(b, b === 'top' || b === 'bottom' ? randX() : randY());
  const pts: Pt[] = [start];
  // a few orthogonal bends through random waypoints
  const bends = ri(rng, 1, 3);
  let cur = start;
  let horizontal = a === 'left' || a === 'right';
  for (let k = 0; k < bends; k++) {
    const nxt = horizontal ? { x: randX(), y: cur.y } : { x: cur.x, y: randY() };
    pts.push(nxt);
    cur = nxt;
    horizontal = !horizontal;
  }
  // finish toward the exit edge
  const exitHorizontal = b === 'left' || b === 'right';
  if (exitHorizontal) {
    if (horizontal) pts.push({ x: cur.x, y: cur.y }); // already moving horizontally: turn needed
    pts.push({ x: cur.x, y: end.y });
    pts.push(end);
  } else {
    pts.push({ x: end.x, y: cur.y });
    pts.push(end);
  }
  return dedupe(pts);
}

/** A zigzag that wraps: enters one edge, snakes, and leaves through another edge */
function wrapSerpentineShape(rng: Rng): Pt[] {
  const rows = ri(rng, 3, 4);
  const o = 40;
  const top = snap(ri(rng, T + 70, T + 120));
  const bottom = snap(ri(rng, B - 120, B - 70));
  const step = (bottom - top) / (rows - 1);
  const left = snap(L + 60);
  const right = snap(R - 60);
  const fromLeft = rng() < 0.5;
  const pts: Pt[] = [{ x: fromLeft ? L - o : R + o, y: top }];
  for (let i = 0; i < rows; i++) {
    const y = snap(top + i * step);
    const toRight = fromLeft ? i % 2 === 0 : i % 2 === 1;
    if (i > 0) pts.push({ x: pts[pts.length - 1].x, y });
    pts.push({ x: toRight ? right : left, y });
  }
  // leave through the side or the bottom
  const last = pts[pts.length - 1];
  if (rng() < 0.5) pts.push({ x: last.x, y: B + o });
  else pts[pts.length - 1] = { x: last.x < VIEW_MID ? L - o : R + o, y: last.y };
  return dedupe(pts);
}

const VIEW_MID = (L + R) / 2;

function dedupe(pts: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (const p of pts) {
    const q = out[out.length - 1];
    if (q && Math.abs(q.x - p.x) < 1 && Math.abs(q.y - p.y) < 1) continue;
    out.push(p);
  }
  // drop collinear middles
  return out.filter((p, i) => {
    if (i === 0 || i === out.length - 1) return true;
    const a = out[i - 1];
    const b = out[i + 1];
    return !((Math.abs(a.x - p.x) < 1 && Math.abs(p.x - b.x) < 1) || (Math.abs(a.y - p.y) < 1 && Math.abs(p.y - b.y) < 1));
  });
}

// ---------------------------------------------------------------- validation helpers

function samplesOf(path: Path, step = 6): { t: number; x: number; y: number; visible: boolean }[] {
  const n = Math.ceil(path.length / step);
  return Array.from({ length: n }, (_, i) => {
    const t = i / n;
    const p = path.point(t);
    return { t, x: p.x, y: p.y, visible: p.visible };
  });
}

/** reject paths that run too close to themselves (parallel runs must leave room for the belts) */
function selfClearance(path: Path): boolean {
  const s = samplesOf(path, 8).filter((p) => p.visible);
  const minGap = BELT_HALF * 2 + 14;
  const along = 8;
  for (let i = 0; i < s.length; i++) {
    for (let j = i + 1; j < s.length; j++) {
      const sep = Math.min(j - i, s.length - (j - i)) * along;
      if (sep < minGap * 2.2) continue; // neighbors along the path
      const d = Math.hypot(s[i].x - s[j].x, s[i].y - s[j].y);
      if (d < minGap) return false;
    }
  }
  return true;
}

function pointInPoly(p: Pt, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function polysOverlap(a: Pt[], b: Pt[]): boolean {
  // separating axis test for convex quads
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      const q = poly[(i + 1) % poly.length];
      const nx = q.y - p.y;
      const ny = p.x - q.x;
      let amin = Infinity, amax = -Infinity, bmin = Infinity, bmax = -Infinity;
      for (const v of a) { const d = v.x * nx + v.y * ny; amin = Math.min(amin, d); amax = Math.max(amax, d); }
      for (const v of b) { const d = v.x * nx + v.y * ny; bmin = Math.min(bmin, d); bmax = Math.max(bmax, d); }
      if (amax < bmin || bmax < amin) return false;
    }
  }
  return true;
}

// ---------------------------------------------------------------- truck placement

function placeTrucks(path: Path, count: number, rng: Rng): TruckSpot[] | null {
  const samples = samplesOf(path, 6);
  const belt = samplesOf(path, 7).filter((p) => p.visible);
  const candidates: TruckSpot[] = [];
  for (const s of samples) {
    if (!s.visible) continue;
    // stay clear of the screen edge where wrapped belts leave
    if (s.x < L + 20 || s.x > R - 20 || s.y < T + 20 || s.y > B - 20) continue;
    const n = path.normal(s.t);
    for (const side of [1, -1]) {
      const nx = n.x * side;
      const ny = n.y * side;
      const off = BELT_HALF + BACK_GAP;
      candidates.push({ t: s.t, x: s.x + nx * off, y: s.y + ny * off, angle: Math.atan2(-ny, -nx) });
    }
  }
  // shuffle candidates (seeded)
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  const chosen: TruckSpot[] = [];
  const corners: Pt[][] = [];
  const minBackGap = 0.035; // keep backs apart along the belt (in t)
  for (const c of candidates) {
    if (chosen.length >= count) break;
    const quad = truckCorners(c, 3);
    // fully inside the play area
    if (quad.some((p) => p.x < L + 4 || p.x > R - 4 || p.y < T + 4 || p.y > B - 4)) continue;
    // never on top of the belt (except right at its own back, which sits BACK_GAP away)
    const clear = belt.every((b) => {
      const lp = toLocal(c, b);
      const m = BELT_HALF + 2;
      return !(lp.x > -TRUCK_LEN - m && lp.x < m - BELT_HALF - BACK_GAP + 1 && Math.abs(lp.y) < TRUCK_W / 2 + m);
    });
    if (!clear) continue;
    if (corners.some((q) => polysOverlap(q, quad))) continue;
    if (chosen.some((o) => {
      const d = Math.abs(o.t - c.t);
      return Math.min(d, 1 - d) < minBackGap;
    })) continue;
    // the back must actually face the belt (no other belt run between back and its spot)
    chosen.push(c);
    corners.push(quad);
  }
  return chosen.length >= count ? chosen : null;
}

/**
 * Shift the whole composition (belt + trucks) so its bounding box sits in the middle of the
 * play area. A wrapped belt stays pinned on the axis where it leaves the screen
 * (its ends must stay past those edges).
 */
function centerLayout(pts: Pt[], closed: boolean, tunnelLen: number, path: Path, trucks: TruckSpot[]): Layout {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const add = (x: number, y: number, m: number) => {
    x0 = Math.min(x0, x - m); x1 = Math.max(x1, x + m);
    y0 = Math.min(y0, y - m); y1 = Math.max(y1, y + m);
  };
  for (const s of samplesOf(path, 4)) if (s.visible) add(s.x, s.y, BELT_HALF);
  for (const tr of trucks) for (const c of truckCorners(tr)) add(c.x, c.y, 0);
  // clip to the play area (wrapped belts run past the edges)
  x0 = Math.max(x0, L); x1 = Math.min(x1, R); y0 = Math.max(y0, T); y1 = Math.min(y1, B);
  let lockX = false;
  let lockY = false;
  if (!closed) {
    for (const e of [pts[0], pts[pts.length - 1]]) {
      if (e.x <= L || e.x >= R) lockX = true;
      if (e.y <= T || e.y >= B) lockY = true;
    }
  }
  const dx = lockX ? 0 : Math.round((L + R) / 2 - (x0 + x1) / 2);
  const dy = lockY ? 0 : Math.round((T + B) / 2 - (y0 + y1) / 2);
  if (dx === 0 && dy === 0) return { path, trucks };
  const moved = buildPath(pts.map((p) => ({ x: p.x + dx, y: p.y + dy })), closed, CORNER_R, tunnelLen);
  return { path: moved, trucks: trucks.map((tr) => ({ ...tr, x: tr.x + dx, y: tr.y + dy })) };
}

// ---------------------------------------------------------------- entry point

export function generateLayout(seed: number, truckCount: number, kinds?: ShapeKind[]): Layout & { kind: ShapeKind } {
  const rng = mulberry32(seed * 7919 + 13);
  const pool: ShapeKind[] = kinds ?? ['rect', 'poly', 'poly', 'serpentine', 'wrapline', 'wrapserp'];
  for (let attempt = 0; attempt < 400; attempt++) {
    const kind = pick(rng, pool);
    let pts: Pt[] | null = null;
    let closed = true;
    if (kind === 'rect') pts = rectShape(rng);
    else if (kind === 'poly') pts = polyShape(rng);
    else if (kind === 'serpentine') pts = serpentineShape(rng);
    else if (kind === 'wrapline') {
      pts = wrapLineShape(rng);
      closed = false;
    } else {
      pts = wrapSerpentineShape(rng);
      closed = false;
    }
    if (!pts || pts.length < (closed ? 4 : 2)) continue;
    // every straight run must be long enough for its rounded corners
    let ok = true;
    for (let i = 0; i < (closed ? pts.length : pts.length - 1); i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if (Math.hypot(b.x - a.x, b.y - a.y) < 60) ok = false;
    }
    if (!ok) continue;
    const tunnelLen = closed ? 0 : 260;
    const path = buildPath(pts, closed, CORNER_R, tunnelLen);
    if (!selfClearance(path)) continue;
    if (closed && pts.some((p) => p.x < L + MARGIN - 1 || p.x > R - MARGIN + 1 || p.y < T + MARGIN - 1 || p.y > B - MARGIN + 1)) continue;
    const trucks = placeTrucks(path, truckCount, rng);
    if (!trucks) continue;
    void pointInPoly;
    return { ...centerLayout(pts, closed, tunnelLen, path, trucks), kind };
  }
  throw new Error(`could not generate a layout for seed ${seed} with ${truckCount} trucks`);
}
