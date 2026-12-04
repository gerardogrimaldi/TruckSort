import { Track } from './track.ts';

/** Shared board geometry (logical 420x840 portrait space) used by rules and renderer. */
export const VIEW_W = 420;
export const VIEW_H = 840;

/** half-width of the belt the blocks ride on */
export const BELT_HALF = 19;

export const RING = { cx: VIEW_W / 2, cy: 455, w: 364, h: 690, r: 64 };

/** boxes are stacked vertically inside the loop */
export const BOX_AREA = { top: RING.cy - RING.h / 2 + 50, bottom: RING.cy + RING.h / 2 - 50, w: 226 };
/** the truck cab in front (left) of the cargo bed */
export const CAB_W = 44;

export function makeTrack(): Track {
  return new Track(RING.cx, RING.cy, RING.w, RING.h, RING.r);
}

/** one compartment (block space) inside a box; k = 0 is the bottom (leftmost) */
export function compartmentRect(index: number, count: number, k: number, capacity: number): { x: number; y: number; w: number; h: number } {
  const r = boxRect(index, count);
  const pad = 9;
  const gap = 5;
  const w = (r.w - pad * 2 - (capacity - 1) * gap) / capacity;
  return { x: r.x + pad + k * (w + gap), y: r.y + pad, w, h: r.h - pad * 2 };
}

export function boxRect(index: number, count: number): { x: number; y: number; w: number; h: number } {
  const rowH = Math.min(104, (BOX_AREA.bottom - BOX_AREA.top) / count);
  const total = rowH * count;
  const y0 = (BOX_AREA.top + BOX_AREA.bottom) / 2 - total / 2;
  const h = rowH - 18;
  // cargo bed pushed right so its open back sits against the belt; the cab sits in front of it
  const right = RING.cx + RING.w / 2 - BELT_HALF - 12;
  return { x: right - BOX_AREA.w, y: y0 + index * rowH + 9, w: BOX_AREA.w, h };
}
