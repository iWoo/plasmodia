# Optimization: what we know about speed

The target: **an iPhone 13 runs the game easily**, with room to spare for what comes later.
Phones start at 30 frames a second, so everything in a frame has to fit in **33 ms**: the rules, all the drawing and the panels.
A new visual should cost about 1 ms or less. Above 3 ms, it needs a good reason or a cheaper way.

**Read this before adding** anything that is drawn every frame, covers much of the screen, moves by itself, or works through the
whole map or every building.

## Questions to answer first

Put the answers in the plan. If one is a worry, say so before building.

1. **How many pixels does it touch?** The whole screen is about 3 million on an iPhone 13, and it's touched again for every layer.
2. **How often does it change?** Every frame, a few times a second, or only when something happens?
3. **Does it force new frames?** Something that always moves stops the game from resting, and everything else is redrawn with it.
4. **What does it cost in the worst case?** 100 buildings, slime everywhere, rain, long shadows, a phone.
5. **From which zoom can it be seen?** Closer in than that: draw it. Further out: skip it.
6. **What can be kept instead of made again?**
7. **How much memory does it hold,** and who lets go of it?

## Principles

### Draw less often
- **Only draw when the picture would change.** Every moving thing adds a step to the frame's signature (`frameSignature` in
  `Game.ts`). Use the coarsest step that still looks right, never the exact time.
- **Slow things get slow clocks.** Haze moves 5 times a second, the still globe 20, the panels about 10. Slime and research rules run
  4 times a second. Only things that really move fast need every frame.
- **Only while it's on screen.** An animation asks for new frames only while some of it can be seen (`slimeSurgeSignature`).

### Make once, keep, reuse
- **Paint into a kept picture, then copy that.** Remake it only when what it's made from changes, and only the part that changed
  (the land's chunks, the far land's squares, the shade on buildings).
- **Choose the "what it's made from" with care.** Rounded to whole pixels, a shadow's picture lasts. With the exact sun position in
  it, it would be remade every time.
- **Never paint a small spare picture and then draw it, over and over within one frame.** Each time, the browser has to finish and
  hand over that picture. This was our worst case with a large station. One kept picture per thing instead.

### Fewer pixels
- **Full-screen layers are the most expensive thing we have.** See-through and blended ones (glow, haze, night) cost the most, and
  cost the same where there is nothing to see. Limit them to the box that has something in it.
- **Soft or chunky pictures can be made small and enlarged.** Haze, glow and the globe lose nothing (`farFrame`, `globe.frameScale`).
- **When enlarging a small picture, draw only the part on screen.**
- **Sharpness counts double:** twice as sharp is four times the pixels. The "Lighter" sharpness option relies on that.

### Smoothing
- **Set `imageSmoothingQuality = 'low'` on every soft layer that's enlarged.** The frame's default is `'high'`, meant for shrinking
  art. On soft pictures it looks the same and takes several times longer. It's easy to forget: it has caught us twice.
- **Pixel art at its own size needs no smoothing at all.** Copied straight across, it's sharper and quicker.

### Art or code?
- **Neither is slow in itself. What counts is what happens each frame.**
- Copying a finished picture is cheap, whether it came from a file or was drawn by code once and kept.
- Working out every pixel, gradients, thick lines, blending modes and cutting to a shape are costly **if repeated each frame**.
  Draw them once into a kept picture.
- Particles (rain, steam, sparks): a set number per screen, not per sector, so zooming out never adds more. Small rectangles or
  pictures, not a gradient each. Leave them out when they're too small to see.

### Pictures in memory
- **All art goes into one big picture (an atlas)** when the game loads (`engine/assets.ts`): the browser doesn't have to switch
  between pictures. Animations are strips of frames in one file, named in the manifest.
- **What counts is the size in pixels, not the file's size:** each pixel takes 4 bytes once loaded. A full phone screen is about 12 MB.
- **Repeat a small seamless tile** rather than keep a full-screen picture.
- **Let go of big pictures that aren't in use** (`freeWhenIdle` in `engine/idle.ts`, after 5 seconds), and limit every store of
  kept pictures. Phones close pages that use too much memory.

### Heavy work
- **Off the main thread:** seconds-long jobs (a new planet, the nebula) go to a background worker (`engine/jobs.ts`).
- **Or in pieces:** a strip or a few rows a frame, with the old picture showing until the new one is whole.
- **Look up, don't work out:** tables for the globe's curve and light. Keep totals until something changes.
- **Don't compare everything with everything.** Look only at the sectors nearby. For enemies and towers, use what's ready:
  `spatial.ts` (what's near), `flowfield.ts` (shared routes), `engine/pool.ts` (reused shots and effects).

### Detail by distance
- **Every detail gets a zoom it starts at,** as a number in `config.ts` (`minTilePx`, `sunlight.onBuildingsZoom`).
- **Zoomed out shows the most things at once,** so it needs simpler drawing, not the same drawing smaller.
- **Mind that phones are sharp:** `tileSize * worldScale` counts the frame's pixels, and is the same at Area and Station on an
  iPhone. To tell those zooms apart, compare with `renderer.scaleForStep(step)`.

## What we found

Measured in the test browser at iPhone 13 size, which has no graphics card: compare before with after, don't read them as phone times.

| When | What was slow | What we did | Result |
|---|---|---|---|
| Dec 30 | Haze: a small picture stretched over the whole map with `'high'` smoothing | Only the part on screen, `'low'` | 20 → 5 ms a frame |
| Dec 30 | Shadows on buildings: up to 184 spare pictures a frame (91 buildings, afternoon) | One kept shade per building | 20 → 1 ms a frame |
| Dec 30 | The two together, at Region and Area by day | | 14-20 → 29-30 frames a second |
| Dec 30 | The same shade, too small to see when zoomed out | Only from Station zoom in | 65-85 fewer drawings a frame |
| Dec 23 | Globe standing still | Fewer redraws, half-size frame, nebula on its own worker | 64% → 11% of one core |
| Dec 23 | Globe turning | The same | 90% → 40% of one core |
| Dec 22 | Memory, zoomed out on the globe | Big pictures let go when unused, sparse blocks | 184 → 159 MB |
| Dec 22 | Memory, close up after visiting the globe | The same | 162 → 106 MB |

Also done, without a number of its own: drawing only on change, chunks of land kept as pictures, the far land as one small picture
(about 1 MB), the slime's stain and glow only inside the box round the slime, only the slime pictures whose tubes changed, the lens
frost as a 256x256 tile, the globe's surface in strips, art in one atlas, 30 frames a second to start with on phones.

**What costs most now** (same save, Region and Area): the night layer (6-7 ms), the slime's glow at Region (6), haze (5), the
detailed land at Area (5-9), water at Area (3-4), rain (2-3). Look here first if a phone is still slow.

**Not confirmed yet:** the December 30 changes on a real iPhone.

## How to measure

The `/framerate` skill (`.claude/skills/framerate/`) has the scripts for this and the steps in order. Ask the user before running
the game (`docs/testing.md`).

1. **Use the worst case, not a new game:** a large station, or a copy of the player's save. By day, in the afternoon and at night, at
   each zoom: some costs only exist in one of them.
2. **Time each layer by itself,** finishing its painting before stopping the clock (read one pixel back). Otherwise the cost shows up
   later, under whatever comes next: usually the final copy to the screen.
3. **Count too:** drawings a frame, and spare pictures painted and drawn again in the same frame. Counts hold on every device.
4. **Measure before changing anything,** change one thing, measure again.
5. **Compare still pictures** from before and after, so a gain in speed doesn't quietly change the look.
6. **The phone has the last word.** The test browser isn't Safari. Options has the FPS meter: green is frames, orange is how busy the
   game's own code is. Low frames with a low orange number point to painting, not to the rules.

Add each new finding to the table above, with its numbers.
