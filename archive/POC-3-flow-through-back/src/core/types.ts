export type Color = number; // index into the palette

/** One block of a color riding the loop. */
export interface Unit {
  color: Color;
  /** position on the belt relative to the belt's phase (track t = phase + off) */
  off: number;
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
  /** max blocks on the track at once */
  slots: number;
  /** loop revolutions per second */
  speed: number;
}

export type Status = 'playing' | 'won' | 'lost';

export type GameEvent =
  | { type: 'dump'; box: number; color: Color; count: number; /** compartment index of the top block before dumping */ top: number }
  | { type: 'enter'; unit: Unit; box: number; /** compartment the block left from */ comp: number }
  | { type: 'intake'; unit: Unit; box: number; color: Color; /** compartment it landed in */ comp: number }
  | { type: 'sorted'; box: number; color: Color }
  | { type: 'won' }
  | { type: 'lost' };
