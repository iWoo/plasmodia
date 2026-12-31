# Roadmap: a planet that can be restored

Draft, 2026-12-28. Step 1 and the first half of step 2 are built. **Numbers are first suggestions** unless listed under Decided, and each milestone waits for the user's go-ahead.

**The goal:** one complete planet. A new player lands on Plasmodia, restores it to 100%, sees it recover, and leaves for another planet. Until that works, everything else is second.

## Where the pitch stands

| From the pitch | Now |
|---|---|
| Extract resources, automate | Built: 4 resources, 13 buildings, upgrades, research, chips, Telemetry |
| Survive hazards | Built: slime, heatwaves and cold snaps, upkeep |
| Defend the base | Partly: laser, defending drones, sealing vents. No waves |
| **Restore the planet (Recovery Index)** | **Started:** Atmosphere, Soil and Water (step 2, first half) |
| **100% opens the next planet** | **Not started** |

What's missing is the goal itself. It also answers an open question in `docs/design.md`: what resources are for once there's nothing left to buy.

## How recovery works

The Recovery Index is the average of five parts (Soil joined the four below in step 2: the Soil Remediator, fungi that use biomass and water, and give Bioreactors a bonus), each from 0 to 100%. Each part has one new building (a rig) that turns resources into recovery, has its own research, and gives something back early, so restoring the planet also helps the player:

| Part | Rig (working name) | Uses up | Research, and what it needs | As it rises | What you see |
|---|---|---|---|---|---|
| Atmosphere | Air Scrubber: filters greenhouse gases and pollutants out of the air | Energy, metal | Air Chemistry: after Geothermal Power | Solar Panels make more | Haze clears |
| Temperature | Thermal Siphon: on the warmest ground, draws out stored heat and beams it off the planet | Energy, water | Planetary Climate: after Climate Engineering | Heatwaves and cold snaps get milder | Calmer weather; a faint shimmer at night |
| Water | Lake Restorer, on the shore of a lake (below): binds the nutrients that feed algae, and brings oxygen back | Energy, metal | Water Treatment: after Dense Storage | Water Generators make more | Lakes go from toxic bloom to clear |
| Biomass | Seeder: its drones drop payloads that burrow and sprout; moss first | Biomass, water | Native Ecology: after Water Treatment; nothing grows until the other three parts average 20% | Plants all but stop the slime | Green spreads over the land |

**The idea behind it:** the planet holds too much energy, and extreme weather is only the symptom. Restoring it means geoengineering on the scale of a planet: the principles are real, the scale and speed are science fiction.

- **No single answer:** a rig slows down as its part gets ahead of the parts it depends on, and stops if they're neglected. A hundred Air Scrubbers can't restore a dead planet's air by themselves. The rig's card says what's holding it back.
- **The planet helps itself:** each part also rises on its own, a little, then more, as the others recover. Rigs start the work, and the planet finishes it.
- **Fair setbacks:** losing a station, or being away, never costs recovery. The player's own choices can: pushing the planet out of balance costs some progress, never all of it, and the Command Center warns first. (How: to be worked out with step 2.)
- **Rigs follow today's rules:** upkeep, tiers, slime, needing to be near the base. Nothing new to learn.
- **Biomass comes last on purpose:** life returns once air, water and temperature allow it.
- **The Recovery Index** is one number that sums up progress. It doesn't trigger anything by itself.

## Kept simple to play

The planet can be complicated underneath; the player's choices shouldn't be. The game stays a blend of active and idle, forgiving for short sessions: ten minutes of play always allows one useful thing.

- **The Command Center helps with the juggling,** in stages: it names the problem ("The lakes are putting pollution back into the air"), then recommends one thing to do, then (an upgrade) balances the rigs by itself. Playing by hand is a little faster, never required.
- **One reading each** for air, soil and water. Soil and lakes give pollution back to the air: that's why scrubbers alone aren't enough.
- **Left out for now:** storing the residue scrubbers collect, and a second reading for how varied life is.

## Water: one lake at a time, then the ocean

Half of the map is water. Measured on nine planets: 63 to 89 separate bodies, of which 32 to 48 are ponds under 20 sectors, and the largest, an ocean, holds 35% to 94% of all the water.

1. **A small triumph.** A Lake Restorer goes on a shore, and works on that body of water. A little lake clears within a few spins, and it shows, from orbit too. Rivers don't need one, and ponds clear by themselves as the air and soil recover. A clean lake stays clean when the expedition ends, so where to land next becomes a choice.
2. **A sobering number.** The Command Center works out what a sea or the ocean would take at this rate: thousands of Lake Restorers. It says so plainly, then points to what would change the sum: the other parts of the recovery, and research.
3. **The breakthrough.** Tipping points (cleaner air and soil stop feeding the water) and new research make Restorers scale with the body of water, until a whole ocean clears at almost the rate of a lake. The ocean clears evenly, all of it a little at a time, not outward from the shores.

**Nothing is locked.** Every Restorer on the ocean does its share from the start, however little. A stubborn player can build as many as they like without the research, and still get there slowly.

Built: ponds are under 20 sectors, lakes under 2,000 also clear slowly by themselves once air and soil are cleaner, and bodies count toward the Water reading by the square root of their size. Numbers: `CONFIG.recovery`.

## Haze

Dirty air shows, and clears in patches as the Atmosphere recovers: from orbit, a slowly drifting layer just outside the planet, as wide as its glow; close up, a light tint over the land.

Chosen (the user, 2026-12-28, on `previews/planet-colours/`):

- **Water:** dirty, rust red `#5a2b22`; clean, as it is today `#22404e`. Lakes clear one by one, the ocean evenly.
- **Haze:** rust `#b0714a`, 50% thick at its worst, 100% patchy, once round the planet in 120 s, reaching 8% of the radius past it, 16 shades, pixels of 2.
- **Close up:** a tint of up to 60%.
- **Built:** `haze.ts`, `waterLook.ts`, `CONFIG.haze`.
- **Still open:** how both planets look against the nebula's colours (`previews/planet-sky/`).

## Plants

Not built yet: they come with Biomass (the second half of step 2). Chosen (the user, 2026-12-29, on `previews/plant-colours/`):

| | Lake shore | Forest | Dry plains | Highland | Edge of the ice |
|---|---|---|---|---|---|
| Yellow sun (Plasmodia): Greens | `#3f8f5a` | `#1f5f3c` | `#6c8f5c` | `#4f7a6a` | `#8fa89a` |
| Hot blue-white star: Pale ambers | `#ecc060` | `#c08a34` | `#ecd89c` | `#c4a070` | `#dccfb8` |
| Small red star: the user's own | `#531313` | `#07000a` | `#130713` | `#321532` | `#3d3040` |

- **Biomes:** five, by the land; 100% apart; each continent its own shades 40%; light and dark spots within a biome 40%.
- **Growth:** outward from Seeders. Moss first; an area is fully grown after 35% of the recovery, with 15% bare ground still showing.
- **Colour:** hue as it is, 100% vivid, 100% bright; the star's light colours everything at 80%.
- **Close up:** light edges only on dark plants; animals flying, walking and swimming once enough has grown.
- **Counter:** biomes, and "Assessed major species". Each planet has its own total, between 280 and 920, rolled once when it's made (later it comes with the planet's code), perhaps leaning higher on larger planets.
- **Words:** a planet at 100% is "newly restored", never "fully restored": a complete return to what it was before is unlikely.
- **Future planets:** pick one main hue and brightness; the biomes are tints and shades of it, with small shifts of hue.
- **To check when a red-star planet is made:** whether its forest and dry plains can be told apart from orbit (both are very dark).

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
2. **All the parts, linked.** In two halves: air, soil and water first, with the Command Center's advice (**built**); then heat and life (plan: `heat-and-life.md`). The other three rigs, what each gives back, and the links between the parts from the start: rigs that slow down when they get ahead, and a planet that helps more and more. Simple visuals.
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

- **Names of the rigs:** Air Scrubber, Thermal Siphon, Hydro Electrolyzer (the Lake Restorer above) and Seeder are working names.
- **What each part gives back:** do the four fit?

## The science it's inspired by

- Waste heat from growing industry can overheat a planet: https://arxiv.org/abs/2409.06737
- Climate tipping points, and how one can set off others: https://doi.org/10.1126/science.abn7950
- Heat coming back when cooling stops ("termination shock"), and why that risk may be overstated: https://carbonbrief.org/solar-geoengineering-risk-termination-shock-overplayed-study
- Binding phosphorus against algae blooms: https://pmc.ncbi.nlm.nih.gov/articles/PMC8705183
- Fungi that clean up pollutants: https://link.springer.com/article/10.1186/s12302-026-01365-0

(Read as summaries, not in full: check a paper before quoting numbers from it in the game.)
