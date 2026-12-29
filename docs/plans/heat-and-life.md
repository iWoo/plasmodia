# Heat and life: plan for the second half of step 2

Written 2026-12-29 at the user's request. **Nothing is built.** It adds the last two parts of the Recovery Index, Temperature and Biomass, so that 100% can be reached for the first time. (The whole picture: `roadmap.md`.)

**In short:** Thermal Siphons draw surplus heat off the planet, and the weather calms down. Seeders bring back plants, which then spread and grow by themselves, in the greens chosen for Plasmodia.

## 1. Heat

| | Thermal Siphon |
|---|---|
| Does | Takes out 0.5% of the surplus heat each spin, like the Air Scrubber with the air |
| Held back by | Dirty air, which traps heat: with the air as dirty as at first, Siphons alone stop at 50% |
| Price; upgrades from | 1,600 metal, 1,400 energy; 1,900 metal, 1,700 energy |
| Upkeep | 40 energy, 10 water |
| Research | Planetary Climate, after Climate Engineering: 6,000 metal, 6,000 energy, 3,000 water, 240 s |

**What the player gets:** heatwaves and cold snaps get weaker, down to half at 100%. Today the worst heatwave brings warm lowland to about 94 degrees, and buildings are harmed above 75. From about 65% on, even the worst no longer harms them there. Climate Regulators matter most before that, and on high or cold ground after it.

**What stays the same:** the planet's average temperature. The surplus shows as extreme weather. (If the average fell too, ice would spread over land people build on.)

## 2. Life

The land is divided into areas of 8 x 8 sectors, about 2,500 of them. The planet remembers how grown each one is, from bare to moss to fully grown, whatever happens to the station.

1. **Seeders sow.** Each one sows 1 new area a spin, the nearest bare one first, so green spreads outward from it. When its own continent is full, wind and birds carry seeds over water, at a quarter of the pace.
2. **Plants grow by themselves.** Moss first; fully grown after 84 spins (the 35% chosen).
3. **Plants sow too.** Each spin, areas past the moss stage start 2 new ones for every 100. The planet finishes what the Seeders began.

| | Seeder |
|---|---|
| Held back by | The other four parts: nothing grows until they average 20%, and growth is at full pace from 60%. Plants never get more than 25 points ahead of that average |
| Price; upgrades from | 1,000 metal, 1,500 biomass, 800 water; 1,200 metal, 1,800 biomass |
| Upkeep | 25 biomass, 20 water |
| Research | Native Ecology, after Water Treatment: 5,000 metal, 6,000 water, 6,000 biomass, 240 s |

**What the player gets:** plants slow the slime. It takes up to 3 times as long to spread onto fully grown land. Slime on an area pauses its plants, and never destroys them.

**Where nothing grows:** water, ice and the highest peaks. They don't count toward 100%.

**Biomes and species.** The Recovery Index's tooltip and the Command Center's card show "Biomes 4 of 5" and "Assessed major species 214".
- **The planet's total is rolled once, when it's made: 280 to 920.** It's saved and never changes. A planet saved before this gets its number when it's next opened. Later it comes from the planet's code (`planet-seeds.md`).
- Each biome on each continent adds species as it grows, so new places count for more than more of the same.
- The total isn't shown until the planet is newly restored: until then, nobody knows how many there are.

## 3. What you see

- **Plants** at every zoom and from orbit: five biomes in the chosen greens, moss first, outward from Seeders (`roadmap.md`, Plants).
- **Animals** only at the closest zoom: flocks, herds and swimmers. Swimmers only where the water is clean.
- **Siphons** send up a faint beam at night.
- **At 100%:** the Command Center announces that the planet is newly restored. The real ending is step 4.

## 4. How long it takes

A simplified sum of these rules, made outside the game, not a test of it. The large station grows to ten of each building at tier 7, the small one to five at tier 5:

| | Air | Soil | Water | Heat | Life |
|---|---|---|---|---|---|
| Large station, spins to 100% | 231 | 100 | 230 | 230 | 234 |
| Small station | 236 | 115 | 236 | 235 | 265 |
| Large, Seeders only from spin 150 | 231 | 100 | 230 | 230 | 280 |

The goal is about 240 spins, or 20 real hours. No building does it alone: Siphons by themselves stop at 50%, and Seeders at 0.

**The largest unknown is what it costs.** The sum assumes the station can afford all of this. Ten Seeders at tier 7 use about 1,200 biomass a cycle, on top of the Soil Remediators. Piece 4 tests that.

## 5. Building it, in pieces

Each piece works by itself, and is shown to the user before the next.

1. **Heat:** the Siphon, its research, milder weather, advice, saves.
   `config.ts`, `recovery.ts`, `weather.ts`, `world.ts`, `save.ts`, the language files, a placeholder picture.
2. **Life, the rules:** areas, the Seeder, its research, the slime's slower pace, biomes and species, advice, saves.
   The same files, and a new `plants.ts` (rules only, no drawing).
3. **Life, the looks:** plants on the map and the globe, then animals and the Siphon's beam.
   A new `plantRender.ts`, `terrainRender.ts`, `landFar.ts`, `globeRender.ts`, `src/tuning/`. Plants are painted into the land's pictures, only where an area has visibly changed. Measured at iPhone 13 size before going on.
4. **The whole way:** a simulated player with real costs, to 100%. Then the numbers are adjusted.

**Balance values changed:** the strength of heatwaves and cold snaps, and the slime's pace on grown land, both only as the planet recovers. Everything else is new. Not touched: tick rates, how often slime and weather appear, camera, controls, layout.

**Left for step 3:** tipping points, the slime's answers, setbacks from pushing one part too far, and plants helping to clean the air.

## To decide

1. **The average temperature:** stays as it is (suggested), or falls a few degrees, so the ice caps grow a little.
2. **Slime and plants:** plants slow the slime (suggested), or also push it back, which would make Seeders a defence.
3. **The names:** Thermal Siphon and Seeder are still working names.
