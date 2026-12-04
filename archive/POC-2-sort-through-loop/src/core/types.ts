export type Color = number; // index into the palette

/** One block of a color riding the loop. */
export interface Unit {
  color: Color;
  /** box it was dumped from */
  origin: number;
  /** laps traveled since entering the loop */
  age: number;
}

/** A box inside the loop: a stack of up to `capacity` blocks; index 0 is the bottom (left). */
export interface BoxState {
  units: Color[];
  /** seconds since it became sorted (null while open) */
  closing: number | null;
  done: boolean;
}

export interface LevelDef {
  name: string;
  colors: number;
  /** blocks per box */
  capacity: number;
  /** starting contents of each box, bottom first */
  boxes: Color[][];
  /** how many blocks the loop can carry at once */
  slots: number;
  /** loop revolutions per second */
  speed: number;
}

export type Status = 'playing' | 'won' | 'lost';

export type GameEvent =
  | { type: 'dump'; box: number; color: Color; count: number }
  | { type: 'enter'; slot: number; box: number }
  | { type: 'intake'; slot: number; box: number; color: Color }
  | { type: 'sorted'; box: number; color: Color }
  | { type: 'won' }
  | { type: 'lost' };
