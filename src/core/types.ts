import type { Layout } from './layout.ts';

export type Color = number; // index into the palette

/** One mini cube. Every cube is its own object on the track. */
export interface Cube {
  id: number;
  color: Color;
  /** box it came out of */
  origin: number;
  /** laps traveled since getting on the track */
  age: number;
  /** position on the belt relative to the belt's phase (track t = phase + off) */
  off: number;
  /** sideways position across the belt, -1..1 */
  lat: number;
}

/** A cube walking between a compartment and the box's open back (inside the box). */
export interface Mover {
  cube: Cube;
  box: number;
  /** stack index in the box (compartment = floor(index / CUBES)) */
  index: number;
  kind: 'out' | 'in';
  /** 0..1 progress along the walk */
  u: number;
}

/** A box: a stack of cubes, bottom (front/left) first; capacity = blocks × cubes per block. */
export interface BoxState {
  cubes: Color[];
  /** cubes still to send out of the back after a tap */
  out: number;
  /** game time when the next cube may leave */
  nextExit: number;
  /** seconds since it became sorted (null while open) */
  closing: number | null;
  done: boolean;
  /** cubes at the bottom of the stack whose color is still covered (always whole blocks) */
  hidden: number;
}

export interface LevelDef {
  name: string;
  colors: number;
  /** blocks per box */
  capacity: number;
  /** starting contents of each box as blocks (colors), bottom first */
  boxes: Color[][];
  /** track capacity, measured in blocks (each block = CUBES cubes) */
  slots: number;
  /** belt speed in px per second */
  speed: number;
  /** track shape and where each truck is parked */
  layout: Layout;
  /** per truck: blocks at the back that start covered (0 = all visible); each shows when the block in front leaves */
  hiddenBlocks?: number[];
}

export type Status = 'playing' | 'won' | 'lost';

export type GameEvent =
  | { type: 'dump'; box: number; color: Color; count: number }
  | { type: 'landed'; box: number; index: number }
  | { type: 'sorted'; box: number; color: Color }
  | { type: 'won' }
  | { type: 'lost' };
