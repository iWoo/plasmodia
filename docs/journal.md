# Planning journal

Ideas saved for a later stage. (What's already built or decided is in `design.md`.)

**Adding a note:** give it the next number, today's date, the status `waiting`, the idea in the user's own terms, and "Bring up when": the stage or change that makes it worth doing.

**Reviewing (when the user asks for the journal):** list every note with its status. Check the code and `design.md` first: mark finished ones `done (date)` and say so, and point out any whose "Bring up when" has arrived, asking whether to build it now. Keep done notes at the bottom.

**In between:** when work finishes a note or reaches its "Bring up when", tell the user and update it here.

## Waiting

### 1. Curved statistics text only on larger planets
- **Added:** 2026-12-24. **Status:** waiting
- **Idea:** in far orbit, the Last Run and All Runs statistics curve very slightly as they wrap round the planet. The curve is so slight that it looks like an alignment mistake rather than something deliberate. On small planets, justify the text regularly (straight edges). On a larger planet (a different size in tiles, so presumably larger on the Far Orbit screen) the curve would look cool: keep it there.
- **Bring up when:** planets of different sizes are added, or the far orbit statistics are next reworked.
- **Where:** `SideLines` in `src/OrbitStats.tsx` (each line starts `reach` from the planet's middle); look settings in `CONFIG.ui.orbitStats`.

### 2. Planets made from a seed
- **Added:** 2026-12-24. **Status:** waiting
- **Idea:** the same seed number always makes the same planet. Good for sharing an interesting planet ("try seed 48213"), a weekly challenge on the same planet for everyone, and finding bugs. Not for saves or moving between devices: those keep the actual land, because any change to the generator would make a different planet from the same seed.
- **Bring up when:** sharing planets or challenges come up, a second planet is added, or the terrain generator is next reworked.
- **Where:** `Math.random` in `src/game/terrain.ts` (5 places) becomes a small seeded generator, passed through `newTerrain` in `src/game/jobs.ts`; also `addHeatVents` and `addWrecks` in `src/game/world.ts` for matching vents and wrecks. Planets already started have no seed.

### 3. Tips and hints as text lines
- **Added:** 2026-12-25. **Status:** waiting
- **Idea:** we may add some tips or hints as lines of text. First example: the planet keeps turning while you wait to deploy, so it's strategic to deploy at the beginning of the day cycle rather than during the night (Solar Panels make little or nothing in the dark).
- **Bring up when:** new players' first expeditions are next worked on, another rule turns up that players wouldn't guess, or the far orbit messages are next reworked.
- **Where:** the far orbit message above the orbiter (`landing-hint` in `src/App.tsx`, first-time words in `FIRST_DEPLOY_LINES`) and the boot console's words (`src/game/bootText.ts`) already show lines like this.

## Done

(None yet.)
