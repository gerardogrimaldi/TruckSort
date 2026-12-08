// Headless balance check: shows the settings the generator picked for each level and how the bot did.
// Run: npm run sim            (first 30 levels)
//      npm run sim -- 60      (first 60)
import { playLevel } from '../src/core/bot.ts';
import { getLevel, levelInfo } from '../src/core/levels.ts';

declare const process: { argv: string[] };
const count = Number(process.argv[2] ?? 30);
let wins = 0;
let leaks = 0;
const t0 = Date.now();
for (let i = 0; i < count; i++) {
  const g0 = Date.now();
  const level = getLevel(i);
  const genMs = Date.now() - g0;
  const info = levelInfo(i);
  const r = playLevel(level);
  if (r.result === 'won') wins++;
  if (!r.conserved) leaks++;
  const trucks = level.boxes.length;
  const covered = level.hiddenBlocks?.filter((h) => h > 0) ?? [];
  const hid = covered.length ? `${covered.length}/${trucks} covered (${covered.join(',')})` : 'none';
  if (info.pos === 0) console.log(`--- set ${info.set + 1} ---`);
  console.log(
    `${String(i + 1).padStart(3)} ${level.name.padEnd(24)} d=${info.difficulty.toFixed(1).padStart(4)} ` +
      `trucks=${trucks} belt=${String(level.slots).padStart(2)} speed=${level.speed} hidden=${hid.padEnd(22)} ` +
      `| bot ${r.result} taps=${r.moves} t=${r.time.toFixed(0)}s gen=${genMs}ms${r.conserved ? '' : ' CUBE COUNT CHANGED!'}`
  );
}
console.log(`\nbot won ${wins}/${count}; cube-count violations: ${leaks}; total ${((Date.now() - t0) / 1000).toFixed(1)}s`);
