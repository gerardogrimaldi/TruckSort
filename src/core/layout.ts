import type { Path, Pt } from './path.ts';

/** Shared geometry (logical 420x840 portrait space) used by rules, generator and renderer. */
export const VIEW_W = 420;
export const VIEW_H = 840;
/** play area (below the HUD); tracks that "leave the screen" leave this rectangle */
export const PLAY = { x: 0, y: 66, w: VIEW_W, h: VIEW_H - 66 };

/** half-width of the belt */
export const BELT_HALF = 16;
/** gap between the belt edge and a truck's open back */
export const BACK_GAP = 5;

/** truck footprint: cargo bed + cab, width across */
export const CARGO_LEN = 138;
export const CAB_LEN = 34;
export const TRUCK_LEN = CARGO_LEN + CAB_LEN;
export const TRUCK_W = 52;

/**
 * Where a truck is parked. Its local frame: origin at the middle of the open back,
 * local +x points from the back toward the belt, the truck body extends along -x.
 */
export interface TruckSpot {
  /** belt position (track t) right outside its open back */
  t: number;
  x: number;
  y: number;
  /** world angle of local +x */
  angle: number;
}

export interface Layout {
  path: Path;
  trucks: TruckSpot[];
}

export function toWorld(s: TruckSpot, p: Pt): Pt {
  const c = Math.cos(s.angle);
  const n = Math.sin(s.angle);
  return { x: s.x + p.x * c - p.y * n, y: s.y + p.x * n + p.y * c };
}

export function toLocal(s: TruckSpot, p: Pt): Pt {
  const dx = p.x - s.x;
  const dy = p.y - s.y;
  const c = Math.cos(s.angle);
  const n = Math.sin(s.angle);
  return { x: dx * c + dy * n, y: -dx * n + dy * c };
}

/** cargo bed rectangle in truck-local coordinates */
export const CARGO = { x: -CARGO_LEN, y: -TRUCK_W / 2, w: CARGO_LEN, h: TRUCK_W };

/** compartment k (0 = front, next to the cab) in truck-local coordinates */
export function compartmentLocal(k: number, capacity: number): { x: number; y: number; w: number; h: number } {
  const pad = 7;
  const gap = 4;
  const backWall = 8; // the open back strip
  const w = (CARGO_LEN - pad - backWall - (capacity - 1) * gap) / capacity;
  return { x: CARGO.x + pad + k * (w + gap), y: CARGO.y + pad, w, h: TRUCK_W - pad * 2 };
}

/** corners of a truck's full footprint (with a small margin) in world space */
export function truckCorners(s: TruckSpot, margin = 0): Pt[] {
  const x0 = -TRUCK_LEN - margin;
  const x1 = margin;
  const y0 = -TRUCK_W / 2 - margin;
  const y1 = TRUCK_W / 2 + margin;
  return [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ].map((p) => toWorld(s, p));
}
