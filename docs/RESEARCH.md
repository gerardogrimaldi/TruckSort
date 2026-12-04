# Research: reference game ("Loop Sort")

Date: 2026-12-04

## Reference
- **Loop Sort** — developed by Garawell Games, published by VOODOO (Android / iOS / Windows).
- Google Play: https://play.google.com/store/apps/details?id=com.Garawell.LoopSort&hl=en
- App Store: https://apps.apple.com/hn/app/loop-sort/id6751101794?l=en-GB
- Gameplay video: https://www.youtube.com/watch?v=E585-xLJrN4
- Store summary (APKPure): https://apkpure.com/loop-sort/com.Garawell.LoopSort

> Note: the store page and video could not be fully read by automated tools, so these findings
> come from store listings/summaries. Watch the video yourself to confirm details.

## What it does (findings)
- **Theme:** trucks carrying colored cubes.
- **Input:** tap a truck → its cubes are released onto a **conveyor belt**.
- **Goal:** cubes get sorted/matched by color; clear the colored lines to finish the level.
- **Fail state (implied):** the board/belt fills up and nothing can move.
- **Tension:** the conveyor moves at a steady rhythm; every tap commits cubes, so the **order of taps**
  is the puzzle. "Read the board before tapping."
- **Obstacles:** Hidden Blocks, Curtains (lift when a required color is sorted), Ice Blocks,
  Barriers (cubes can enter but not leave).
- **Helpers / boosters:** optional helpers for crowded moments (details unknown).
- **Progression:** early levels teach basics; later add tighter space, more colors, trickier orders.
- **Business:** free, ads between levels, single-player, offline.

## What we take (the genre-level idea — not protected)
- "Release colored pieces onto a looping belt; they auto-sort into matching targets; don't let the
  belt jam." This is a mechanic/genre, like match-3 or ball-sort.

## What we do NOT take
- Name, logo, trucks/cubes theme, art style, UI layout, sounds, specific levels, specific obstacle
  names/visuals. TruckSort uses its own theme, art, levels and expanded mechanics (see DESIGN.md).
