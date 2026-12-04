# Ringflow — Game Design (working title)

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

## Core rules (POC v4 — sort through the loop)
1. **Boxes:** stacked inside the loop; each holds up to 4 blocks (left = bottom, right = top).
   They start full and scrambled (each color has exactly 4 blocks).
2. **Dump:** tap a box → its top run of same-color blocks goes out **immediately** through the
   box's **open back** (right end) straight onto the track at that spot (as many as fit).
3. **Track:** the loop is a belt that can't be skipped. It carries a limited number of blocks
   (5–8, shown as `loop x/y`) — the only free space, like the empty tube in water-sort.
4. **Intake:** a block passing a box's open back drops in if the box has room and its top color
   matches (or it's empty). Blocks only enter/leave through the back, travelling along the box's
   row inside it. A block must ride a full lap before it can return to its own box.
5. **Sorted:** a box holding 4 of one color closes its lid and is done.
6. **Win:** all boxes sorted. **Lose ("jam"):** loop full and nothing drops for a full lap.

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
