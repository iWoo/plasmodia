---
name: framerate
description: Best practices for a fast 2D canvas game, and scripts that measure what slows its drawing (each layer, by zoom and time of day, at phone size) and compare before with after, with the change in %. Use before adding a visual effect or a system that runs all the time, when the player reports low FPS, stutter or a hot phone, and before and after an optimization.
---

# Keeping the frame rate high

In this folder:
- `best-practices.md`: the questions to answer before adding something, and the principles, each with its reason. True for any game.
- `measure.mjs`: the measuring. The same for every game.
- `game.mjs`: the only part that knows this game: how to open it, its views, its layers.

What was found in this game, with numbers: `docs/optimization.md`.

## Before adding something new
Read `best-practices.md`, put the answers to its questions in the plan, and say so if one is a worry. The user is learning game design:
say why in a sentence or two, in plain words.

## When something is slow
1. **Read `docs/optimization.md`**: what's known already, and what costs most.
2. **Ask before running the game,** unless the user has just said yes to these tests. Say what it checks. It uses a separate test game:
   nobody's save is touched. The dev server must be running (`npm run dev`; don't start a second one).
3. **Look at the code first** for a likely cause, and at when it's slow: which zoom, day or night, how much is on screen.
4. **Measure before changing anything,** with the player's save if there is one. Otherwise make one
   first, and use it for before and after: a test game's map is a new one each time. Folders go in the scratch folder, not the project:

   ```sh
   node .claude/skills/framerate/measure.mjs save <folder>/save.json                 # only without a player's save
   node .claude/skills/framerate/measure.mjs layers <folder>/before [save.json]     # about a minute
   node .claude/skills/framerate/measure.mjs pictures <folder>/before [save.json]
   ```

   For a freeze while the game opens: `measure.mjs opening <folder>` (the longest frames, and what ran in each).

   `layers` gives the milliseconds a frame for each layer, how many pictures it draws, and `spare`: pictures painted and then drawn in
   the same frame (very slow on phones, even when they look cheap here). Narrow it with `--zooms=` and `--times=`.
5. **Plan, then change one thing at a time.** Same look unless the user agrees to another one.
6. **Measure again** into `<folder>/after`, then:

   ```sh
   node .claude/skills/framerate/measure.mjs compare <folder>/before <folder>/after
   ```

   It prints a table with a **Change** column in %, and how much of each picture looks different. More frames are better, fewer
   milliseconds are better. Look at the pictures yourself wherever more than a few pixels changed, and explain the difference.
7. **Show the user the table,** with the Change column, and what it means for the game.
8. **Add the finding to `docs/optimization.md`**, with its numbers and %. A lesson that would help any game also goes in
   `best-practices.md`.

**Keep the tools.** A new way of measuring that worked goes into `measure.mjs` or `game.mjs`, not into a script that's thrown away.

## In another project
Copy this folder, then rewrite `game.mjs` (its top lists what `measure.mjs` needs from it). It needs `playwright-core` and a Chromium
(`CHROMIUM_PATH`). Start `docs/optimization.md` with an empty table: When, What was slow, What we did, Before, After, Change.
Add this line to its `CLAUDE.md`:

> - **Speed:** before adding or changing visuals, effects, animations or systems that run all the time, read `.claude/skills/framerate/best-practices.md`, answer its questions in the plan, and warn about costly choices. What was found in this game is in `docs/optimization.md`: add new findings to its table.
