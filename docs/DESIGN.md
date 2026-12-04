# TruckSort — Game Design

## Pitch
Boxes inside a conveyor loop hold scrambled colored blocks. Tap a box to dump its top color onto
the loop; blocks ride around and drop into any box whose top color matches. Sort every box into
4 of one color — a sorted box closes its lid. Don't jam the loop.

## History
- v1 (`archive/poc-v1/`): crates poured 3 marbles onto a 20–30 slot ring into cups. Too slow.
- v2 (`archive/poc-v2/`): one marble per tap, 8–12 slots, fast. Disliked: cups outside the loop.
- v3 (`archive/poc-v3/`): empty boxes ride the loop collecting pieces from a grid. Wrong idea —
  user clarified with a screenshot of the reference: pieces start **scrambled inside the boxes**
  and you **sort them through the loop**.

## Core rules (POC 4 — every mini cube is its own piece)
1. **Boxes:** stacked inside the loop; 4 compartments each (left = front/bottom, right = back/top).
   Each compartment holds one block = **12 mini cubes**. Boxes start full and scrambled.
2. **Dump:** tap a box → its top color run is sent out **cube by cube** through the open back
   (as many cubes as the track can take). Each cube walks along its row to the back, then steps
   onto the belt.
3. **Track:** the loop is a belt that can't be skipped. Capacity is counted in cubes
   (`slots × 12`, shown as `loop x/y` in blocks).
4. **Every cube is independent:** each cube passing a box's open back drops in if that box has room
   and its top cube color matches (or it's empty), then walks along the row to its cell. One block's
   cubes can split between boxes. A cube must ride a full lap before returning to its own box.
5. **Sorted:** a box with 48 cubes (4×12) of one color closes its lid.
6. **Win:** all boxes sorted, track empty. **Lose ("jam"):** track full and nothing drops for a lap.

## Level layouts (generator — `src/core/layoutgen.ts`)
Each level gets its own track + truck arrangement, seeded by the level so it never changes:
- **Track shapes:** rounded rectangle; L/U/T outlines (rectangle with 1–2 notches, traced);
  closed serpentine (zigzag + return spine); open line that leaves one screen edge and re-enters
  from another (any edge pair, hidden tunnel in between); wrapping serpentine.
- **Trucks:** parked beside the belt at any rotation, inside or outside, on straights or bends,
  always with the open back facing the belt; never overlapping the belt, each other or the edge.
- If a shape can't fit all trucks, the generator tries another one (up to 400 attempts).
- Belt speed is in px/s, so long and short tracks move at the same visual speed.
- `?level=N` in the URL jumps to a level (for testing layouts).

Strategy: dump runs that already have a home; uncover colors that are riding the loop;
emptying a box creates a free container.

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
