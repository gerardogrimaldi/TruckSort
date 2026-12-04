// Headless balance check: a simple greedy bot plays each level.
// Run: npm run sim
import { Game } from '../src/core/game.ts';
import { getLevel, LEVEL_COUNT } from '../src/core/levels.ts';

const DT = 1 / 60;
const MAX_TIME = 300;

function choose(game: Game): number {
  const free = game.freeCapacity();
  if (free <= 0 || game.pending.length > 0) return -1;
  let best = -1;
  let bestScore = 0;
  for (let j = 0; j < game.boxes.length; j++) {
    if (!game.canDump(j)) continue;
    const units = game.boxes[j].units;
    const top = units[units.length - 1];
    const run = game.topRun(j);
    if (units.every((c) => c === units[0])) {
      // pure box: only dump it to merge into another same-color box, or to free an empty box
      // for blocks on the loop that have nowhere to go
      const merge = game.boxes.some((b, k) => k !== j && game.isOpen(k) && b.units.length > 0 &&
        b.units[b.units.length - 1] === top && b.units.length + run <= game.level.capacity);
      const homeless = game.slots.some((s) => s && !game.boxes.some((_, k) => game.accepts(k, s)));
      const score = merge ? 12 : homeless && run <= free ? 4 : 0;
      if (score > bestScore) {
        bestScore = score;
        best = j;
      }
      continue;
    }
    // is there another open box whose top matches (or is empty) with room?
    let home = false;
    for (let k = 0; k < game.boxes.length; k++) {
      if (k === j || !game.isOpen(k)) continue;
      const u = game.boxes[k].units;
      if (u.length < game.level.capacity && (u.length === 0 || u[u.length - 1] === top)) home = true;
    }
    let score = home ? 10 + run : run <= free - 1 ? 1 + run / 4 : run <= free ? 0.5 : 0;
    if (score > 0) {
      if (run === units.length) score += 3; // empties the box: new space
      // uncovers a color that is already riding the loop → it can come home
      const under = units[units.length - run - 1];
      if (under !== undefined && game.slots.some((s) => s && s.color === under)) score += 5;
    }
    if (score > bestScore) {
      bestScore = score;
      best = j;
    }
  }
  return best;
}

function play(index: number): { result: string; moves: number; time: number } {
  const game = new Game(getLevel(index));
  let cooldown = 0;
  while (game.status === 'playing' && game.time < MAX_TIME) {
    cooldown -= DT;
    if (cooldown <= 0) {
      const j = choose(game);
      if (j >= 0) {
        game.dump(j);
        cooldown = 0.4;
      }
    }
    game.step(DT);
    game.drainEvents();
  }
  return { result: game.status === 'playing' ? 'timeout' : game.status, moves: game.moves, time: game.time };
}

let wins = 0;
const total = LEVEL_COUNT + 6;
for (let i = 0; i < total; i++) {
  const r = play(i);
  if (r.result === 'won') wins++;
  console.log(`${String(i + 1).padStart(2)}  ${getLevel(i).name.padEnd(12)} ${r.result.padEnd(8)} taps=${r.moves} t=${r.time.toFixed(1)}s`);
}
console.log(`\nbot won ${wins}/${total}`);
