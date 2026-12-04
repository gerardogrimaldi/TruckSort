export type Color = number; // index into the palette

export interface Bucket {
  color: Color;
  capacity: number;
  filled: number;
}

export interface LevelDef {
  name: string;
  colors: number;
  /** number of slots on the ring */
  slots: number;
  /** ring revolutions per second */
  speed: number;
  /** marbles per cup */
  capacity: number;
  /** columns of cups; index 0 is the front (active) cup */
  goals: Color[][];
  /** columns of crates; index 0 is the front crate; each crate pours its marbles in order */
  sources: Color[][][];
}

export type Status = 'playing' | 'won' | 'lost';

export type GameEvent =
  | { type: 'release'; col: number }
  | { type: 'enter'; slot: number; color: Color }
  | { type: 'drop'; goal: number; color: Color; t: number }
  | { type: 'clear'; goal: number; color: Color }
  | { type: 'won' }
  | { type: 'lost' };
