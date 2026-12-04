// Headless balance check: a simple greedy bot plays each level.
// Run: npm run sim
import { CUBES, Game } from '../src/core/game.ts';
import { getLevel, LEVEL_COUNT } from '../src/core/levels.ts';

const DT = 1 / 60;
const MAX_TIME = 300;

function choose(game: Game): number {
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
    // room for this color elsewhere?
    let room = 0;
    for (let k = 0; k < game.boxes.length; k++) {
      if (k === j || !game.isOpen(k)) continue;
      const u = game.boxes[k].cubes;
      if (u.length === 0 || u[u.length - 1] === top) room += cap - u.length;
    }
    let score: number;
    if (pure) {
      // only move a pure box to merge it into another box of the same color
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

function play(index: number): { result: string; moves: number; time: number; conserved: boolean } {
  const game = new Game(getLevel(index));
  const total = game.boxes.reduce((s, b) => s + b.cubes.length, 0);
  let conserved = true;
  let cooldown = 0;
  while (game.status === 'playing' && game.time < MAX_TIME) {
    cooldown -= DT;
    if (cooldown <= 0) {
      const j = choose(game);
      if (j >= 0) {
        game.dump(j);
        cooldown = 0.5;
      }
    }
    game.step(DT);
    game.drainEvents();
    const now = game.boxes.reduce((s, b) => s + b.cubes.length, 0) + game.track.length + game.movers.filter((m) => m.kind === 'out').length;
    if (now !== total) conserved = false;
  }
  return { result: game.status === 'playing' ? 'timeout' : game.status, moves: game.moves, time: game.time, conserved };
}

let wins = 0;
let leaks = 0;
const total = LEVEL_COUNT + 6;
for (let i = 0; i < total; i++) {
  const r = play(i);
  if (r.result === 'won') wins++;
  if (!r.conserved) leaks++;
  console.log(`${String(i + 1).padStart(2)}  ${getLevel(i).name.padEnd(12)} ${r.result.padEnd(8)} taps=${r.moves} t=${r.time.toFixed(1)}s${r.conserved ? '' : '  CUBE COUNT CHANGED!'}`);
}
console.log(`\nbot won ${wins}/${total}; cube-count violations: ${leaks}`);
