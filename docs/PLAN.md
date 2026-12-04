# TruckSort — Technical Plan

## Stack
| Layer | Choice | Why |
|---|---|---|
| Language | TypeScript | Safety as the game grows |
| Build/dev | Vite | Fast dev server, static build deploys anywhere |
| Rendering | Canvas 2D (POC) → PixiJS v8 when we need sprites/particles | Keep POC dependency-free |
| Game logic | Pure TS in `src/core` (no DOM) | Testable; reused by solver/generator; deterministic |
| Levels | TS/JSON data + seeded generator | Easy authoring, endless mode |
| Mobile | Capacitor (iOS + Android) | Wraps the same web build, no rewrite |
| Saves | localStorage → Capacitor Preferences on mobile | |

## Layout
```
trucksort/
  docs/          research, design, plan
  src/core/      rules: types, game state machine, levels, rng (no DOM)
  src/render/    canvas renderer, track geometry, effects
  src/main.ts    loop, input, scaling, progress
  tools/sim.ts   headless bot that plays every level (balance check)
```

## Milestones
1. **POC** ✅ — shapes only, ring + crates + cups, win/lose, 8 levels + endless generator, bot sim.
2. **Feel** — easing, particles, sound, haptics hook, danger feedback.
3. **Content** — level editor/JSON, 30 hand-tuned levels, introduce 1 mechanic per ~5 levels.
4. **Meta** — level select, stars, boosters (undo, extra slots, shuffle), settings.
5. **Solver/generator** — exhaustive/greedy solver to rate difficulty and reject unsolvable levels.
6. **Web release** — PWA, deploy (Netlify / Vercel / GitHub Pages).
7. **Mobile** — `npx cap add android|ios`, safe areas, haptics, store assets, optional ads/IAP.

## Mobile-readiness rules (follow from day one)
- Portrait logical resolution (420×840) scaled to fit; all input via pointer events.
- No hover-only UI; tap targets ≥ 44px.
- Game logic never touches the DOM; rendering is swappable.
