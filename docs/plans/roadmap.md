# Roadmap: a planet that can be restored

Draft, 2026-12-28. Step 1 is built. **Numbers are first suggestions** unless listed under Decided, and each milestone waits for the user's go-ahead.

**The goal:** one complete planet. A new player lands on Plasmodia, restores it to 100%, sees it recover, and leaves for another planet. Until that works, everything else is second.

## Where the pitch stands

| From the pitch | Now |
|---|---|
| Extract resources, automate | Built: 4 resources, 13 buildings, upgrades, research, chips, Telemetry |
| Survive hazards | Built: slime, heatwaves and cold snaps, upkeep |
| Defend the base | Partly: laser, defending drones, sealing vents. No waves |
| **Restore the planet (Recovery Index)** | **Started:** Atmosphere only (step 1) |
| **100% opens the next planet** | **Not started** |

What's missing is the goal itself. It also answers an open question in `docs/design.md`: what resources are for once there's nothing left to buy.

## How recovery works

The Recovery Index is the average of four parts, each from 0 to 100%. Each part has one new building (a rig) that turns resources into recovery, has its own research, and gives something back early, so restoring the planet also helps the player:

| Part | Rig (working name) | Uses up | Research, and what it needs | As it rises | What you see |
|---|---|---|---|---|---|
| Atmosphere | Air Scrubber: filters greenhouse gases and pollutants out of the air | Energy, metal | Air Chemistry: after Geothermal Power | Solar Panels make more | Haze clears |
| Temperature | Thermal Siphon: draws out stored heat and beams it off the planet | Energy, water | Planetary Climate: after Climate Engineering | Heatwaves and cold snaps get milder | Calmer weather; a faint shimmer at night |
| Water | Lake Restorer, beside a lake: binds the nutrients that feed algae, and brings oxygen back | Energy, metal | Water Treatment: after Dense Storage | Water Generators make more | Lakes go from toxic bloom to clear |
| Biomass | Seeder: fungi first, then moss, grasses and trees | Biomass, water | Native Ecology: after Water Treatment; nothing grows until the other three parts average 20% | Plants hold the slime back | Green spreads over the land |

**The idea behind it:** the planet holds too much energy, and extreme weather is only the symptom. Restoring it means geoengineering on the scale of a planet: the principles are real, the scale and speed are science fiction.

- **No single answer:** a rig slows down as its part gets ahead of the parts it depends on, and stops if they're neglected. A hundred Air Scrubbers can't restore a dead planet's air by themselves. The rig's card says what's holding it back.
- **The planet helps itself:** each part also rises on its own, a little, then more, as the others recover. Rigs start the work, and the planet finishes it.
- **Fair setbacks:** losing a station, or being away, never costs recovery. The player's own choices can: pushing the planet out of balance costs some progress, never all of it, and the Command Center warns first. (How: to be worked out with step 2.)
- **Rigs follow today's rules:** upkeep, tiers, slime, needing to be near the base. Nothing new to learn.
- **Biomass comes last on purpose:** life returns once air, water and temperature allow it.
- **The Recovery Index** is one number that sums up progress. It doesn't trigger anything by itself.

## Tipping points on the way to 100%

Milestones come from combinations of parts, not from percentages of the Index, so their order depends on how each player goes about it:

| Tipping point | What brings it on | What the planet then does by itself |
|---|---|---|
| The rains return | Atmosphere + Temperature | Water recovers faster |
| First growth | Atmosphere + Water | Moss spreads without Seeders |
| The planet breathes | Biomass + Water | Plants help clean the air |
| The green cools | Widespread Biomass | Temperature steadies, heatwaves fade |
| The loop closes | All four | Recovery runs by itself up to 100% |

- **Each is an event:** announced, with a reward that fits it, and an answer from the slime (a surge) that fits it too: warmer ground opens new territory, new growth is new food. Surges are this planet's waves.
- **Balance matters:** pushing one part far ahead of the others unsettles the planet. For example, heat taken out while the air is still full of gases makes the weather swing harder.
- **Kept readable:** five events, no more. The Command Center always names the nearest one and what's missing.

## Steps

Each ends with something to play.

1. **Recovery that lasts (built).** Ending an expedition stays on the same planet (today it makes a new one, which would erase recovery). The Recovery Index on screen and in saves. One rig: Atmosphere, with its research and its bonus to Solar Panels.
   *Done when:* the Index rises, and survives both losing the Command Center and ending an expedition.
2. **All four parts, linked.** The other three rigs, what each gives back, and the links between the parts from the start: rigs that slow down when they get ahead, and a planet that helps more and more. Simple visuals.
   *Done when:* all four can reach 100% together, none can alone, and the planet looks different from orbit.
3. **Tipping points and surges.** The five events above, the slime's answers, and what goes wrong when one part runs ahead.
   *Done when:* two different ways of playing meet the events in a different order, and each feels like an event.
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
- **The four methods**, linked by feedback loops and tipping points instead of percentages. No single part or rig is enough.
- **Waves:** slime surges on this planet; other enemies later.

## To decide

- **Names of the rigs:** Air Scrubber, Thermal Siphon, Lake Restorer and Seeder are working names.
- **What each part gives back:** do the four fit?

## The science it's inspired by

- Waste heat from growing industry can overheat a planet: https://arxiv.org/abs/2409.06737
- Climate tipping points, and how one can set off others: https://doi.org/10.1126/science.abn7950
- Heat coming back when cooling stops ("termination shock"), and why that risk may be overstated: https://carbonbrief.org/solar-geoengineering-risk-termination-shock-overplayed-study
- Binding phosphorus against algae blooms: https://pmc.ncbi.nlm.nih.gov/articles/PMC8705183
- Fungi that clean up pollutants: https://link.springer.com/article/10.1186/s12302-026-01365-0

(Read as summaries, not in full: check a paper before quoting numbers from it in the game.)
