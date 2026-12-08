# Difficulty

Levels are endless and generated from their number (`src/core/levels.ts`). Check the curve with `npm run sim -- 50`.

## Sets of 10

- Level N belongs to set ⌊N/10⌋. Each set starts harder than the previous one (base +3.5 per set, capped).
- Inside a set the difficulty moves in waves: `0, 2, 3, 1, 4, 2, 5` for levels 1–7 (1 and 2-point dips are
  breathers), then three "make you think" levels — harder, never crazy:
  - **8 · Hidden cargo** — most trucks covered, deep
  - **9 · Tight belt** — two slots less room, a bit faster
  - **10 · Final** — one more truck, tight, many covered

## What difficulty controls (each with seeded randomness)

| Lever | Range | Notes |
|---|---|---|
| Trucks / colors | 3 → 8 | ±1 jitter per level |
| Belt (slots) | 4 → 10 | `2.5 + 0.6·colors + slack`, slack shrinks with difficulty |
| Speed | 320 → 540 px/s | |
| Empty trucks | 0–1 | sometimes on breather levels from set 2 |
| Hidden cargo | share of trucks covered 15% → 100%; each covered truck hides 1–3 blocks | none in levels 1–4 |

The front color of a truck is always visible; a covered block shows when the block in front of it leaves.

## Always winnable

`getLevel` lets the greedy bot (`src/core/bot.ts`) play each candidate. If it can't win, another seed is
tried; after 8 failures the belt gets one more slot. The bot can see covered blocks, so a win proves the level
is solvable, not that it is easy.

## Next mechanics (proposed, to raise the ceiling after set 4)

Locked trucks, big/small trucks (3 or 5 blocks), twin colors, tap limit with stars on special levels,
frozen blocks, turbo belt.
