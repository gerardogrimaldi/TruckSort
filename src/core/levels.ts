import { playLevel } from './bot.ts';
import { generateLayout } from './layoutgen.ts';
import { mulberry32, shuffle } from './rng.ts';
import type { Color, LevelDef } from './types.ts';

export const CAPACITY = 4;
/** levels per set; the last three of each set are the "make you think" levels */
export const SET_SIZE = 10;
const MAX_COLORS = 8;
const MIN_SLOTS = 4;
const MAX_SLOTS = 10;

export interface GenOptions {
  colors: number;
  slots: number;
  speed: number;
  empties?: number;
  /** per truck (by color index order after shuffle): how many blocks at the back start covered */
  hiddenBlocks?: number[];
}

export type LevelKind = 'normal' | 'breather' | 'hidden' | 'tight' | 'final';

export interface LevelInfo {
  index: number;
  set: number;
  pos: number;
  kind: LevelKind;
  /** 0..~30, for display and tuning */
  difficulty: number;
}

/** Wave inside a set of 10: up, breather, up… then three special levels (8, 9, 10). */
const WAVE = [0, 2, 3, 1, 4, 2, 5, 7, 8, 10]
const KIND: LevelKind[] = ['normal', 'normal', 'normal', 'breather', 'normal', 'breather', 'normal', 'hidden', 'tight', 'final']

export function levelInfo(index: number): LevelInfo {
  const set = Math.floor(index / SET_SIZE)
  const pos = index % SET_SIZE
  const base = Math.min(set * 3.5, 20)
  return { index, set, pos, kind: KIND[pos], difficulty: base + WAVE[pos] }
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

/** Turns a level's difficulty into concrete settings, with seeded randomness so no two levels feel the same. */
export function levelOptions(info: LevelInfo, seed: number): GenOptions {
  const rng = mulberry32(seed ^ 0x9e3779b9)
  const r = (a: number, b: number) => a + rng() * (b - a)
  const d = info.difficulty

  // trucks/colors: 3 → 8, jitter ±1
  let colors = clamp(Math.round(3 + d / 3.6 + r(-0.8, 0.8)), 3, MAX_COLORS)
  // belt room: generous early, tight later (in blocks)
  let slack = clamp(1.5 - d / 8 + r(-0.5, 0.5), -1.5, 2)
  let speed = clamp(330 + d * 6 + r(-20, 20), 320, 540)
  let empties = 0

  // hidden cargo: share of trucks covered and how deep, both grow with difficulty
  const tutorial = info.set === 0 && info.pos < 4
  let hiddenShare = tutorial ? 0 : clamp((d - 3) / 16 + r(-0.15, 0.15), 0.15, 0.85)
  let depthBias = clamp(d / 12, 0, 2)

  switch (info.kind) {
    case 'breather':
      slack += 1
      if (info.set >= 1 && rng() < 0.5) empties = 1
      hiddenShare *= 0.6
      break
    case 'hidden': // most trucks covered, deep
      hiddenShare = clamp(hiddenShare + 0.35, 0.6, 1)
      depthBias = 2
      break
    case 'tight': // very little room on the belt, a bit faster
      slack -= 2
      speed += 25
      hiddenShare *= 0.7
      break
    case 'final': // one more truck, tight, many covered
      colors = clamp(colors + 1, 4, MAX_COLORS)
      slack -= 1
      hiddenShare = clamp(hiddenShare + 0.2, 0.4, 1)
      break
  }

  const slots = clamp(Math.round(2.5 + colors * 0.6 + slack), MIN_SLOTS, MAX_SLOTS)
  const trucks = colors + empties
  const hiddenBlocks = new Array(trucks).fill(0)
  if (hiddenShare > 0) {
    const covered = clamp(Math.round(hiddenShare * colors), 1, colors)
    const order = shuffle([...Array(colors).keys()], rng)
    for (const j of order.slice(0, covered)) {
      // 1..3 blocks behind the front one, deeper with difficulty
      hiddenBlocks[j] = clamp(Math.round(1 + rng() * 1.5 + depthBias * 0.5 + r(-0.5, 0.5)), 1, CAPACITY - 1)
    }
  }
  return { colors, slots, speed: Math.round(speed), empties, hiddenBlocks }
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
    const tooEasy = boxes.some((b) => b.every((c) => c === b[0]) || (b[3] === b[2] && b[2] === b[1]));
    if (tooEasy && attempt < 50) continue;
    for (let e = 0; e < (o.empties ?? 0); e++) boxes.push([]);
    const layout = generateLayout(seed, boxes.length);
    const hiddenBlocks = o.hiddenBlocks?.some((h) => h > 0) ? boxes.map((_, j) => o.hiddenBlocks![j] ?? 0) : undefined;
    return { name, colors: o.colors, capacity: CAPACITY, boxes, slots: o.slots, speed: o.speed, layout, hiddenBlocks };
  }
}

const NAMES: Record<LevelKind, string> = { normal: '', breather: 'Breather', hidden: 'Hidden cargo', tight: 'Tight belt', final: 'Final' }
const cache = new Map<number, LevelDef>()

/**
 * Level `index` (0-based). Settings come from levelInfo/levelOptions; the bot must win it,
 * otherwise another seed is tried (and after a few tries the belt gets one more slot).
 */
export function getLevel(index: number): LevelDef {
  const hit = cache.get(index)
  if (hit) return hit
  const info = levelInfo(index)
  const label = NAMES[info.kind]
  const name = `Level ${index + 1}${label ? ` · ${label}` : ''}`
  let level: LevelDef | null = null
  for (let attempt = 0; attempt < 24 && !level; attempt++) {
    const seed = 1000 + index * 97 + attempt * 7919
    const o = levelOptions(info, seed)
    if (attempt >= 8) o.slots = Math.min(MAX_SLOTS, o.slots + Math.floor(attempt / 8))
    const candidate = generateLevel(name, seed, o)
    if (playLevel(candidate).result === 'won') level = candidate
  }
  level ??= generateLevel(name, 1000 + index, { ...levelOptions(info, 1000 + index), slots: MAX_SLOTS })
  cache.set(index, level)
  return level
}

/** kept for old callers; levels are endless now */
export const LEVEL_COUNT = SET_SIZE * 3
