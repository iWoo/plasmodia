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
| 300 | 450 | the Sentinel chip can be researched (with the expeditions below) |
| 800 | 300 | vents can be sealed (with Telemetry, below) |
| 2,000 | 200 | |

- **Losing teaches too** (confirmed 2026-12-28): a Command Center lost to slime counts as 15 burned, for the first 5 losses (the first numbers are suggestions). Works without owning the laser.
- Shown on the Command Center's window ("Slime resonance 2 · 140/300"); each milestone is announced.

## Telemetry: Targeting
**Since 2027-01-01 part of the Laser's own line** (six upgrades: reach, speed, and sealing last). What follows is how it was.
Built (2026-12-28). A spoke of its own (French: Ciblage): the laser's range, 5 sectors, then 6, 7, 8 and 9. Costs 6, 16, 36, 75. Needs the Laser's first level.
Its fifth and last upgrade makes **sealing vents** possible: 120 Telemetry, and 800 slime sectors burned in all.

## Sealing vents
Built (2026-12-28; the user chose the end of Targeting). In the story the shots resonate the ground itself until it collapses over the vent.
- 10 shots on a vent seal it for good. Hits stay counted on it (a small bar below it), in saves too. New vents still appear as before.
- What had grown from it withers (below), unless it touches slime that lives. In the story a vent is only an outlet: there's slime below.
- The laser and the drones: a vent in range comes first, unless slime is within 3 sectors of a building (`drones.defend.sealBefore`).
- Mostly the job of Salvagers' drones: ordinary vents are at least 20 sectors from the first landing site, and the laser reaches 9 at most.

## Cut-off slime withers
Built (2026-12-28; the user's idea, in place of a Wide Beam chip and a Cortex side for the Command Center, both dropped). `wither.ts`, `updateWither` in `world.ts`, `CONFIG.slime.wither`.
- Slime is one network. A part lives while an unbroken path of slime (over the sides of sectors, by any route) leads back to a vent that isn't sealed.
- A cut-off piece stops growing and does no harm, and loses 2 sectors a second from the cut outward. If living slime grows back into it, it recovers. The laser and drones don't waste shots on it.
- It doesn't count for Resonance.
- An overgrown building no living slime touches works again at once, with 25% of its hit points.
- The first time ever, the Command Center logs it as an observation; from then on it's also one of its tips.
- Burning all round a vent kills its patch too. Shots can't be aimed by the player, so that's luck, and welcome. Look again if aiming is ever added.
- **Cold and ice** (the user, 2026-12-28: in the lore, slime slows or halts in ice): it grows slower below 12° and stops at 3° or right beside ice (`slime.cold`); the polar slime starts at least 8 sectors from ice (`cold.slimeFromIce`).
- **The polar slime** is left out: most of it never had a vent.
- **Idea for the polar region** (the user's, for when it can be unlocked): vents at logical source points under the polar slime, perhaps several to a patch, as if it had grown where there was less ice in the past. Then it could wither too, and be sealed. (Ten growing patches start there today: `cold.polarVents`.)

## Stalemates and the laser's switch
Built (2026-12-28; the user's idea, in place of changing the balance). `stalemate.ts`, `CONFIG.stalemate`, `Building.laserOff`.
- **Why:** in simulated play a longer reach (Targeting) made the laser fire almost all the time, about half of all energy or more in the first 20 minutes. Saving up for anything dearer than a shot was hardly possible. Building Solar Panels (only metal) gets out of it.
- **Switch:** pauses the laser, on the Command Center's window. It's the first building switch a player meets, before Sentinel's. The slime warning says when it's paused; a new Command Center starts with it on.
- **Advice:** nothing built, upgraded or researched for 6 minutes, shots at half the energy or more, and storage under half full: an observation, with two ways out. Still so 5 minutes later: it recommends ending the expedition, with what that brings. (Research and chips are kept either way since the same day, so following it is never worse than losing.) Progress takes it back; "Keep going" ends it for this expedition; pausing the laser starts the 6 minutes again.
- Simulated: players who were stuck got it after 10 to 14 minutes, those who kept building never did.
- An automatic energy reserve was simulated too: it hardly changed anything, since slime in the laser's reach is nearly always close to a building.
- Its last line changes from one expedition to the next (`advice.*`), and names the planet's main opponent (`foe.slime`).

## Chips
- Built (2026-12-28): Sentinel and Capacitor. They fit only Salvagers.
- **Sentinel** (the Salvagers' own, one at most): each Salvager gets a switch on its card, Salvage or Defend.
  - Defending drones fly to the slime nearest any building in their range, fire once, and fly home to recharge. A shot costs what the laser's does.
  - They bring no metal meanwhile, and wait at home when there's no slime: the choice has a price. (Switching by themselves could be a later unlock.)
  - About 7 shots a minute for one Salvager at 5 sectors, 4 at 10 (from today's flight times). The laser: 4 at its first level, 12 at its last.
  - **Not early:** needs 300 burned and 3 finished expeditions that lasted at least one spin each.
- **Capacitor** (a normal chip, for anything that flies or works by itself: today the Salvagers): +1 shot a sortie each. Drones also fly 15% faster, so it's useful before Sentinel. Later drones and tools use it too.

Chips work on every building of a type, as today; only the Salvage or Defend switch is set building by building.

## Steps
1. **Resonance. Built (2026-12-28),** not played yet: counting, cheaper shots, the second sector, data from losses, the card, the announcements, saving.
2. **Targeting** in Telemetry. **Built,** with sealing vents as its last upgrade.
3. **Capacitor, Sentinel** and the drones' Defend mode, with the expedition count. **Built.**
4. **Cut-off slime withers,** and overgrown buildings come back. **Built.**
5. **Vents for the polar slime,** when the polar region is next worked on.
