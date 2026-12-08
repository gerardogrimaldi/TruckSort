// Greedy bot used to check that generated levels are winnable (and by `npm run sim`).
// It sees covered blocks, so a win proves the level can be solved, not that it is easy.
import { CUBES, Game } from './game.ts';
import type { LevelDef } from './types.ts';

export function chooseMove(game: Game): number {
  const free = game.freeCapacity() - game.queued();
  if (free <= 0) return -1;
  const cap = game.boxCapacity;
  let best = -1;
  let bestScore = 0;
  for (let j = 0; j < game.boxes.length; j++) {
    if (!game.canDump(j)) continue;
    const cubes = game.boxes[j].cubes;
    const top = cubes[cubes.length - 1];
    const run = game.topRun(j);
    const pure = run === cubes.length;
    let room = 0;
    for (let k = 0; k < game.boxes.length; k++) {
      if (k === j || !game.isOpen(k)) continue;
      const u = game.boxes[k].cubes;
      if (u.length === 0 || u[u.length - 1] === top) room += cap - u.length;
    }
    let score: number;
    if (pure) {
      score = room >= run ? 12 : 0;
    } else {
      score = room >= run ? 10 + run / CUBES : run <= free - CUBES ? 1 + run / CUBES : run <= free ? 0.5 : 0;
      if (score > 0) {
        const under = cubes[cubes.length - run - 1];
        if (under !== undefined && game.track.some((c) => c.color === under)) score += 5;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = j;
    }
  }
  return best;
}

export interface BotResult {
  result: 'won' | 'lost' | 'timeout';
  moves: number;
  time: number;
  /** how close the belt got to full, 0..1 (pressure) */
  peak: number;
  conserved: boolean;
}

export function playLevel(level: LevelDef, maxTime = 300, dt = 1 / 30): BotResult {
  const game = new Game(level);
  const total = game.boxes.reduce((s, b) => s + b.cubes.length, 0);
  let conserved = true;
  let cooldown = 0;
  let peak = 0;
  while (game.status === 'playing' && game.time < maxTime) {
    cooldown -= dt;
    if (cooldown <= 0) {
      const j = chooseMove(game);
      if (j >= 0) {
        game.dump(j);
        cooldown = 0.5;
      }
    }
    game.step(dt);
    game.drainEvents();
    peak = Math.max(peak, 1 - game.freeCapacity() / (level.slots * CUBES))
    const now = game.boxes.reduce((s, b) => s + b.cubes.length, 0) + game.track.length + game.movers.filter((m) => m.kind === 'out').length;
    if (now !== total) conserved = false;
  }
  return { result: game.status === 'playing' ? 'timeout' : game.status, moves: game.moves, time: game.time, peak, conserved };
}
