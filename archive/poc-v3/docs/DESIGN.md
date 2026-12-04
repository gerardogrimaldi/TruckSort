# Ringflow — Game Design (working title)

## Pitch
Boxes ride a loop around a board of colored pieces. Send empty boxes onto the loop one at a time;
each box grabs pieces of its color as it passes, closes when it holds 4, and leaves. Clear the
board before the loop jams.

## History
- v1 (`archive/poc-v1/`): crates poured 3 marbles onto a 20–30 slot ring into cups. Too slow.
- v2 (`archive/poc-v2/`): one marble per tap, 8–12 slots, fast. Feedback: dislikes marbles going to
  cups outside the loop — wants the **sorting to happen on the loop**, with containers of 4.

## Core rules (POC v3 — boxes ride the loop)
1. **Board:** an N×N grid (4–6) of colored pieces inside the loop.
2. **Lanes:** every row and column faces the loop on both ends (4·N lanes). A box crossing a lane
   can grab the **first piece** in that line (closest to the loop) if it matches its color —
   so outer pieces must be cleared to dig into the middle.
3. **Boxes:** columns of empty boxes below the loop. Tap a column to send its front box — **one at a
   time**; it enters at the bottom center on the next free slot.
4. **Loop:** few slots (3–5) = max boxes on the loop at once. Fast (~3–4.5 s per lap).
5. **Close:** a box with 4 pieces closes its lid and leaves, freeing the slot.
6. **Win:** board empty. **Lose ("jam"):** all slots hold open boxes and none grabs a piece for a
   full lap.

Design invariant: per color, pieces == 4 × boxes (levels always balance).
Strategy: send boxes whose color is exposed now; don't fill the loop with colors that are buried.

## Expansion ideas (our own twist — pick after POC playtests)
- **Multiple rings + switches:** two rings joined by a junction the player can flip.
- **Reverse lever:** tap the ring to reverse direction (limited uses) — timing skill.
- **Speed control:** hold to slow the ring briefly (meter-based).
- **Special marbles:** rainbow (wild), bomb (clears neighbors), heavy (takes 2 cup spaces), split.
- **Cup modifiers:** locked cups (open after X clears), mystery cups (color revealed when front),
  multi-color cups (accept 2 colors in sequence).
- **Crate modifiers:** hidden crates (colors shown as "?"), chained crates (tap two at once),
  frozen crates (thaw after N drops).
- **Ring modifiers:** dead slots, one-way gates, tunnels where marbles are hidden.
- **Combos:** clearing cups in quick succession builds a multiplier → stars/coins.
- **Modes:** daily puzzle (seeded), endless (generated), timed rush.
- **Accessibility:** symbol on each color (colorblind), haptics, reduced motion.

## Feel targets
- Satisfying drop arcs, cup "pop" on clear, belt hum that speeds with tension, haptic ticks.
- Clear danger readout: free-slot counter turns red as the ring fills.
