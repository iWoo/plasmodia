# The Cortex: plan

The orbiter's column for fitting chips, which replaced the Chips window. Design: `previews/chip-rack/`. Each step waits for the user's go-ahead.

## Chosen by the user (2026-12-27)
- Chip design: **Molecules**, with Icons and Curves to choose from in Options. All slots grey; only the chips are coloured.
- Eight sides, 4 rows (about 20 slots a building). Turning takes 0.3 s, overshoot 14% of a side.
- The same chip twice: **adds up**.
- Sounds: side going past, Glass bead 0.75; snapping into place, Clunk and latch 0.1; fitting, Synapse 0.8; removing, Synapse, fading 0.8. Background: Thinking 0.3. Music: heard Through the hull (the page's pads were a stand-in: the game plays its own track, muffled). Recipes: `previews/chip-rack/sounds.js`.

## What "adds up" does to the numbers
Built in step 2 (`chipSum`, `upkeepSaved`, `chipOutput` in `world.ts`), with both suggestions below. Before, each kind counted once.
- **Upkeep goes below zero.** Efficient is −30%, so four make −120%: buildings would be paid to run. It needs a floor. Suggested: chips can take off 75% at most.
- **Output penalties** (Armoured −20%, Efficient −10%): suggested to multiply (two Armoured: 0.8 × 0.8 = 64%), so output never reaches zero.
- **Output:** today's best is ×1.72 (one Cluster with 4 neighbours, one fully learned Learning). Adding up, with the 3 slots that can open today: ×2.2 (three Learning). With 20 slots: up to ×9 (20 Learning), worth more than 4 building tiers (×1.6 each).
- **The brake that's already there:** each further chip of a kind costs 1.5 times the last (`researchCostGrowth`), counted over all buildings. From 800, the 5th costs about 4,000, the 10th 31,000, the 20th 1.8 million.
- **Learning:** every Learning chip would learn at the same time, each on its own.
- **Insulated and Heat Shield** became **Cryophile** and **Thermophile**: more output in the cold or the heat, and no protection, so Climate Regulators are needed. They add up too. To be revisited: journal note 10.

## Steps
1. **Chip pictures. Done (2026-12-27).** Image files in `public/assets/chips/`: Molecules, or Icons or Curves (Options → Chip pictures). No rules changed.
2. **Adding up. Done (2026-12-27).** With the 75% limit on upkeep saved, and penalties that multiply.
3. **The Cortex replaces the Chips window. Built (2026-12-27),** with the six buildings that take chips today and their 5 slots each. Tested in the game (computer, iPhone 13 size upright and sideways): fitting, sounds, muffled music and the save. Its speed on a real iPhone isn't measured yet. On a phone held sideways, the store is one column right beside the slots: up and down scrolls it, pulling toward the slots drags a chip (the user's idea).
4. **Eight sides and about 20 slots.** After the orbiter's rooms (the user, 2026-12-28). Slots show **a row at a time**: the row being worked on, plus the next one dimmed, up to 4 rows. Needs the decisions below.

## To decide before step 4
- **The two new buildings.** On the page they're the Research Laboratory and the Climate Regulator. Neither makes resources, so "output" must mean something else there: faster research, and less energy for the regulator.
- **How the other slots open.** Today the 2nd opens at tier 5 and the 3rd at 100,000 resources made; nothing opens the 4th and 5th. The special shapes open with achievements.
- **The special chips** (Fusion Core, Field Lens, Overclock Crystal, Twin Processor): names, effects, and how they're found.

## The orbiter's rooms (before step 4; not built yet)
The Cortex is a place aboard the orbiter, so it should be reached there, not as a window over the planet. First the preview page `previews/orbiter-rooms/`: the user picks how moving between rooms looks and sounds.
- **Wanted by the user (2026-12-27):** switch between Telemetry (the upgrades) and the Cortex like rooms of the ship. "Install or modify chips" is a shortcut up to far orbit and in. Tapping the Command Center selects it and opens a panel with a button for each room, then tips, and maybe statistics later. The Research Lab still makes the chips.
- **Suggested, not confirmed yet:** closing goes back to where the shortcut was used; the Cortex can also be used between expeditions; C and a new slot's announcement go up as well.
- **Later:** an engine room (journal note 15).
