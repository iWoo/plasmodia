# Plan: terrain with height levels (built; not yet seen in the running game)

Started 2026-12-22. All steps below built and committed on 2026-12-22; it builds. Next: a screenshot test (ask the user first), then tune colours, shadows and slime speeds.

## What the user decided
- Every tile has a height level, like a paper contour model seen from straight above: 5 depths of water (0-4), 5 land steps (5-9, the "dust" layers), 5 mountain steps (10-14). `LEVEL` in terrain.ts.
- Snow = the top mountain step (one step lower near the poles: `terrain.coldSnowAt`).
- Muted dusk colours, not the rainbow of the reference photos. One master colour each for land, mountain, water (and snow); each height step shifts that colour lighter/darker. The texture images (ground variations, mountain/snow sheet middles) only add detail (modulate brightness), so art stays swappable.
- Terrace edges follow the grid lines, with slightly rounded corners. Each step: soft 1-2 px shadow on its bottom-right (cast onto the lower layer), faint lit rim on its top-left. Subtle.
- Believable geology: rivers run downhill from the foot of mountains. Reaching a lake/river = a wet river (`TERRAIN.river`, an obstacle). Stuck in a hollow = a dry riverbed ending in a small dry lake (`TERRAIN.dryLake`, buildable, just looks). Dust patches are no longer made.
- Slime: very slow uphill, much faster downhill, prefers the easiest path.
- Mines make more next to mountains; water generators make less the higher they are, more next to water. (The user did NOT want other height-based building ideas.)
- Saves don't matter much yet: each new publish should start a new run. Note when saves are affected and why.

## How it was built
- terrain.ts: `LEVEL`, `bandOf`, `isWater`, `isMountain`, `TERRAIN.river`/`dryLake`, `PlanetTerrain.height`. `makeTerrain`: elevation = hills minus bowls, start area smoothed, levels from water line / peak line, water depth = steps from shore, `traceRiver`, ice patches.
- save.ts: `RUN_VERSION = 2` saved as `run`; heights saved. Game.create ends an older-run save as a run (`how: 'update'`, "New version" in the run log), keeps it as backup 1, and starts a new planet.
- terrainPixels.ts `compose`: per-pixel level with rounded corners, master colours + step shift + texture brightness, shadow/lit rim/shore at p >= 8. Layers now: ice, riverbed, dryLake, river. Lake shading and the dust/lake sheets removed. New art: `terrain/river.png`, `terrain/dry-lake.png`.
- world.ts: slime `grow` picks weighted by `slimeMoveCost` and returns it; `terrainEffect` for mines/water generators, used in `outputOf`, the selected panel and the placing tip.

## Ideas to check after seeing it
- Rivers keep their land height, so terrace edges cross them (they're drawn on top); a river tile's sheet may look blocky where it meets a lake.
- Shadow/rim strength, corner rounding, colours: all in `CONFIG.terrain` (tuning page).
