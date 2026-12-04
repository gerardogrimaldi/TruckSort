// Headless balance check: a simple greedy bot plays each level.
// Run: npm run sim
import { Game } from '../src/core/game.ts';
import { getLevel, LEVEL_COUNT } from '../src/core/levels.ts';

const DT = 1 / 60;
const MAX_TIME = 600;

function play(index: number): { result: string; moves: number; time: number } {
  const game = new Game(getLevel(index));
  let idle = 0;
  while (game.status === 'playing' && game.time < MAX_TIME) {
    if (game.buffer.length === 0) {
      const active = new Set(game.goals.map((c) => c[0]?.color).filter((c) => c !== undefined));
      let best = -1;
      let bestScore = -Infinity;
      for (let c = 0; c < game.sources.length; c++) {
        if (!game.canTap(c)) continue;
        const crate = game.sources[c][0];
        const score = crate.filter((m) => active.has(m)).length;
        if (score > bestScore) {
          bestScore = score;
          best = c;
        }
      }
      const roomy = game.freeSlots() >= 3 + 4;
      const stuck = idle > 1 / game.level.speed;
      if (best >= 0 && (roomy || stuck)) {
        game.tap(best);
        idle = 0;
      }
    }
    const before = game.freeSlots();
    game.step(DT);
    idle = game.freeSlots() > before ? 0 : idle + DT;
    game.drainEvents();
  }
  return { result: game.status === 'playing' ? 'timeout' : game.status, moves: game.moves, time: game.time };
}

let wins = 0;
const total = LEVEL_COUNT + 6;
for (let i = 0; i < total; i++) {
  const r = play(i);
  if (r.result === 'won') wins++;
  console.log(`${String(i + 1).padStart(2)}  ${getLevel(i).name.padEnd(14)} ${r.result.padEnd(8)} moves=${r.moves} t=${r.time.toFixed(1)}s`);
}
console.log(`\nbot won ${wins}/${total}`);
