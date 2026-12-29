# Roadmap: a planet that can be restored

Draft, 2026-12-28. Nothing here is built. **Numbers are first suggestions** unless listed under Decided, and each milestone waits for the user's go-ahead.

**The goal:** one complete planet. A new player lands on Plasmodia, restores it to 100%, sees it recover, and leaves for another planet. Until that works, everything else is second.

## Where the pitch stands

| From the pitch | Now |
|---|---|
| Extract resources, automate | Built: 4 resources, 13 buildings, upgrades, research, chips, Telemetry |
| Survive hazards | Built: slime, heatwaves and cold snaps, upkeep |
| Defend the base | Partly: laser, defending drones, sealing vents. No waves |
| **Restore the planet (Recovery Index)** | **Not started** |
| **100% opens the next planet** | **Not started** |

What's missing is the goal itself. It also answers an open question in `docs/design.md`: what resources are for once there's nothing left to buy.

## How recovery works

The Recovery Index is the average of four parts, each from 0 to 100%. Each part has one new building (a rig) that turns resources into recovery, has its own research, and gives something back early, so restoring the planet also helps the player:

| Part | Rig (working name) | Uses up | Research, and what it needs | As it rises | What you see |
|---|---|---|---|---|---|
| Atmosphere | Air Scrubber | Energy, metal | Air Chemistry: after Geothermal Power | Solar Panels make more | Haze clears |
| Temperature | Heat Exchanger | Energy, water | Planetary Climate: after Climate Engineering | Heatwaves and cold snaps get milder | Calmer weather |
| Water | Water Purifier, beside a lake | Energy, metal | Water Treatment: after Dense Storage | Water Generators make more | Lakes turn from murky to clear |
| Biomass | Seeder | Biomass, water | Native Ecology: needs the other three parts at 25% | Plants hold the slime back | Green spreads over the land |

- **Never lost:** recovery doesn't go down, whatever happens to the station.
- **Rigs follow today's rules:** upkeep, tiers, slime, needing to be near the base. Nothing new to learn.
- **Biomass comes last on purpose:** life returns once air, water and temperature allow it.

## Milestones on the way to 100%

| Index | Opens | The planet's answer |
|---|---|---|
| 25% | Native Ecology is within reach; rigs up to tier 4 | First slime surge |
| 50% | Rigs up to tier 7 | A stronger surge |
| 75% | Rigs up to tier 10 | The strongest surge |
| 100% | The planet is stable: the next one opens | Slime no longer spreads |

**Surges are this planet's waves:** announced in advance, vents grow faster for a while. That meets "survive waves" with what exists. New kinds of enemies wait for the next planet.

## Steps

Each ends with something to play.

1. **Recovery that lasts.** Ending an expedition stays on the same planet (today it makes a new one, which would erase recovery). The Recovery Index on screen and in saves. One rig: Atmosphere, with its research and its bonus to Solar Panels.
   *Done when:* the Index rises, and survives both losing the Command Center and ending an expedition.
2. **All four parts.** The other three rigs and what each gives back, with simple visuals.
   *Done when:* all four can reach 100%, and the planet looks different from orbit.
3. **Milestones and surges.** The table above.
   *Done when:* 25, 50 and 75% each feel like an event.
4. **The ending.** 100%: a moment to enjoy it, the program's statistics, and leaving for a new planet. At first that's a new map with different settings; what's learned comes along.
   *Done when:* a second planet can be started, and only by finishing the first.
5. **Play it through.** Simulated players for the timing, the user for the feel. Fix only the three worst problems.
   *Done when:* the user has restored a planet without using test tools.

**Then the first planet is done.** After it: a second planet with its own hazard, more to find in wrecks, offline progress, planet codes and save cards.

## Staying on track

- **One question for each new idea:** does the current step need it? If not, it goes in the journal, and nothing is lost.
- **Simple first:** placeholder art and existing sounds are fine until step 5.
- **Polish between steps, not during:** after each step, one session for whatever feels most worth improving.
- **Fix now anyway:** bugs that lose progress, or that stop play.
- **Speed:** only when it's measurably slow on the iPhone 13.

## Decided (2026-12-28)

- **Ending an expedition** stays on the same planet, with a new Command Center.
- **Length:** about 20 hours of play for the first planet.
- **Waves:** slime surges on this planet; other enemies later.

## To decide

- **Temperature's rig:** what it is and how it works. "Heat Exchanger" is too ordinary for calming a whole planet's weather quickly: it needs a more science fiction explanation (being discussed).
- **What each part gives back:** do the four fit?
