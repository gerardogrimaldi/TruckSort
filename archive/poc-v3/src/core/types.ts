export type Color = number; // index into the palette

/** A box riding the loop, collecting pieces of one color. */
export interface Box {
  color: Color;
  filled: number;
  /** seconds since the box became full (null while still collecting); it closes, then leaves */
  closing: number | null;
}

export interface LevelDef {
  name: string;
  colors: number;
  /** grid is size x size, row-major; null = empty cell */
  size: number;
  grid: (Color | null)[];
  /** how many boxes fit on the loop at once */
  slots: number;
  /** loop revolutions per second */
  speed: number;
  /** pieces per box */
  capacity: number;
  /** columns of waiting boxes (by color); index 0 is the front box */
  queues: Color[][];
}

export type Status = 'playing' | 'won' | 'lost';

export type GameEvent =
  | { type: 'send'; col: number }
  | { type: 'enter'; slot: number }
  | { type: 'pickup'; cell: number; slot: number; color: Color }
  | { type: 'full'; slot: number; color: Color }
  | { type: 'leave'; slot: number; color: Color }
  | { type: 'won' }
  | { type: 'lost' };
