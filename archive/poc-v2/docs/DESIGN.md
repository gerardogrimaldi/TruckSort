# Ringflow — Game Design (working title)

## Pitch
Marbles ride a looping rail. Tap crates to pour marbles onto the ring; marbles drop into matching
cups as they pass. Fill every cup before the ring jams.

## Core rules (POC v2 — fast micromanagement)
v1 (crates pouring 3 marbles, 20–30 slot ring, slow) is archived in `archive/poc-v1/`.
Feedback: too slow, too many slots, needs one-at-a-time throwing and micromanagement.

1. **Ring:** short closed rail with few **slots** (10–12) rotating clockwise fast (~2.5–4 s per lap).
2. **Sources:** **tubes** of marbles below the ring. Tap a tube to throw its front marble — **one
   marble per tap**. It enters at the **entry** (bottom center) on the next empty slot. One marble
   can be waiting at a time, so the tap rhythm is the skill.
3. **Cups (goals):** columns of cups above the ring. The front cup of each column sits on a **drop
   point**. A marble passing a drop point falls in if the color matches and the cup has room.
   A full cup clears and the next cup in that column moves up.
4. **Win:** every cup in every column cleared.
5. **Lose ("jam"):** every slot is full and no marble dropped for one full revolution.

Design invariant: per color, marbles in crates == total cup capacity (levels always balance).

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
