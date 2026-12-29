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
| Atmosphere | Mineralizer: turns greenhouse gases into stone; works best near mountains | Energy, metal | Air Chemistry: after Geothermal Power | Solar Panels make more | Haze clears |
| Temperature | Thermal Siphon: draws out stored heat and beams it off the planet | Energy, water | Planetary Climate: after Climate Engineering | Heatwaves and cold snaps get milder | Calmer weather; a faint shimmer at night |
| Water | Lake Restorer, beside a lake: binds the nutrients that feed algae, and brings oxygen back | Energy, metal | Water Treatment: after Dense Storage | Water Generators make more | Lakes go from toxic bloom to clear |
| Biomass | Seeder: fungi first, then moss, grasses and trees | Biomass, water | Native Ecology: needs the other three parts at 25% | Plants hold the slime back | Green spreads over the land |

**The idea behind it:** the planet holds too much energy, and extreme weather is only the symptom. Restoring it means geoengineering on the scale of a planet: the principles are real, the scale and speed are science fiction.

- **Treat the cause, not just the heat:** Temperature can be at most 20 points ahead of Atmosphere. (Cool a planet but leave the gases, and the heat comes back.) The rig's card says why it has stopped.
- **Tipping points in reverse:** recovery starts slowly, then the planet helps itself: x1.5 from an Index of 50%, x2 from 75%. The last stretch should feel like a payoff.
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
- **Length:** about 20 real hours of play for the first planet: 1,200 real minutes, 240 spins (1,200 hours, or 50 Earth days, in the story). Always say real hours and spins.
- **The four methods, and the two rules** (treat the cause; tipping points in reverse), as above.
- **Waves:** slime surges on this planet; other enemies later.

## To decide

- **Names of the rigs:** Mineralizer, Thermal Siphon, Lake Restorer and Seeder are working names.
- **What each part gives back:** do the four fit?

## The science it's inspired by

- Waste heat from growing industry can overheat a planet: https://arxiv.org/abs/2409.06737
- Climate tipping points, and how one can set off others: https://doi.org/10.1126/science.abn7950
- Crushed rock that takes up carbon dioxide: https://pubmed.ncbi.nlm.nih.gov/32641817/
- Heat coming back when cooling stops ("termination shock"), and why that risk may be overstated: https://carbonbrief.org/solar-geoengineering-risk-termination-shock-overplayed-study
- Binding phosphorus against algae blooms: https://pmc.ncbi.nlm.nih.gov/articles/PMC8705183
- Fungi that clean up pollutants: https://link.springer.com/article/10.1186/s12302-026-01365-0

(Read as summaries, not in full: check a paper before quoting numbers from it in the game.)
