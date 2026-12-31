# Heat and life: plan for the second half of step 2

Written 2026-12-29, revised the same day with the user's answers. **Built so far: the Pace page, and heat (piece 2, 2026-12-30).** It adds the last two parts of the Recovery Index, Temperature and Biomass, so that 100% can be reached for the first time. (The whole picture: `roadmap.md`.)

**In short:** Thermal Siphons, best placed on the warmest ground, beam surplus heat into space, and the weather calms down. Drones from a Seeder drop payloads that burrow and sprout; the plants then spread by themselves, and all but stop the slime. One number sets how long the planet takes.

## 1. Pace: one goal, and a difficulty for each part

Two kinds of numbers, in `CONFIG.recovery`:

- **The goal:** spins to 100% for a typical station. Plasmodia: 240.
- **A difficulty for each part:** how much work it takes, 1 = as on Plasmodia, more is harder. A later planet could have three times the soil work, or half the water.

**The Pace page** (`previews/pace/`, built) turns these into a plan. Sliders for the goal and the difficulties (planet settings, for the game) and for a pretend player (only for the preview); a curve for each part, with faint ones from before the last change. "Fit to the goal" finds the one speed number that meets the goal. It copies the result as a message to apply. It uses a simplified copy of the rules, so it answers at once, and is checked against the real rules in the last piece.

What the first sums show:
- **One speed number is enough.** Every goal tried, from 120 to 480 spins, can be met with it.
- **More difficulty only lengthens the planet if its part is the slowest.** Four times the heat work adds 4 spins, because heat waits for the air anyway. Twice the water work adds about 90.

## 2. Heat

| | Thermal Siphon |
|---|---|
| Does | On warm ground, takes out 0.25% of the surplus heat left each spin (it was 0.5%, like the Air Scrubber with the air) |
| **Where** | **The warmer the ground, the better:** full strength from 30 degrees, down to 30% at 5 degrees or colder. Thermal View shows where; while placing, the card shows the strength it would have |
| In a heatwave | Up to half as strong again, but the heat still harms it |
| Held back by | Dirty air, which traps heat: with the air as dirty as at first, Siphons alone stop at 50% |
| Price; upgrades from | 1,600 metal, 1,400 energy; 1,900 metal, 1,700 energy |
| Upkeep | 40 energy, 10 water |
| Research | Planetary Climate, after Climate Engineering: 6,000 metal, 6,000 energy, 3,000 water, 240 s |

**The choice it gives:** the warmest ground is also where heatwaves do the most harm. A Climate Regulator protects a Siphon but cools its ground to 15 degrees, so it draws less. Good ground brings calm weather sooner: about spin 78 instead of 104.

**First of several.** This one only sends heat away. Other ways to remove heat, and uses for it, can follow as later buildings or research.

**The weather and the average temperature** are two separate settings for each planet:
- **Extremes:** how much weaker heatwaves and cold snaps get by 100%. Plasmodia: half. Today the worst heatwave brings warm lowland to about 94 degrees, and buildings are harmed above 75. From about 65% on, even the worst no longer harms them there.
- **Average:** how many degrees the whole planet shifts by 100%, up or down. Plasmodia: 0 to begin with, since a colder planet grows ice over land people build on. A planet that is too hot or too cold would shift a lot.

## 3. Life

The land is divided into areas of 8 x 8 sectors, about 2,500 of them. The planet remembers how grown each one is, from bare to moss to fully grown, whatever happens to the station.

1. **Drones sow.** A Seeder has two drones of its own. Each flies to the nearest bare area, and drops a payload that burrows in and sprouts, so green spreads outward. Four drops start an area: one new area a spin at tier 1. They reach 40 sectors, and 10 more with each tier.
2. **Plants grow by themselves.** Moss first; fully grown after 84 spins (the 35% chosen).
3. **Plants sow too.** Each spin, areas past the moss stage start 8 new ones for every 100, over water as well (wind, birds). This does most of the planet: the drones only begin it. Landing somewhere new gives them fresh ground.

| | Seeder |
|---|---|
| Held back by | The other four parts: nothing grows until they average 20%, and growth is at full pace from 60%. Plants never get more than 25 points ahead of that average |
| Price; upgrades from | 1,000 metal, 1,500 biomass, 800 water; 1,200 metal, 1,800 biomass |
| Upkeep | 25 biomass, 20 water |
| Research | Native Ecology, after Water Treatment: 5,000 metal, 6,000 water, 6,000 biomass, 240 s |

The drones share the Salvager's flying code, with their own look and payload, so other payloads can be added later.

**Plants all but stop the slime.** Spreading onto fully grown land takes it 10 times as long: roots and everything else competing for the ground are in its way. Less on young growth. Slime on an area pauses its plants, and never destroys them.

**Where nothing grows:** water, ice and the highest peaks. They don't count toward 100%.

**Biomes and species.** The Recovery Index's tooltip and the Command Center's window show "Biomes 4 of 5" and "Assessed major species 214".
- **The planet's total is rolled once, when it's made: 280 to 920.** It's saved and never changes. A planet saved before this gets its number when it's next opened. Later it comes from the planet's code (`planet-seeds.md`).
- Each biome on each continent adds species as it grows, so new places count for more than more of the same.
- The total isn't shown until the planet is newly restored: until then, nobody knows how many there are.

## 4. What you see

- **Plants** at every zoom and from orbit: five biomes in the chosen greens, moss first, outward from where the drones sowed (`roadmap.md`, Plants).
- **Seeder drones** flying out, dropping payloads, and a puff of soil where one burrows.
- **Animals** only at the closest zoom: flocks, herds and swimmers. Swimmers only where the water is clean.
- **Siphons** fire a bolt into space with each shot, then vent three jets of steam. From orbit, the bolts stick straight out of the globe (built: `siphonRender.ts`).
- **At 100%:** the Command Center announces that the planet is newly restored. The real ending is step 4.

## 5. How long it takes

A simplified sum of these rules with the speed set for 240 spins, made outside the game, not a test of it. The large station grows to ten of each building at tier 7, the small one to five at tier 5. Spins to 100%:

| | Air | Soil | Water | Heat | Life |
|---|---|---|---|---|---|
| Large station, one landing | 203 | 95 | 203 | 202 | 240 |
| Small station | 207 | 105 | 207 | 206 | 242 |
| Large, three landings | 203 | 94 | 202 | 202 | 216 |

Station size hardly matters at the end: far-off lakes and slow-growing plants set the time.

**That speed is 1.18:** everything, air, soil and water included, works 18% faster than now. It's set again once the real costs are tested.

**The largest unknown is what it costs.** The sum assumes the station can afford all of this. Ten Seeders at tier 7 use about 1,200 biomass a cycle, on top of the Soil Remediators.

## 6. Building it, in pieces

Each piece works by itself, and is shown to the user before the next.

1. **The Pace page (built):** `previews/pace/`, `lab/pages.js`. Nothing in the game changes.
2. **Heat (built; Siphons work in shots since December 30: `shot` in their definition, `updateShot`; three times the first prices, and upgrades 2.5 times dearer each):** the goal and difficulties, the Siphon, its research, milder weather, advice, saves.
   `config.ts`, `recovery.ts`, `weather.ts`, `ice.ts`, `world.ts`, `save.ts`, the placing hint, the language files, a placeholder picture.
3. **Life, the rules:** areas, the Seeder and its drones, its research, the slime's slower pace, biomes and species, advice, saves.
   The same files, `droneRender.ts`, and a new `plants.ts` (rules only, no drawing).
4. **Life, the looks:** plants on the map and the globe, then animals.
   A new `plantRender.ts`, `terrainRender.ts`, `landFar.ts`, `globeRender.ts`, `src/tuning/`. Plants are painted into the land's pictures, only where an area has visibly changed. Measured at iPhone 13 size before going on.
5. **The whole way:** a simulated player with real costs, to 100%. Then the Pace page and the numbers are corrected.

**Balance values changed:** the pace of all recovery (the speed number), the strength of heatwaves and cold snaps, and the slime's pace on grown land. Everything else is new. Not touched: tick rates, how often slime and weather appear, camera, controls, layout.

**Left for step 3:** tipping points, the slime's answers, setbacks from pushing one part too far, and plants helping to clean the air.

## Decided (the user, 2026-12-29)

- The first heat building goes on the warmest ground and beams heat into space, with no use made of it at first.
- Seeding is done by drones from a building of their own.
- Pace is set by a goal in spins and a handful of numbers.
- Recovery calms the extremes, and may shift a planet's average up or down.
- Plants slow the slime drastically.

Still working names: Thermal Siphon, Seeder.

## The science it's inspired by

- **Beaming heat into space is real,** without power and on a small scale: air lets through infrared light of about 8 to 13 micrometres, and surfaces made to shine in it cool down, even in sunlight (https://www.osti.gov/pages/servlets/purl/1613653). It has been suggested as a way to cool the Earth (https://research.abo.fi/en/publications/radiative-cooling-through-the-atmospheric-window-a-third-less-int). Warm things radiate more, so the warmest ground is the right place.
- **Drones that sow are real:** some fire pods fast enough to get into the soil (https://www.nationalgeographic.com/science/article/drones-plant-trees-deforestation-environment). How well the seedlings survive over the years isn't known yet, and results so far are mixed (https://www.undp.org/albania/stories/piloting-direct-seeding-aerial-drones-new-hope-forests).

(Read as summaries, not in full.)
