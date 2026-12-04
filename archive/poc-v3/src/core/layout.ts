import { Track } from './track.ts';

/** Shared board geometry (logical 420x840 portrait space) used by rules and renderer. */
export const VIEW_W = 420;
export const VIEW_H = 840;

export const RING = { cx: VIEW_W / 2, cy: 380, w: 330, h: 330, r: 44 };
/** the piece grid sits inside the loop, centered */
export const GRID_PX = 236;

export function makeTrack(): Track {
  return new Track(RING.cx, RING.cy, RING.w, RING.h, RING.r);
}

export function cellSize(size: number): number {
  return GRID_PX / size;
}

export function cellCenter(size: number, cell: number): { x: number; y: number } {
  const s = cellSize(size);
  const r = Math.floor(cell / size);
  const c = cell % size;
  return { x: RING.cx - GRID_PX / 2 + (c + 0.5) * s, y: RING.cy - GRID_PX / 2 + (r + 0.5) * s };
}
