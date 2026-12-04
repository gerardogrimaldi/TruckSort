import { mulberry32, shuffle } from './rng.ts';
import type { Color, LevelDef } from './types.ts';

export const CAPACITY = 4;

export interface GenOptions {
  size: number; // grid is size x size (4..6)
  colors: number; // max 8 (palette size)
  queues: number; // box columns (2..4)
  slots: number; // boxes on the loop at once
  speed: number; // revolutions per second
}

/**
 * Balanced random level: every color has a multiple of 4 pieces and exactly
 * one box per 4 pieces. Odd grids leave the center cell empty.
 */
export function generateLevel(name: string, seed: number, o: GenOptions): LevelDef {
  const rng = mulberry32(seed);
  const total = o.size * o.size;
  const holes = total % CAPACITY;
  const boxCount = (total - holes) / CAPACITY;

  // spread boxes over colors as evenly as possible
  const boxes: Color[] = [];
  for (let b = 0; b < boxCount; b++) boxes.push(b % o.colors);

  const pieces: Color[] = [];
  for (const c of boxes) for (let k = 0; k < CAPACITY; k++) pieces.push(c);
  shuffle(pieces, rng);

  const grid: (Color | null)[] = new Array(total).fill(null);
  const center = Math.floor(total / 2);
  const holeCells = new Set<number>();
  if (holes > 0) holeCells.add(center);
  for (let k = 1; holeCells.size < holes; k++) holeCells.add(center + (k % 2 ? k : -k));
  let p = 0;
  for (let i = 0; i < total; i++) if (!holeCells.has(i)) grid[i] = pieces[p++];

  shuffle(boxes, rng);
  const queues: Color[][] = Array.from({ length: o.queues }, () => []);
  boxes.forEach((c, i) => queues[i % o.queues].push(c));

  return { name, colors: o.colors, size: o.size, grid, slots: o.slots, speed: o.speed, capacity: CAPACITY, queues };
}

const CURATED: [string, number, GenOptions][] = [
  ['First boxes', 11, { size: 4, colors: 2, queues: 2, slots: 4, speed: 0.22 }],
  ['Four colors', 12, { size: 4, colors: 4, queues: 2, slots: 4, speed: 0.24 }],
  ['Dig in', 13, { size: 5, colors: 3, queues: 3, slots: 5, speed: 0.25 }],
  ['Crowded', 14, { size: 5, colors: 4, queues: 3, slots: 4, speed: 0.26 }],
  ['Big board', 15, { size: 6, colors: 5, queues: 3, slots: 4, speed: 0.27 }],
  ['Rainbow', 16, { size: 6, colors: 7, queues: 3, slots: 4, speed: 0.28 }],
  ['Rush', 17, { size: 6, colors: 8, queues: 4, slots: 3, speed: 0.3 }],
  ['Tight loop', 18, { size: 6, colors: 9, queues: 4, slots: 3, speed: 0.32 }],
];

export const LEVEL_COUNT = CURATED.length;

/** Levels past the curated list are generated endlessly from their index. */
export function getLevel(index: number): LevelDef {
  if (index < CURATED.length) {
    const [name, seed, opts] = CURATED[index];
    return generateLevel(name, seed, opts);
  }
  return generateLevel(`Endless ${index + 1}`, 1000 + index, {
    size: 6,
    colors: 9,
    queues: 4,
    slots: 3,
    speed: 0.32,
  });
}
