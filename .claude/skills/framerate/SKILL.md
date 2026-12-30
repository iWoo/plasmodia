---
name: framerate
description: Measure what slows the game's drawing (each layer, by zoom and time of day, at iPhone 13 size) and compare pictures before and after a change. Use when the player reports low FPS or stutter, before and after an optimization, or to check what a new visual effect costs.
---

# Measuring the frame rate

1. **Read `docs/optimization.md`**: what we know already, and what usually costs most.
2. **Ask before running anything** (project rule), unless the user has just said yes to these tests. Say what it checks. It uses a
   separate test game: nobody's save is touched. The dev server must be running (`npm run dev`; don't start a second one).
3. **Look at the code first** for a likely cause, and at when it's slow: which zoom, day or night, rain, how large a station.
4. **Measure before changing anything.** With the player's save if there is one, else the late stage with slime and rain:

   ```sh
   node .claude/skills/framerate/measure.mjs layers [save.json]             # about a minute
   node .claude/skills/framerate/measure.mjs pictures <folder>/before [save.json]
   ```

   `layers` gives the milliseconds a frame for each layer, how many pictures it draws, and `spare`: pictures painted and then drawn in the
   same frame (very slow on phones, even when they look cheap here). Narrow it with `--zooms=8px,16px --times=noon,afternoon,night`.
5. **Plan, then change one thing at a time.** Same look unless the user agrees to another one.
6. **Measure again**, and check the look:

   ```sh
   node .claude/skills/framerate/measure.mjs pictures <folder>/after [save.json]
   node .claude/skills/framerate/measure.mjs compare <folder>/before <folder>/after
   ```

   Look at the pictures yourself wherever more than a few pixels changed, and explain the difference.
7. **Add the finding to the table in `docs/optimization.md`**, with its numbers, and update "What costs most now".
8. **Report in plain words**: before and after, what changed in the look, and that a real iPhone has the last word (the test browser has
   no graphics card and isn't Safari). Ask for the green FPS and orange CPU numbers from the phone.

Put pictures in the scratchpad folder, never in the project. Never commit a player's save. Don't edit files in `src/` while it runs.
