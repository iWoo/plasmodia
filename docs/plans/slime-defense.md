# Defense against the slime: plan

Agreed in outline by the user (2026-12-28): learning by burning, Telemetry and chips, all three, plus drones that can defend.
**All numbers are first suggestions.** Each step waits for the user's go-ahead. The tools are adapted from what the expedition already has: science first, not the military. Principle: hard at first, solved by unlocking things, never all at once.

Each system has its own job:
- **Telemetry is the machine:** how fast the laser fires (built), how far it reaches (new).
- **Resonance is the knowledge:** what a shot costs and what it can do. Earned by burning slime, kept for good.
- **Chips are the specialty:** they take up slots, so choosing them means going without others.

## Resonance (French: Résonance)
Sectors of slime burned, by anything, in all expeditions together. Kept per lifeform: a new enemy starts at 0.

| Burned | Energy a shot | Also |
|---|---|---|
| 0 | 1,000 | |
| 25 | 800 | |
| 100 | 600 | 1 shot in 4 burns a second sector |
| 300 | 450 | the Sentinel chip can be researched (with the expeditions below); the Command Center's first chip slot |
| 800 | 300 | burns slime off overgrown buildings; the Command Center's second slot |
| 2,000 | 200 | |

- **Losing teaches too** (confirmed 2026-12-28): a Command Center lost to slime counts as 15 burned, for the first 5 losses (the first numbers are suggestions). Works without owning the laser.
- Shown on the Command Center's card ("Slime resonance 2 · 140/300"); each milestone is announced.

## Telemetry: Targeting
Built (2026-12-28). A spoke of its own (French: Ciblage): the laser's range, 5 sectors, then 6, 7, 8 and 9. Costs 6, 16, 36, 75. Needs the Laser's first level.
Its fifth and last upgrade makes **sealing vents** possible: 120 Telemetry, and 800 slime sectors burned in all.

## Sealing vents
Built (2026-12-28; the user chose the end of Targeting). In the story the shots resonate the ground itself until it collapses over the vent.
- 10 shots on a vent seal it for good. Hits stay counted on it (a small bar below it), in saves too. New vents still appear as before.
- What had grown from it stays and can be burned, but doesn't grow any more.
- The laser and the drones: a vent in range comes first, unless slime is within 3 sectors of a building (`drones.defend.sealBefore`).
- Mostly the job of Salvagers' drones: ordinary vents are at least 20 sectors from the first landing site, and the laser reaches 9 at most.

## Chips
- Built (2026-12-28): Sentinel and Capacitor. They fit only Salvagers.
- **Sentinel** (the Salvagers' own, one at most): each Salvager gets a switch on its card, Salvage or Defend.
  - Defending drones fly to the slime nearest any building in their range, fire once, and fly home to recharge. A shot costs what the laser's does.
  - They bring no metal meanwhile, and wait at home when there's no slime: the choice has a price. (Switching by themselves could be a later unlock.)
  - About 7 shots a minute for one Salvager at 5 sectors, 4 at 10 (from today's flight times). The laser: 4 at its first level, 12 at its last.
  - **Not early:** needs 300 burned and 3 finished expeditions that lasted at least one spin each.
- **Capacitor** (a normal chip, for anything that flies or works by itself: today the Salvagers): +1 shot a sortie each. Drones also fly 15% faster, so it's useful before Sentinel. Later drones and tools use it too.
- **Wide Beam** (the Command Center's): burns up to 3 sectors side by side, but fires half as often.

Chips work on every building of a type, as today; only the Salvage or Defend switch is set building by building.

## Steps
1. **Resonance. Built (2026-12-28),** not played yet: counting, cheaper shots, the second sector, data from losses, the card, the announcements, saving.
2. **Targeting** in Telemetry. **Built,** with sealing vents as its last upgrade.
3. **Capacitor, Sentinel** and the drones' Defend mode, with the expedition count. **Built.**
4. **The Command Center's side of the Cortex,** and Wide Beam. (With the Research Laboratory and Climate Regulator planned in `cortex.md`, that makes nine sides, not eight.)
5. **Rescuing overgrown buildings** (Resonance).
