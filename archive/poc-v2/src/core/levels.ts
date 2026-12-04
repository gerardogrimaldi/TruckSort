import { mulberry32, shuffle } from './rng.ts';
import type { Color, LevelDef } from './types.ts';

export const DEFAULT_CAPACITY = 4;

export interface GenOptions {
  colors: number; // max 8 (palette size)
  cupsPerColor: number;
  goalCols: number; // max 3 (fits the top of the ring)
  sourceCols: number; // max 6
  slots: number;
  speed: number;
  capacity?: number;
}

/** Builds a balanced random level: per color, marbles in tubes == cup capacity. */
export function generateLevel(name: string, seed: number, o: GenOptions): LevelDef {
  const rng = mulberry32(seed);
  const capacity = o.capacity ?? DEFAULT_CAPACITY;

  const cups: Color[] = [];
  for (let c = 0; c < o.colors; c++) for (let k = 0; k < o.cupsPerColor; k++) cups.push(c);
  shuffle(cups, rng);
  const goals: Color[][] = Array.from({ length: o.goalCols }, () => []);
  cups.forEach((c, i) => goals[i % o.goalCols].push(c));

  const marbles: Color[] = [];
  for (let c = 0; c < o.colors; c++) for (let k = 0; k < o.cupsPerColor * capacity; k++) marbles.push(c);
  shuffle(marbles, rng);
  const sources: Color[][] = Array.from({ length: o.sourceCols }, () => []);
  marbles.forEach((m, i) => sources[i % o.sourceCols].push(m));

  return { name, colors: o.colors, slots: o.slots, speed: o.speed, capacity, goals, sources };
}

const HANDMADE: LevelDef[] = [
  {
    name: 'First throw',
    colors: 2,
    slots: 9,
    speed: 0.25,
    capacity: 4,
    goals: [[0], [1]],
    sources: [[0, 0, 0, 0], [1, 1, 1, 1]],
  },
  {
    name: 'Pick wisely',
    colors: 2,
    slots: 9,
    speed: 0.28,
    capacity: 4,
    goals: [[0, 1], [1, 0]],
    sources: [
      [0, 1, 0, 1, 1, 0, 0, 1],
      [1, 0, 0, 1, 0, 1, 1, 0],
    ],
  },
];

const GENERATED: [number, GenOptions][] = [
  [101, { colors: 3, cupsPerColor: 2, goalCols: 2, sourceCols: 3, slots: 10, speed: 0.3 }],
  [102, { colors: 4, cupsPerColor: 2, goalCols: 3, sourceCols: 4, slots: 9, speed: 0.32 }],
  [103, { colors: 5, cupsPerColor: 2, goalCols: 3, sourceCols: 4, slots: 9, speed: 0.34 }],
  [104, { colors: 6, cupsPerColor: 2, goalCols: 3, sourceCols: 5, slots: 9, speed: 0.36 }],
  [105, { colors: 7, cupsPerColor: 2, goalCols: 3, sourceCols: 6, slots: 8, speed: 0.38 }],
  [106, { colors: 8, cupsPerColor: 2, goalCols: 3, sourceCols: 6, slots: 8, speed: 0.4 }],
];

export const LEVEL_COUNT = HANDMADE.length + GENERATED.length;

/** Levels past the curated list are generated endlessly from their index. */
export function getLevel(index: number): LevelDef {
  if (index < HANDMADE.length) return HANDMADE[index];
  const g = index - HANDMADE.length;
  if (g < GENERATED.length) {
    const [seed, opts] = GENERATED[g];
    return generateLevel(`Level ${index + 1}`, seed, opts);
  }
  const colors = Math.min(8, 6 + Math.floor((index - LEVEL_COUNT) / 5));
  return generateLevel(`Endless ${index + 1}`, 1000 + index, {
    colors,
    cupsPerColor: 2,
    goalCols: 3,
    sourceCols: 6,
    slots: 8,
    speed: 0.4,
  });
}
