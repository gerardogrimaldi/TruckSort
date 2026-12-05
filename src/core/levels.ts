import { mulberry32, shuffle } from './rng.ts';
import { generateLayout } from './layoutgen.ts';
import type { Color, LevelDef } from './types.ts';

export const CAPACITY = 4;

export interface GenOptions {
  colors: number; // = number of boxes (max 7 fit the loop; palette has 9)
  slots: number; // loop capacity in blocks
  speed: number; // belt speed, px per second
  /** extra empty boxes (more breathing room) */
  empties?: number;
  /** blocks behind the front one start covered */
  hidden?: boolean;
}

/**
 * Each color has exactly 4 blocks, scrambled across the boxes.
 * The loop is the only free space, so its capacity sets the difficulty.
 */
export function generateLevel(name: string, seed: number, o: GenOptions): LevelDef {
  const rng = mulberry32(seed);
  for (let attempt = 0; ; attempt++) {
    const blocks: Color[] = [];
    for (let c = 0; c < o.colors; c++) for (let k = 0; k < CAPACITY; k++) blocks.push(c);
    shuffle(blocks, rng);
    const boxes: Color[][] = [];
    for (let i = 0; i < blocks.length; i += CAPACITY) boxes.push(blocks.slice(i, i + CAPACITY));
    // reject boards where a box starts with a long same-color run on top (too easy)
    const tooEasy = boxes.some((b) => b.every((c) => c === b[0]) || (b[3] === b[2] && b[2] === b[1]));
    if (tooEasy && attempt < 50) continue;
    for (let e = 0; e < (o.empties ?? 0); e++) boxes.push([]);
    const layout = generateLayout(seed, boxes.length);
    return { name, colors: o.colors, capacity: CAPACITY, boxes, slots: o.slots, speed: o.speed, layout, hidden: o.hidden };
  }
}

const CURATED: [string, number, GenOptions][] = [
  ['Warm up', 21, { colors: 3, slots: 6, speed: 334 }],
  ['Four boxes', 22, { colors: 4, slots: 6, speed: 365 }],
  ['Five boxes', 23, { colors: 5, slots: 6, speed: 380 }],
  ['Less room', 24, { colors: 5, slots: 5, speed: 395 }],
  // from level 5 on, only the front block of each truck shows
  ['Hidden cargo', 25, { colors: 6, slots: 7, speed: 410, hidden: true }],
  ['Squeeze', 26, { colors: 6, slots: 6, speed: 426, hidden: true }],
  ['Seven boxes', 27, { colors: 7, slots: 8, speed: 441, hidden: true }],
  ['Tight loop', 28, { colors: 7, slots: 7, speed: 456, hidden: true }],
];

export const LEVEL_COUNT = CURATED.length;

/** Levels past the curated list are generated endlessly from their index. */
export function getLevel(index: number): LevelDef {
  if (index < CURATED.length) {
    const [name, seed, opts] = CURATED[index];
    return generateLevel(name, seed, opts);
  }
  return generateLevel(`Endless ${index + 1}`, 1000 + index, { colors: 7, slots: 7, speed: 456, hidden: true });
}
