// Headless balance check: a simple greedy bot plays each level.
// Run: npm run sim
import { Game } from '../src/core/game.ts';
import { getLevel, LEVEL_COUNT } from '../src/core/levels.ts';

const DT = 1 / 60;
const MAX_TIME = 600;

function play(index: number): { result: string; moves: number; time: number } {
  const game = new Game(getLevel(index));
  while (game.status === 'playing' && game.time < MAX_TIME) {
    // send the box whose color has the most grabbable pieces, avoiding duplicates already on the loop
    const exposed = [...game.exposed()].map((c) => game.grid[c]);
    const onLoop = game.slots.filter((s) => s && s.closing === null).map((s) => s!.color);
    let best = -1;
    let bestScore = -Infinity;
    for (let c = 0; c < game.queues.length; c++) {
      if (!game.canSend(c)) continue;
      const color = game.queues[c][0];
      const score = exposed.filter((e) => e === color).length - onLoop.filter((x) => x === color).length * 2;
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    const free = game.slots.length - game.usedSlots();
    if (best >= 0 && (bestScore > 0 || free >= 2 || onLoop.length === 0)) game.send(best);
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
  console.log(`${String(i + 1).padStart(2)}  ${getLevel(i).name.padEnd(14)} ${r.result.padEnd(8)} boxes=${r.moves} t=${r.time.toFixed(1)}s`);
}
console.log(`\nbot won ${wins}/${total}`);
