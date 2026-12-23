# Game design notes

The plan for the game: what is built, and what is decided but not built yet. Tuning numbers live in `src/game/config.ts`, not here.

## The game
Industry and wars have left a number of ravaged, inhospitable planets. In this hybrid idle-incremental and tower-defense game, the player recovers and restores them: manage a base, clean up the environment, survive planetary hazards, and automate resource chains to terraform and undo the damage. The grid is 800×400 tiles (the whole planet, pole to pole) and wraps left-right.
- **Core loop:** extract and refine resources from the environment and wrecks -> build and upgrade defenses and terraforming rigs -> survive periodic enemy waves and environmental hazards -> raise the Recovery Index (0% -> 100%) to unlock new tiers of upgrades -> prestige or expand when growth hits a wall.
- Many resources and layers of progression feed a deep tech tree of choices, from human-grounded tech to exotic alien tech.
- No progress while the game is closed, until upgrades unlock offline progress.

## Built
- **Whole numbers** (`RESOURCE_UNITS` in save.ts): all resource amounts were scaled up 20× so prices, caps, stockpiles and rates are whole numbers. What buildings make and use (`produces`, `upkeep`) is given **per income cycle** (5 s) and shown that way ("+125 /5s"); the rules turn it into per second. Old saves and run-log records are scaled up on loading.
- **Resources:** Energy, Metal, Water, Biomass (internally still `food`: the domes make oxygen and biomass for restoring native life, not food for a crew; the base is mechanized, so nobody needs feeding).
- **Command Center:** the colony starts with one in the middle of the map. It makes 25 of every resource per cycle. It can't be built or upgraded.
- **Losing the Command Center** (`newLife` in world.ts): the run is recorded in the run log ("Command Center lost"), and a new Command Center lands on a random safe spot on the *same* planet (`newCommand`: buildable, away from the cold top and bottom, within 20 tiles of salvage). Every other building still standing, even one the slime is eating, becomes a **ruin**. Resources go back to the start, and the slime (vents and cold slime) and geothermal vents go back to how they started. Researched technologies and chips are kept: they're knowledge, like a prestige. (End run in Options still starts a brand-new planet.)
- **Wrecks and ruins** (`CONFIG.salvage`, `World.salvage`): Crashed Ships (3×2, 12,000 metal), Wrecked Battle Mechs (2×2, 6,000) and Ruined Factories (3×3, 24,000) are scattered over each planet, 4 of them near the start. Ruins hold half the metal spent building and upgrading them (`ruinShare`), so failing on purpose always loses metal; a building with no metal in it leaves no ruin. Nothing can be built on them. Click one to see its metal left.
  - **Salvager** (300 energy): strips 100 metal per cycle (more per tier) from the nearest wreck or ruin within 4 tiles; makes nothing with none in range. An empty wreck or ruin is gone and its ground is free. Placing one frames the wreck it would strip.
  - **Mines are weak early** (15 metal per cycle, was 50): salvage is the main metal source at the start of a planet. Later tech could make mining better.
- **Deploy range** (`CONFIG.deploy`, `canPlace`/`inDeployRange` in world.ts): a new building must be within `radius` tiles (1 = touching, corners too) of a *working* building: finished, switched on and not overgrown. Unfinished buildings never count (so chaining out and then cancelling, if that's ever added, can't cheat the range). The Command Center reaches further (`deployRange` 3: a gap of two tiles), and its wires cross that gap. So the colony grows outward from the Command Center, one ring at a time as each building finishes. Research will raise the range (`TechDef.deployBonus`, none yet). The Command Center is exempt (it's set down on its own).
  - **Placing hint:** while placing near the colony, the tiles within 2 of the pointer are tinted (15%): green where it can go, red where it can't (too far, bad ground, a wreck, a vent, slime). None on buildings. The outline round the pointer is green or red too.
  - **Wires** (`wireRender.ts`, `CONFIG.wires`): a wire along the ground joins every building to the network: each to its nearest neighbour within deploy range, the shortest way that joins them all. Gentle S curves from centre to centre, painted into the map pictures under the buildings (no art files, no cost per frame). A wire that's no longer needed (a building lost) fades out. Colour, width, solidity, bend and fade time are on the tuning page.
- **Tuning page colours:** every `#rrggbb` colour in config.ts has a colour box on the tuning page (wires, slime, placing hint ...).
- **Producers:** Solar Panel (energy), Mine (metal), Water Generator (water), Bioreactor (biomass).
- **Upkeep** (`BuildingDef.upkeep`, `CONFIG.upkeep`, `upkeepOf` in world.ts): every building but the Command Center uses up a little per cycle while it works (more per tier, ×1.3), taken off income. For example: Mine 5 energy, Water Generator 8 energy, Bioreactor 10 water + 3 energy, Salvager 10 energy, Lab 15 energy + 5 water, storage 1–4 energy or metal (the Biomass Silo keeps its contents from rotting). Shown on the build buttons and in the building panel; a resource going down shows its rate in red.
  - **Shortages:** when a resource would go below zero at the end of a cycle, the newest buildings using it switch off until income covers the rest. Switched-off buildings (dimmed, red mark) make nothing and **decay** (1 HP/s: contents rot, the harsh air corrodes them); at 0 they're left as a ruin. Working buildings with no slime touching them **repair** at 0.5 HP/s (`repairPerSecond`). Each cycle the oldest switched-off building switches back on if income covers it, or 30 s of its upkeep is saved up. A way to fail that doesn't need slime.
  - **Why:** a base can't grow without limit, and putting down lots of buildings to fail on purpose doesn't pay.
  - **Income cycles:** what buildings make is paid out once per cycle (5 s by default, per resource), not continuously. Each resource row fills with its colour as the cycle goes by. Chips and unlocks will be able to shorten cycles (`cycleSeconds` in world.ts).
  - **Construction:** each building takes time to build (`buildTime`), shown by a cyan pie timer over it that shrinks counterclockwise. It makes nothing and can't be upgraded until finished.
  - Each new one of a kind costs more than the last.
  - Each can be upgraded through tiers. Every tier makes more, but upgrade prices grow faster than output.
- **Storage caps** (`baseCaps`, `capsOf` in world.ts): every resource has a limit, shown as amount/cap. Start: energy and metal 1,000, water and biomass 800. Income past the cap is lost. A price above the cap shows red with a hint to build storage.
  - **Storage buildings:** Battery Bank (energy), Metal Depot (metal), Water Tank (water), Biomass Silo (biomass). Each adds room (`stores`, more per tier, up to tier 5). They cost the *other* resources and get pricier fast (`costGrowth` 1.6 each, instead of `buildCostGrowth`).
  - **Build bar tabs:** Generators (default) and Storage. Click a tab, or hold Shift, to show storage; the number keys build whichever is shown.
  - **Storage research** (lab technologies, one after another): Compressed (+50%), Dense (+50%), Lattice (+100%), Phase (+150%) more room for every resource.
  - **Simulated new games (bot, 8 h each):** storage and generators were always buildable; an early deadlock (11th Battery Bank costing more metal than the cap while the Metal Depot cost more energy than its cap) was fixed with slower storage cost growth and Phase Storage. By about 3 h the bot has bought everything worth buying (content runs out there). Slime destroyed the Command Center in about half of the games, between 2.5 and 6 h.
- **Camera:** the mouse wheel zooms around the pointer. Drag or WASD moves the map.
- **Fast time (testing):** F switches time to 20x and back (`devFastForward`), in published builds too, so testers can use it. A banner shows while it is on.
- **Map and art:** 32x32-pixel tiles, all art seen from straight above, dusk colours (dark and muted, warm lights).
- **Map shape:** 800 tiles across x 400 down: the **whole planet**, pole to pole (it was 128 rows with picture-only polar regions beyond; RUN_VERSION 3 started new planets). It **wraps left-right** (like going round a planet); the top and bottom are the poles. Zoomed far out (down to 1 pixel per tile) it shows side by side, like an unrolled globe. Near the poles the flat map stretches sideways (as in most planet games); the globe shows it round.
  - **The cold** (`cold.ts`, `CONFIG.cold`, `terrain.warmRows` 128): a warm band round the equator; beyond its wobbly edge the cold grows toward the poles: frost paling the ground and ice caps, painted into every terrain picture (`coldPass`), and slime tendrils that are real slime (with `cold.polarVents` growing patches in them, like vents' patches).
  - **Polar regions are locked:** nothing can be built colder than `cold.reach` (0 = where the cold starts). Trying shows "Polar regions require advanced research". Research pushes it out: Cold-Weather Engineering (+0.3, after Dense Storage) and Polar Engineering (everywhere, after that). Wrecks, geothermal vents and the starting slime vents only appear in the warm band. At 4 pixels per tile or less, the Command Center shows as a clickable icon (click: a quick smooth zoom back in on it, `camera.flySeconds`; from the globe it unrolls onto it first), and choosing a building zooms in to 8 pixels per tile.
  - For future systems: tower ranges and projectiles aim the short way round (`deltaX`), and projectile x wraps as it flies. Enemy pathing uses wrapped neighbours, and A* uses wrapped `distance` as its estimate, so a route across the seam is taken when it's shorter. All in `src/game/grid.ts`.
- **Command Center arrow:** when it's off screen, an arrow at the screen edge points to it, with its distance in tiles from the middle of the view. Clicking it goes there.
- **Terrain** (new for each colony, `src/game/terrain.ts`):
  - **Height levels** (`World.height`, saved; `LEVEL` in terrain.ts): every tile has one, like a paper contour model seen from above. 5 depths of water (0-4, deeper toward the middle of a lake), 5 land steps (5-9), 5 mountain steps (10-14). What a tile is comes from its height. Snow is the top mountain step (a step lower near the poles).
  - **Mountains** (~30% of the map), **lakes** (~50%) and **rivers** are obstacles: nothing can be built on them and slime can't spread onto them.
  - **Rivers** run downhill from the foot of mountains, always the lowest way. One that reaches a lake is a river; one stuck in a hollow has dried up: a **dry riverbed** ending in a small **dry lake** (both just looks: can be built on, slime can cover them).
  - **Slime and height:** each move uphill takes much longer (`slime.uphillCost` per step), downhill quicker (`downhillCost`); it prefers the easiest way.
  - **Buildings and terrain** (`BuildingDef.terrain`, `terrainEffect` in world.ts): Mines make more for each mountain tile next to them (+15%, up to 4). Water Generators make less the higher they stand (−8% per land step) and more next to water (+40%). Shown in the selected building's panel, and while placing.
  - **Looks** (terrainPixels.ts): one master colour per band (`terrain.colors`: land, mountain, water, snow), each step a little lighter (`stepShift`). Texture art only adds light and dark detail (ground variations; the middle tiles of the `terrain.mountain` and `terrain.snow` sheets), so it stays swappable. Terrace edges follow the grid with rounded corners (`cornerRound`); each casts a soft shadow to its bottom-right (`edgeShadow`) and has a faint lit top-left rim (`edgeLight`), at 8 px/tile and closer. A pale shore rims water. Ice, riverbeds, dry lakes and rivers are joined-up sheets drawn on top.
  - **Craters** are just looks: drawn into the terrain pictures at spots worked out from the map position (any pixel, not the grid), on open, flat ground only (not across a terrace edge). Art: `terrain.craters` (6 sizes in 64x64 slots).
  - **Ground texture:** one seamless soil picture (`terrain.soil`, 8x7 tiles, plain, no details), read twice at each pixel's map position (once turned sideways), so its pattern only repeats every 56 tiles. Small details (`terrain.rocks`: pebbles, flat rocks, cracks, tiny craters, specks; 16x16 slots) are scattered like the craters (`rockChance`, from 8 px per tile).
  - **Moving water** (zoomed in only, `water` settings): slow ripples (`terrain.water`, a few frames a second) over open water away from shores, and sparkles (`terrain.sparkle`) within `sparkleTiles` of noon. They're drawn each frame, not kept in the pictures, and the screen is only redrawn as often as they change.
  - The start area around the Command Center is kept clear.
  - Terrain sheets (`public/assets/terrain/`): 4x3 tiles. Columns 0-2 are a 3x3 mass (corners, sides, middle); column 3 is inner corners (row 0) and two extra middle tiles (rows 1-2). Each map tile is drawn as four quarters picked from its neighbours, so touching tiles merge into one shape.
- **Day and night** (`src/game/sun.ts`, drawing in `nightRender.ts`):
  - One day = `day.length` seconds (300 for now). Half the planet is lit; a dusk band (`duskTiles`) fades into night. Day and night slide west along the wrapping map. Time of day is saved.
  - Night: covered 80% in dark purple. Bioreactors light up one by one as it gets dark, lighting the tiles around them (`lights.bio.glowTiles`, 1 for now; the tech tree will raise it). Solar Panels show a pulsing red light from dusk. The Command Center lights a circle around it (`lights.command.glowTiles`, 2), only looks.
  - Solar Panels (`needsSun`) make output in proportion to daylight: nothing at night.
  - Slime spreads only into dark tiles (sunlight stops it). It doesn't darken in the sun any more.
- **Sunlight on buildings** (`buildingLight.ts`, `sunAt` in sun.ts, `sunlight` settings, `light` per building): the building art has no shadows or shiny highlights of its own. Shadows follow the sun: west in the morning, east in the afternoon, always a little south (the sun sits a bit north), longer when the sun is low, fading at dusk. Made from each picture's shape: stretched out from the building (a solid thing standing up), or for buildings on a pole (solar panels) the shape moved away and joined back by the pole's shadow. Heights: solar highest, mine lowest. A shadow on higher ground (a higher terrace, another building) moves back toward its building by that height. Domes and glass get a soft highlight on the side facing the sun (round to the top at noon, quickest then), and metal and glass glint (the water's sparkle) for a few seconds around noon. All only from 8 px per tile. The sun moves in `steps` steps a day, so the screen is only redrawn now and then for it. Buildings are drawn each frame now, not kept in the chunk pictures.
- **CRT screen effect** (`engine/crt.ts`, `crt` settings, Options → CRT screen, on by default and remembered): glow, colour fringes, curved glass, colour stripes (`ui.crt-mask`, one row of stripe colours), scanlines, dark corners, lifted blacks. Drawn by the graphics card (WebGL 2) on its own canvas over the game's; hidden in Options where WebGL 2 isn't available. Half resolution on touch screens. Grain, flicker and the rolling band are off (they'd keep the screen redrawing every frame). Doesn't cover the menus (`hud` overlay not set up).
- **Globe** (furthest zoom, `globeRender.ts`): the planet seen from space, lit by the same sun, straight on (no fixed tilt). Dragging left-right turns it, up-down tips it toward a pole (up to `globe.maxTilt`; W/S too); a click zooms in there. Zooming between it and the flat map plays a short morph (`camera.globeSeconds`, `drawMorph`): the flat map is a small patch of a huge ball; the ball shrinks to the globe while the patch grows to wrap all of it (and back). The spot in the middle of the view stays in the middle and nothing tips: the globe ends up tipped to the latitude the flat view was centred on (zooming back in unrolls onto the latitude facing you). A glitch plays over the picture (not the HUD) during the morph (`glitch`, `engine/glitch.ts`). The map is a band round the middle (about ±29°).
  - **Globe camera** (buttons in place of the build bar on the globe, remembered): **Geostationary** (default): hovers over the ground, turning with the planet, so the sun and the whole sky wheel round once a day; choosing it flies the camera over the Command Center, speeding up then slowing (`camera.orbitSeconds`). **Orbit**: the sun, sky and day-night line stay put and the planet spins under them (its turning makes day and night). The flat map is the same in both (seen from the ground).
  - **Sun** (`skySun.ts`, `sun` in config, art `sky.sun`): stays still in space over the equator (in line with the day-night rules), always at the camera's full turn so it matches the lit side. Banded pixel glow, small flares rising off it; hidden behind the planet, whose edge lights up on its side (a ring when right behind); a glow from the screen edge when just out of view.
  - **Reveal** (`globe.reveal`): the first time the globe shows right after loading (or before its detailed picture is ready), it starts black, chunky stand-in pixels (from the map's heights, slime and cold) paint in row by row (the equator first, going round from the far side, then the rows above and below it, out to the poles), each row pulsing brighter for a moment as it finishes; then once the detailed picture is ready they clear away in the same order, with a light glitch.
  - **Lens effects** (`lens.ts`; `sun.lensFlare`, `sun.lensFrost`): while the sun is near the planet's edge, an eight-point star flare with a line of faint green ghosts through the screen's middle (within 200 px); right at the edge (within 40 px), a shimmering band of ice crystals on the lens (art `fx.lensfrost`, a whole screen of faded octagons) along the planet's edge, with a glint sweeping along it. While the sun is just out of view, a column of frost (lying across the line to the sun, soft-sided) sweeps in from the screen's opposite edge as the sun gets closer, and fades out once the sun is on screen (`lensFrost.offScreen`). Glints (the water's sparkle animation) play once each at random spots in the lit frost, as bright as the frost there (`lensFrost.glints`).
  - **Sky** (`sky.ts`, `sky` in config): four balls of sky round the planet. The furthest is black with the nebula, faint galaxies and the faintest stars; the three nearer are see-through with brighter stars (at most a few sky pixels). The camera circles the planet, so the sky moves the opposite way to the planet's near side. When the player drags, each further ball turns slower (`sky.nearSpeed`, `sky.layerSlowdown`), for depth; the day's turning and camera flights turn them all together. Running totals, so nothing jumps at the map's seam. Pixel art in chunky sky pixels (`sky.pixel`), flat colours, no blur.
  - **Nebula:** after the Flame Nebula, with violet in place of its cyan: glowing violet gas, dark brown dust lanes and wisps in front, orange-gold glow inside the dust (`sky.nebula` palette). Shapes made once in the background (`nebula.ts`, a jobs.ts job) from 3D noise on the ball, so it wraps with no seam.
  - **Polar regions** (only looks for now): made with the map from the same random fields (`PlanetTerrain` in terrain.ts, saved with the map), so the terrain carries on past its edges. Toward the poles it gets colder (`cold.ts`): frost, slime tendrils (the slime likes the cold), then ice caps. The cold line wobbles, differently north and south, and reaches a little into the map in places: **ice** terrain patches (can be built on) and starting slime tendrils near the map's top and bottom edges (they don't grow).
  - **Snow** caps the highest mountain tops (rare; counts as mountain).
- **Slime mould (hazard):**
  - Vents appear at random, never near the start, and more appear over time. Each vent's patch spreads slowly, one tile at a time (every 1 s), only in the dark.
  - Nothing can be built on slime.
  - **Seeks heat** (`slime.seek`, world.ts `grow`/`heatField`): the slime senses how far each tile is from the nearest steaming geothermal vent (round mountains and lakes, within `reach` tiles) and grows toward it, with a weak map-wide pull toward the Command Center. A Geothermal Generator smells closer than a bare vent. When a patch covers a steaming vent, that vent stops drawing other slime but keeps **feeding** its patch: each one it has covered (`Vent.food`, saved) makes it grow `feedBoost` faster, and its tubes on the way to it are drawn thicker (`feedFlow`), like the reinforced trunk in real slime mould.
  - **Looks** (`slimeRender.ts`, `slime.look`, `slime.tips`): tubes along each patch's real growth tree (`World.slimeFrom`: each tile to the one it grew from), as thick as what they carry (the tiles that grew out beyond them), so a thick trunk forks into finer tubes toward the edge; thin ones in older parts are starved away. Tile points are shifted off-centre and smoothed, so tubes bend gradually. A solid band runs along the growing edge; a newly grown tile fills in slowly from the side it came from (`creepSeconds`). Behind the edge a fine lace, fading in older slime. Worked out again every `reshapeEvery` tiles a patch grows. The cold's slime gets roughly parallel tubes from the map's top and bottom. Twigs at the growing edge pulse: 3 times a second where it can grow, once every 2 s where sunlight stops it. At 8 and 16 px/tile a simpler stand-in (one whole-map picture at 4 px/tile, no lace, changed only where the slime changed) replaces it, so the terrain chunks aren't remade for slime there. (The old `slime.web` art is no longer used.)
  - A building touching slime loses hit points.
  - At 0 HP it is **overgrown**: covered and switched off.
  - After 5 minutes it starts being **consumed**: a second countdown, after which it is **destroyed** and its tile stays slime.
  - The Command Center can be damaged too (500 HP).
  - **There is no way to remove slime or restore a building yet.**

- **Geothermal vents** (`geothermal` settings; `World.heatVents`, saved; older saves get new ones): hot springs scattered on the map, 10 steaming at the start and 20 dormant, away from the colony and from each other. As the noon line passes over a dormant one it may wake (`wakeChance`), at most `wakesPerDay` a day. Steaming ones are food for the slime (above). Steam (`steamRender.ts`, `steam` settings): see-through puffs that rise, spread, fade and drift with the wind, drawn each frame from 4 px per tile.
- **Wind** (`wind.ts`, `wind` settings; only looks, for the steam): three bands across the map: the top and bottom thirds blow east to west, the middle third west to east (not Earth's layout: the whole map is within Earth's trade-wind band). Each band's direction drifts gradually and sometimes swings suddenly, then settles back toward its own. Worked out from the time, so nothing is saved.
- **Geothermal Generator** (`buildings.geo`): makes energy (1.5/s), only on a steaming geothermal vent, unlocked by researching **Geothermal Power** in the lab. It steams more, and smells closer to slime than a bare vent: good energy, but it draws slime.

- **Research Laboratory and computer chips:**
  - One lab per colony. Clicking it (or pressing L) opens the lab window.
  - The lab researches one chip at a time, for resources and time. Each chip of a kind costs more than the last.
  - **Technologies** (`techs`, `World.techs`, saved): one-off research that unlocks something (so far: Geothermal Power → the Geothermal Generator). Buildings that need one only show in the build bar once it's done.
  - Research stops while the lab is overgrown.
  - Chips go into slots for a *building type* (all Solar Panels, all Mines...) and affect every building of that type.
  - Chip kinds: Yield (+25% output), Cost (−15% build and upgrade prices), Durability (+50% hit points).
  - Changing durability keeps each building's damage taken the same.
  - Each type has **1 slot**. Chips can be swapped or taken out freely.
  - Chips have their own strength, so found chips can be stronger.

- **Saving and loading:**
  - Saves go in the browser's storage every 60 s, and whenever the tab is hidden or closed.
  - Opening the game loads the last save. If it's damaged, the newest working backup loads instead.
  - Every 30 minutes the previous save becomes a backup, and the 3 newest backups are kept.
  - The Options menu can restore a backup, which keeps the game being left as the newest backup.
  - Time doesn't pass while the game is closed.

- **Runs and the run log:**
  - A run ends when slime destroys every building, or with Options → End run.
  - The run is recorded (build version, end time, how it ended, play time, built, lost, top tier, peak output/s, gathered, chips) and a new colony starts. The old game is kept as a backup.
  - The run log shows each value with a red bar compared with its column's best, and the best in yellow.
  - The build version is the number of commits.

- **Phones and touch (tested as an iPhone 13):**
  - Drag with one finger to move the map, pinch to zoom, tap to build or select. Tapping a building while building stops building.
  - In the lab, drag chips between the store and slots (finger or mouse), tap a chip then a slot, or double-tap a fitted chip to take it out.
  - Options has an interface size slider (50–200% in 10% steps), remembered per device.
  - Panels stack on narrow screens and keep clear of the notch.

- **Speed and memory** (so late games with many buildings, enemies and towers stay smooth):
  - **Pictures kept, not redrawn:** zoomed far out (4 px/tile or less), one whole-map picture (4, 2 or 1 px/tile) is drawn, made in a background worker. Closer in, 16x16-tile chunks at 8/16/32 px/tile have the terrain, buildings and slime painted in. Only chunks whose tiles changed (`World.changed`) are made again. Chunk memory: ~96 MB on computers, ~32 MB on touch devices.
  - **Drawing only when needed:** a frame is drawn only when something on it changed (camera, zoom, pointer, world changes, animations, timers). The on-screen panels refresh about 10 times a second, or at once after a button or camera move.
  - **Slow systems run slower:** slime and research run 4 times a second; moving things (later: enemies, projectiles) get every step. Production totals are kept until something changes.
  - **All art in one picture** (an atlas) after loading.
  - **Background worker** (`jobs.ts`): new planets' terrain, the whole-map pictures, and enemy routes.
  - **Ready for enemies and towers, not used yet:** wrap-aware spatial grid for "what's near" (`spatial.ts`), flow-field routes shared by all enemies (`flowfield.ts`), object pools for projectiles and effects (`engine/pool.ts`).

## Decided, not built yet
- **Recovery Index** (0% -> 100%), made of four parts: Atmosphere, Temperature, Water and Biomass. Raising it unlocks new tiers of upgrades. At 100% the world is stable and the player can move on to a new planet.
- **Failure state, the rest:** keep the planet's recovery progress (once the Recovery Index exists), and reset enemy waves and other hazards (once there are any).
- **Chips renamed:** chips may be renamed and reimagined so they don't seem like physical items (they're knowledge, kept through a lost Command Center).
- **Wrecks, more:** refining (not just raw metal), other resources from wrecks, and more kinds of remnant.
- **Hazards by planet:** slime may not be on every planet; other hazards and enemies (working war drones, earthquakes) may appear on different planets.
- **Terraforming rigs:** buildings that raise the Recovery Index.
- **Prestige / expansion:** when growth hits a wall, the player can prestige or expand.
- **New planets:** reached by finishing one (100% Recovery Index).
- **Extra chip slots** that unlock through achievements.
- **Found chips:** rarer, stronger chips as random rewards (e.g. from tower-defense waves).

### Later
- **Offline progress:** the tech-tree upgrade that unlocks it (worked out from the save's time when the game opens again).
- **Tower-defense interludes.**
- **Deeper tech tree:** more resources, buildings and tech layers, from human to alien tech.

## Open questions
- **Slime removal:** what system removes slime and brings overgrown or consumed buildings back? Tech, a building, tower defense?
- **Achievements:** which ones unlock extra chip slots?
- **Economy:** are the starting caps right? Should storage cost its own resource too, be upgradeable, or overflow be stored somewhere? Should the Lab and Geothermal Generator sit in the Generators tab? What comes after ~3 h, when the bot runs out of things to buy?
- **Found chips:** how random are their strengths?
