# Testing the game

**Only run a test when the user has said yes.** Suggest it, say what it checks, and ask.
Tests run in an invisible browser with a new game of their own: nobody's save is touched.

## Rules

They come from mistakes that kept coming back in about 450 earlier runs. The helper does those marked (helper).

1. **Aim by name, not by guess** (helper). Buttons by their exact name; map positions from the tile and the zoom of that moment.
2. **Check what's under the mouse** before clicking, dragging or scrolling (helper). Turn the wheel over empty map, never over a panel.
3. **Wait for the thing itself** (helper), such as "the zoom has stopped", not a fixed number of seconds. Make sure the sign you wait for isn't already true beforehand.
4. **Check the starting conditions first** (helper): time of day, zoom, building finished, Command Center standing. Stop if they're wrong.
5. **Test rules without the screen**, and use the screen only for looks and controls. Separate short runs, side by side.
6. **Use the game's own copy** of its code and settings (helper: `t.rules`). Importing `/src/game/x.ts` directly can give a second copy that the game doesn't use.
7. **When a check fails, first find out whether the game or the test is wrong**, before changing either. Look at the picture of that moment (helper: `fail-N.png`, `stuck.png`).
8. **Rerun only the failed part** while fixing, then everything once at the end.

Also good to know:
- Daylight stops the slime spreading: test slime at night.
- The weather's shapes are worked out a little at a time: a heatwave put in by hand has no warning until `ice.readyWeather(w)` has run a few times.
- Long stretches need `protect`, or the Command Center may fall.
- The test browser has no graphics card: compare times before and after, never trust them as such. It can't hear sound either.
- Saving a file in `src/` during a test reloads the page: don't edit while one runs.

## The helper: `tools/game-test.mjs`

Needs the dev server (`npm run dev`). Test scripts themselves go in the scratchpad folder, not in the project.

```js
import { openGame, openPage, finish } from '/workspace/tools/game-test.mjs';

const t = await openGame({ screen: 'phone', name: 'phone', shots: folder }); // computer (1920x1080), phone, sideways
await t.station({ time: 'night', techs: ['climate'] });  // full stores, no weather unless weather: true
const mine = await t.build('mine');                      // near the Command Center, and finished
await t.zoom('32px');                                    // the zoom levels, by pixels per tile
await t.goTo(mine);
await t.clickBuilding(mine);                             // stops if another one gets selected
await t.click(t.button('Options'));                      // the button's whole name, or a CSS selector
await t.wheel('out');
t.ok('says so', await t.sees('some text'), 'details');
const hp = await t.rules(['world'], ({ world, w, g }, tier) => world.maxHp(w, w.buildings[0]), 2);
await t.run(300, { protect: true });                     // five minutes of game time at once
await finish();
```

- **Later in the game:** `openGame({ stage: 'late', conditions: ['heat', 'slime'] })` opens partway through, in about 6 seconds and
  without the welcome screen. Stages: `early` (5 buildings, 5 minutes in), `middle` (half the research, some orbiter upgrades,
  12 buildings at tiers 2 to 3, one chip each) and `late` (all research and upgrades, 40 buildings at their top tier, 3 chips each).
  Conditions: `heat`, `cold`, `rain`, `slime` (at the station's edge), `night`, `full`, `empty`, `frozen`, `warm`, `between` (expeditions).
- `t.ok` is a check. `t.need` is a starting condition: **STOPPED** means the test's set-up is wrong, **FAIL** means a check failed.
- `openPage('/previews/sounds/index.html')` opens any other page, with the same aiming and waiting.
- `t.page` is Playwright's own page, for anything else.
- Several at once: open each with its own `name` and use `Promise.all`.

`node tools/game-test-check.mjs <folder>` checks the helper itself (about a minute). Run it after changing the
helper, or when the welcome screen, zoom control or start of the game has changed.

Only part of it: `node tools/game-test-check.mjs <folder> ownGame stages`.

## Jump to stage (Options, dev server only)

The same stages, to play: `src/game/stages.ts` makes them, `src/game/testGame.ts` lists them and the conditions.
Also straight from the address: http://localhost:5173/?stage=late&with=heat,slime

- **It can't touch the player's own game.** A page with `stage` in its address keeps its saves, backups and expedition log in memory
  only (`src/engine/storage.ts`), from before anything loads. The `ownGame` check compares everything stored before and after.
  Anything new that stores progress must go through `storage()` too, never `localStorage` directly.
- Settings (volume, interface size) are shared with the player's own game.
- A stage shows that the game *works* there, not that it's fun or reachable: that takes real play.
- New research, orbiter upgrades, chips and buildings are included by themselves. New kinds of progress must be added in `stages.ts`.

For a quick picture without a script, there is still `tools/screenshot.mjs`. It doesn't get past the welcome screen by itself.
