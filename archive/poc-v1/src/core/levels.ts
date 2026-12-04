import { mulberry32, shuffle } from './rng.ts';
import type { Color, LevelDef } from './types.ts';

export interface GenOptions {
  colors: number;
  cupsPerColor: number;
  goalCols: number; // max 4 (fits the top of the ring)
  sourceCols: number;
  slots: number;
  speed: number;
  capacity?: number;
}

/** Builds a balanced random level: per color, marbles in crates == cup capacity. */
export function generateLevel(name: string, seed: number, o: GenOptions): LevelDef {
  const rng = mulberry32(seed);
  const capacity = o.capacity ?? 3;

  const cups: Color[] = [];
  for (let c = 0; c < o.colors; c++) for (let k = 0; k < o.cupsPerColor; k++) cups.push(c);
  shuffle(cups, rng);
  const goals: Color[][] = Array.from({ length: o.goalCols }, () => []);
  cups.forEach((c, i) => goals[i % o.goalCols].push(c));

  const marbles: Color[] = [];
  for (let c = 0; c < o.colors; c++) for (let k = 0; k < o.cupsPerColor * capacity; k++) marbles.push(c);
  shuffle(marbles, rng);
  const crates: Color[][] = [];
  for (let i = 0; i < marbles.length; i += capacity) crates.push(marbles.slice(i, i + capacity));
  const sources: Color[][][] = Array.from({ length: o.sourceCols }, () => []);
  crates.forEach((cr, i) => sources[i % o.sourceCols].push(cr));

  return { name, colors: o.colors, slots: o.slots, speed: o.speed, capacity, goals, sources };
}

const HANDMADE: LevelDef[] = [
  {
    name: 'First pour',
    colors: 2,
    slots: 20,
    speed: 0.12,
    capacity: 3,
    goals: [[0], [1]],
    sources: [[[0, 0, 0]], [[1, 1, 1]]],
  },
  {
    name: 'Mixed crates',
    colors: 2,
    slots: 20,
    speed: 0.12,
    capacity: 3,
    goals: [[0, 1], [1, 0]],
    sources: [
      [[0, 1, 0], [1, 0, 1]],
      [[1, 1, 0], [0, 0, 1]],
    ],
  },
];

const GENERATED: [number, GenOptions][] = [
  [101, { colors: 3, cupsPerColor: 2, goalCols: 2, sourceCols: 3, slots: 24, speed: 0.12 }],
  [102, { colors: 3, cupsPerColor: 3, goalCols: 3, sourceCols: 3, slots: 24, speed: 0.13 }],
  [103, { colors: 4, cupsPerColor: 2, goalCols: 3, sourceCols: 4, slots: 26, speed: 0.13 }],
  [104, { colors: 4, cupsPerColor: 3, goalCols: 3, sourceCols: 4, slots: 28, speed: 0.14 }],
  [105, { colors: 5, cupsPerColor: 3, goalCols: 4, sourceCols: 4, slots: 30, speed: 0.14 }],
  [106, { colors: 5, cupsPerColor: 4, goalCols: 4, sourceCols: 5, slots: 30, speed: 0.15 }],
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
  const colors = Math.min(6, 4 + Math.floor((index - LEVEL_COUNT) / 5));
  return generateLevel(`Endless ${index + 1}`, 1000 + index, {
    colors,
    cupsPerColor: 3,
    goalCols: 4,
    sourceCols: 5,
    slots: 30,
    speed: 0.15,
  });
}
