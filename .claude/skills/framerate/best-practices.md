# Best practices for a fast 2D game

For a game drawn on a canvas in the browser, that has to run on a phone. Learned by measuring, and written to be read by a designer too.

**The one idea behind most of it:** a frame is a budget. At 30 frames a second, everything has to fit in **33 ms** (at 60, in 16.7): the
rules, the drawing, the interface. Nothing is "slow" by itself. It's slow because of how many pixels it touches, times how often.
As a guide, a new visual should cost about 1 ms. Above 3 ms, it needs a good reason or a cheaper way.

## Questions to answer first

1. **How many pixels does it touch?** A phone's screen has about 3 million, and every layer that covers it touches them all again.
2. **How often does it change?** Every frame, a few times a second, or only when something happens?
3. **Does it force new frames?** Something that always moves stops the game from resting, and everything else is redrawn with it.
4. **What does it cost in the worst case?** The largest base, the worst weather, the most enemies, on a phone.
5. **From which zoom can it be seen?** Closer in than that: draw it. Further out: skip it.
6. **What can be kept instead of made again?**
7. **How much memory does it hold,** and who lets go of it?

## Draw less often
- **Only draw when the picture would change.** Keep a short "signature" of everything the picture depends on, and skip the frame while
  it's the same. *Why:* a frame that isn't drawn costs nothing, and the phone stays cool. Hot phones slow themselves down.
- **Slow things get slow clocks.** Drifting haze is as good at 5 steps a second, a slow globe at 20, numbers in a panel at 10.
- **Only while it's on screen.** An animation nobody can see shouldn't ask for new frames.
- **Count the frames that are really drawn.** Two clocks that don't line up, or one forgotten animation, can double them unnoticed.

## Make once, keep, reuse
- **Paint into a kept picture, then copy that.** Remake it only when what it's made from changes, and only the part that changed.
  *Why:* copying is the one thing browsers do very fast.
- **Choose what it's made from with care.** Rounded to whole pixels, a shadow's picture lasts for minutes. With the sun's exact
  position in it, it's remade every frame, and keeping it gains nothing.
- **Never paint a small spare picture and draw it at once, over and over in one frame.** *Why:* each time, the browser has to stop,
  finish that picture and hand it over. A hundred of those can cost more than the rest of the frame. One kept picture per thing instead.
- **One picture beats hundreds of pieces.** Land far away as one small picture, instead of hundreds of blocks placed every frame.

## Fewer pixels
- **Layers over the whole screen cost the most,** above all see-through and blended ones (glow, fog, night). They cost the same where
  there's nothing to see: limit them to the box that has something in it.
- **Soft or chunky pictures can be made small and enlarged.** Fog, glow and a pixel-art planet lose nothing at half size, which is a
  quarter of the pixels. But draw only the part that's on screen.
- **Sharpness counts double:** twice as sharp is four times the pixels. Offer the player a lighter setting.
- **Don't clear or fill what will be covered anyway.** A black fill under a full picture is a whole layer for nothing.

## Smoothing
- **Use the lightest smoothing for soft pictures that are enlarged** (`imageSmoothingQuality = 'low'`). It looks the same there, and
  `'high'` takes several times longer. It's easy to forget, because nothing looks wrong.
- **Pixel art at its own size needs none.** Copied straight across, it's sharper and quicker. Even stretching by one pixel costs.

## Art or code?
- **Neither is slow in itself. What counts is what happens each frame.** Copying a finished picture is cheap, whether it came from a
  file or was drawn by code once and kept.
- **Costly if repeated each frame:** working out every pixel, gradients, thick lines, blurs, blending, cutting to a shape. Draw them
  once into a kept picture.
- **Particles** (rain, steam, sparks): a set number per screen, never per tile, or zooming out adds more. Small rectangles or
  pictures, not a gradient each. Leave them out when they're too small to see.

## Pictures in memory
- **Put all art in one big picture (an atlas or sprite sheet).** *Why:* switching between pictures costs time. Animations are strips
  of frames in it.
- **What counts is the size in pixels, not the file's size.** Each pixel takes 4 bytes once loaded, however small the file. A full
  phone screen is about 12 MB.
- **Repeat a small seamless tile** rather than keep a picture as large as the screen.
- **Let go of big pictures that aren't in use,** and limit every store of kept ones. *Why:* phones close pages that use too much memory,
  without a warning.

## Heavy work
- **Off the main thread:** jobs of a second or more go to a background worker, so the game keeps moving.
- **Or in pieces:** a few rows a frame, with the old result showing until the new one is whole. One long frame is felt as a stutter
  even when the average is fine.
- **Look up, don't work out:** tables for anything curved or repeated. Keep totals until something changes.
- **Don't compare everything with everything.** 100 towers and 1,000 enemies is 100,000 checks: look only at what's nearby.
- **Reuse things that come and go** (shots, sparks) from a pool. *Why:* the browser cleans up thrown-away ones when it likes, and the
  game stutters while it does.
- **Rules don't need the frame's speed.** Growth, research or income can run a few times a second.

## Detail by distance
- **Every detail gets a zoom it starts at,** as a number in the settings.
- **Zoomed out shows the most things at once,** so it needs simpler drawing, not the same drawing smaller.
- **Phones are sharp:** the same view has 9 times the pixels of an old screen. Check what "small" means there.

## Measuring
- **Measure, don't guess.** The cause is often somewhere else than it seems.
- **Use the worst case, not a new game,** at each zoom and time of day: some costs only exist in one of them.
- **Time each layer by itself, and make the browser finish it before stopping the clock** (read one pixel back). Drawing is put off:
  otherwise the cost shows up under whatever comes next.
- **Count too:** drawings a frame, spare pictures, frames a second. Counts hold on every device, milliseconds don't.
- **Change one thing, then measure again,** and give the change in %: 20 to 5 ms is 75% less. Percentages of a layer aren't percentages
  of the frame: 90% off something that took 1 ms gains nothing you can feel.
- **Compare still pictures** from before and after, so speed isn't bought with looks by accident. And watch for shortcuts that only
  hold on one screen size.
- **The player's own phone has the last word.** Low frames with little work in the game's own code point to painting, not to the rules.
- **Stop when it's fast enough.** Each trick makes the code harder to change. Keep the ones that gave a gain you can measure.
