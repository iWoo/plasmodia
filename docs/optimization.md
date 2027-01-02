# Optimization: what we found in this game

The target: **an iPhone 13 runs the game easily**, with room to spare for what comes later. Phones start at 30 frames a second, so
everything in a frame has to fit in **33 ms**.

**Before adding** anything that is drawn every frame, covers much of the screen, moves by itself, or works through the whole map or every
building: read [best-practices.md](../.claude/skills/framerate/best-practices.md) (the questions to answer in the plan, and the principles with
their reasons). It holds for any game; this file has only what's particular to Plasmodia. To measure: the `/framerate` skill beside it.

## Where the principles are in this game
- **Only draw when the picture would change:** `frameSignature` in `Game.ts`. Every moving thing adds a step to it: the coarsest that
  still looks right, never the exact time. Haze moves 5 times a second, the still globe 20, the panels about 10; slime and research
  rules run 4 times a second. Slime surges ask for frames only while one is on screen (`slimeSurgeSignature`).
- **Kept pictures:** the land's chunks, the far land's squares, the shade on buildings.
- **Small and enlarged:** haze, glow, the globe (`farFrame`, `globe.frameScale`). The "Lighter" sharpness option.
- **Smoothing:** the frame's default is `'high'`, meant for shrinking art. Set `'low'` on every soft layer that's enlarged: forgetting
  it has caught us twice.
- **Memory:** the atlas (`engine/assets.ts`), letting go after 5 seconds (`freeWhenIdle` in `engine/idle.ts`).
- **Heavy work:** `engine/jobs.ts` (background workers), `spatial.ts` (what's near), `flowfield.ts` (shared routes),
  `engine/pool.ts` (reused shots and effects).
- **Detail by distance:** `minTilePx` and `sunlight.onBuildingsZoom` in `config.ts`. `tileSize * worldScale` counts the frame's pixels,
  and is the same at Area and Station on an iPhone: to tell those zooms apart, compare with `renderer.scaleForStep(step)`.

## What we found

Measured in the test browser at iPhone 13 size, which has no graphics card: compare before with after, don't read them as phone times.
Change: for frames a second, more is better; for everything else, less is.

| When | What was slow | What we did | Before | After | Change |
|---|---|---|---|---|---|
| Dec 30 | Haze: a small picture stretched over the whole map with `'high'` smoothing | Only the part on screen, `'low'` | 20 ms | 5 ms | −75% |
| Dec 30 | Shadows on buildings: up to 184 spare pictures a frame (91 buildings, afternoon) | One kept shade per building | 20 ms | 1 ms | −95% |
| Dec 30 | The two together, at Region and Area by day | | 14-20 FPS | 29-30 FPS | about +75% |
| Dec 30 | The same shade, too small to see when zoomed out | Only from Station zoom in | 65-85 drawings | 0 | −100% |
| Dec 23-29 | Far land at the furthest map zoom: about 250 blocks placed each frame | One small picture | 94 ms | under 0.1 ms | −99% |
| Dec 23-29 | Bare dust at Region: stain and glow over the whole screen | Only in the box round the slime | 28 ms | 4 ms | −86% |
| Dec 23-29 | Land at Region: heavy smoothing | `'low'` | 20 ms | 6 ms | −70% |
| Dec 23-29 | Globe: the final copy to the screen | Half-size frame, no black fill first | 12 ms | 3.4 ms | −72% |
| Dec 23-29 | Slime: every tube drawn again | Only the pictures whose tubes changed | | 4-6 times faster | about −80% |
| Dec 23-29 | Ground pictures stretched by one pixel | Copied straight | | | about −15% |
| Dec 23-29 | Packing the half-covered slime map for a save | A tighter loop | 18 ms | 10 ms | −44% |
| Dec 23 | Globe standing still | Fewer redraws, half-size frame, nebula on its own worker | 64% of a core | 11% | −83% |
| Dec 23 | Globe turning | The same | 90% of a core | 40% | −56% |
| Dec 22 | Memory, zoomed out on the globe | Big pictures let go when unused, sparse blocks | 184 MB | 159 MB | −14% |
| Dec 22 | Memory, close up after visiting the globe | The same | 162 MB | 106 MB | −35% |
| Dec 22-29 | Memory, close up | The same | 80 MB | 62 MB | −22% |
| Dec 22-29 | Memory: art in the atlas | The lens frost as a 256x256 tile that repeats | 11 MB | 2 MB | −82% |
| Dec 31 | Welcome screen: the name froze in mid-flight as the planet appeared. Its cold pattern, stand-in picture, detailed picture and haze were each made all at once (processor slowed 4×, phone size, two runs after) | Made beforehand on the welcome screen: the cold pattern in the background, the rest in pieces of about 4 ms a frame (`globe.readyMs`) | 1267 ms longest frame | 250-333 ms | −74% to −80% |
| Dec 31 | The same moment: the planet's first frame still worked out its disc, haze noise, lens frost tile, sun glow, stand-in order and the map's first changes | Those made beforehand in pieces too (`getGlobeReady`); two runs after | 250-333 ms longest frame | 150-183 ms, like the ordinary frames there | about −40% |
| Jan 1 | Water at Region (16px), a phone screen full of it: every sector's ripples shrunk and drawn one by one, 2,700 drawings a frame | Kept pictures of 8x8 sectors (`waterRender.ts`), painted again only when the ripples move (2.5 times a second) | 30.7 ms | 6.0 ms | −80% |
| Jan 1 | The same at Station (32px) | The same | 4.9 ms | 2.3 ms | −53% |
| Jan 1 | Lake ice has a look of its own (cracks, snow drifts), which is more work for each pixel | Painted into the kept ground only; slow changes worked out 4 times a sector, drifts 8 times, and blended; the points round a crack kept from one pixel to the next | 16 x 16 sectors of ice, old look: 2 / 5 / 11-19 ms (8 / 16 / 32 px) | 4 / 10-12 / 28 ms, once when a piece of ground is made (later changes in small pieces) | 0 each frame; about twice as long to make |
| Jan 1 | Lake ice: a slightly lit and shaded edge beside open water | The light stays where it is, so it's painted in with the ice. Following the sun would paint the ice again about every 1.2 seconds | 5.2 / 19.6 / 59.4 ms for 16 x 16 sectors (8 / 16 / 32 px; a slower moment than above) | 5.8 / 20.1 / 62.4 ms | +3 to 12%, once; 0 each frame |
| Jan 1 | Ice glitter (added): white pixels flashing on the edges of lake ice near noon | Which pixels are on the edge is kept while the ice is painted, so nothing is searched for; whole blocks far from the noon line are skipped | - | 0.07 ms a frame at noon on a phone-size screen, 0 away from noon | - |
| Jan 1 | A light effect in the sky (`CONFIG.aurora`, added), from orbit | One small picture in the sky's large pixels, painted at most 20 times a second, nothing while there are none | - | 1.4 ms when painted, 0.3 ms when kept (phone size); 0 without an event | - |
| Jan 1 | Opening the game: a black screen until the welcome screen, and the save opened (page frozen) before the art was even asked for (processor slowed 4×, 4G, two runs each) | Something to see in `index.html` itself (since then, the welcome screen's own words: `loading.ts`); the art asked for first, so it arrives while the save opens (`Game.create`) | First thing seen 4.3-4.5 s; welcome screen after a reload 4.5 s | 0.3 s; 3.3 s | −93%; −27% |
| Jan 1 | Nebula jumping while the planet is spun fast: its picture is painted in the background, and could only slide 3 sky pixels until the next one | The graphics card (WebGL 2) paints it for the exact angle in the same frame, only when the sky has turned by a sky pixel (`nebulaGl.ts`). Without one: as before | Stood still, then jumped | Right in every frame, at every tilt | On the user's computer: 26 FPS in a spin with the pieces of v532, now rarely below 40 |
| Jan 1 | Tried for the same, and dropped: bending the old picture in 24×14 upright pieces (v532) | Over the poles the sky turns like a wheel, so the pieces tore apart. Test the sky tipped and with changing speed, not only level and steady | | | |

"Lighter" sharpness also saves 10-12 MB close up and 34 MB on the globe.

A shortcut that went wrong: the far land's first quick version looked at the screen's real pixels, so larger screens missed it. Check
more than one size.

Also done, without a number of its own: drawing only on change, chunks of land kept as pictures, the globe's surface in strips, 30
frames a second to start with on phones.

**What costs most now** (same save, Region and Area): the night layer (6-7 ms), the slime's glow at Region (6), haze (5), the
detailed land at Area (5-9), water at Area (3-4), rain (2-3). Look here first if a phone is slow.

**Water, what was tried** (January 1, a screen of ripples by itself): one by one 12 ms, from a copy shrunk beforehand 7.5 ms, as blocks
0.6 ms. So the number of drawings cost more than their pixels. Most of what's left at noon is the sparkles. The blocks hold up to about 13 MB at
Region on a phone, and are let go of when they leave the screen.

## On the real iPhone 13

| When | Build | Station | Conditions | Result |
|---|---|---|---|---|
| Dec 30 | v429 | 91 buildings, none lost: the same save as the December 30 measurements above | Full sharpness, Atmosphere at 33%; the two closest zooms watched as noon passed | 60 FPS at every zoom |

This is what later additions (heat, plants) are compared with. Not tried there yet: a rainstorm, a screen full of water at Region, a much
larger station.
