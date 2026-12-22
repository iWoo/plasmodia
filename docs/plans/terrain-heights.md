# Plan: terrain with height levels (in progress, not committed)

Started 2026-12-22. Uncommitted changes in `terrain.ts`, `world.ts`, `save.ts`, `config.ts` (it does not compile yet).

## What the user decided
- Every tile has a height level, like a paper contour model seen from straight above: 5 depths of water (0-4), 5 land steps (5-9, the "dust" layers), 5 mountain steps (10-14). `LEVEL` in terrain.ts.
- Snow = the top mountain step (one step lower near the poles: `terrain.coldSnowAt`).
- Muted dusk colours, not the rainbow of the reference photos. One master colour each for land, mountain, water (and snow); each height step shifts that colour lighter/darker. The texture images (ground variations, mountain/snow sheet middles) only add detail (modulate brightness), so art stays swappable.
- Terrace edges follow the grid lines, with slightly rounded corners. Each step: soft 1-2 px shadow on its bottom-right (cast onto the lower layer), faint lit rim on its top-left. Subtle.
- Believable geology: rivers run downhill from the foot of mountains. Reaching a lake/river = a wet river (`TERRAIN.river`, an obstacle). Stuck in a hollow = a dry riverbed ending in a small dry lake (`TERRAIN.dryLake`, buildable, just looks). Dust patches are no longer made.
- Slime: very slow uphill, much faster downhill, prefers the easiest path.
- Mines make more next to mountains; water generators make less the higher they are, more next to water. (The user did NOT want other height-based building ideas.)
- Saves don't matter much yet: each new publish should start a new run. Note when saves are affected and why.

## Done (uncommitted)
- terrain.ts: `LEVEL`, `bandOf`, `isWater`, `isMountain`, `TERRAIN.river`/`dryLake`, `PlanetTerrain.height` (whole planet, GLOBE_H rows). `makeTerrain` rewritten: elevation = hills minus bowls, start area smoothed to middling land, levels from water line / peak line (shares from config), water depth = steps from shore, kinds from height, `traceRiver`, ice patches. Removed dust patches and `carveRiverbed`.
- config.ts terrain: removed dustShare/riverbeds/riverbedLength; added basinDepth, rivers, riverLength, riverbedMin, riverWander, dryLakeSize, coldSnowAt.
- world.ts: `World.planetHeight` and `World.height` (map rows, a subarray), `mapHeight()`.
- save.ts: `RUN_VERSION = 2` (saved as `run`), saves `height`; a save without heights gets a new planet.

## Still to do
1. Fix compile errors in save.ts: import `GLOBE_H` from grid and `mapHeight` from world; drop the unused `mirroredPoles` import.
2. Run version: in `Game.create`/`loadOnStart`, a save whose `run` isn't `RUN_VERSION` is recorded in the run log (new `how`, e.g. 'update', shown as "New version" in RunLog.tsx), then a new planet starts (make `newTerrain()` for that case too). `fromSaveText` must expose the run number.
3. Worker: jobs.worker.ts transfers `terrain.height.buffer` too; the wholeMap job needs heights (`w.planetHeight`).
4. Drawing (terrainPixels.ts `compose`): take heights. Per pixel effective level `e`: the tile's level L, except in a corner zone (a<r, b<r, hypot(r-a, r-b) > r, r = p * ~0.2) where e = max(side, upDown) if L is above both (rounded off), or min(side, upDown) if L is below both (filled). Colour = master colour of e's band (snow for snow tiles) shifted by step, times texture brightness ratio. Shadow where e(x-1,y-1) or e(x-2,y-2) > e; lit rim where e > e(x-1,y) or e(x,y-1); shore colour on water next to land. Edge effects only at p >= 8/16. Remove the mountain/lake/dust/snow joined layers (keep riverbed, ice; add river and dryLake sheets + art + manifest). Remove `shadeLakes`/`shoreDistance` (depth is now levels). Master colours and step shifts in config.
5. Slime (world.ts `grow`): pick among candidate moves weighted by cost; time cost per move = downhill cheap, flat 1, uphill expensive per level (config). `updateSlime` adds `secondsPerTile * cost`.
6. Production: `terrain` settings per building def (mine: bonus per neighbouring mountain tile, capped; water: penalty per land step, bonus next to water). Apply in `outputOf`. Show it in the selected-building panel and as a hint while placing (Hud + App.tsx).
7. Craters: skip rivers and dry lakes too. Water ripples: rivers count as water.
8. Notes: docs/design.md, CHANGELOG "Unreleased" (and say that old saves end as a run).
9. Build, commit. Suggest a screenshot test and ask first.
