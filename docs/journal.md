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

## Done

(None yet.)
