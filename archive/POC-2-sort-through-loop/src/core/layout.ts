import { Track } from './track.ts';

/** Shared board geometry (logical 420x840 portrait space) used by rules and renderer. */
export const VIEW_W = 420;
export const VIEW_H = 840;

export const RING = { cx: VIEW_W / 2, cy: 455, w: 364, h: 690, r: 64 };

/** boxes are stacked vertically inside the loop */
export const BOX_AREA = { top: RING.cy - RING.h / 2 + 50, bottom: RING.cy + RING.h / 2 - 50, w: 250 };

export function makeTrack(): Track {
  return new Track(RING.cx, RING.cy, RING.w, RING.h, RING.r);
}

export function boxRect(index: number, count: number): { x: number; y: number; w: number; h: number } {
  const rowH = Math.min(104, (BOX_AREA.bottom - BOX_AREA.top) / count);
  const total = rowH * count;
  const y0 = (BOX_AREA.top + BOX_AREA.bottom) / 2 - total / 2;
  const h = rowH - 18;
  return { x: RING.cx - BOX_AREA.w / 2, y: y0 + index * rowH + 9, w: BOX_AREA.w, h };
}
