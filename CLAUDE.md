# Project notes for Claude

## Design Brief
- **Pitch:** Industry and wars have left a number of ravaged, inhospitable planets. Your job in this hybrid idle-incremental and tower defense game is to recover and restore the worlds. Manage a base, clean up the environment, survive planetary hazards, and automate resource chains to terraform and undo the damage.
- **Core Loop:** Extract & refine resources from environment and wrecks -> Build/upgrade defenses & terraforming rigs -> Survive periodic enemy waves & environmental hazards -> Advance Recovery Index (0% -> 100%) to unlock new tiers of upgrades -> Prestige/expand when scaling walls hit.
- **Win / Milestone Condition:** Reaching 100% Recovery Index (Atmosphere, Soil, Water, Temperature, Biomass) stabilizes the world and unlocks progress to a new planet.
- **Expedition end/Failure State:** Losing your Command Center to enemies or hazards restarts with a new CC on the same planet, wiping out your resources and resetting enemy hazards, but never planet recovery progress.

- **Progression:** many resources and layers feed a deep tech tree of choices, from human-grounded tech to exotic alien tech. Progress does not continue offline until upgrades unlock it.
- The user is new to coding. Explain in plain language. Keep changes small.

## Stack
TypeScript + React + Vite, with a small homemade 2D pixel-art engine. No game engine library. Never introduce deprecated syntax or unapproved external libraries.

## Architecture & file structure
- Keep simulation logic completely decoupled from rendering and UI so idle ticks and combat run deterministically.
- `src/engine/`: reusable engine. It works; only read the file you need. Never import from `src/game/` here.
  `crt.ts` (old-TV effect) and `glow.ts` are optional and not set up.
- `src/devtools/`: reusable Look window, tuning page and FPS meter. Never import from the game here either; this game's tabs, slider ranges and descriptions are in `src/tuning/`. The starter template (`pixel-game-starter/`, its own project) has copies of `engine`, `devtools` and `kit`: `docs/plans/starter-template.md`.
- `src/kit/`: reusable interface parts (the Options menu, remembered settings, rolling numbers, the drawer along the top, hiding the interface) and the basic styles (`kit.css`; this game's own are `src/index.css`). Never import from the game here; this game's own menu is `src/OptionsPanel.tsx`.
- `src/game/config.ts`: **Single source of truth** for all balance numbers (costs, scaling exponents, wave formulas, hazard timers, terraforming thresholds)
- `world.ts`: rules, no drawing. `render.ts`: drawing. `Game.ts`: connects them.
- `src/App.tsx`: the canvas and on-screen text.
- `public/assets/manifest.json`: names -> art and sound files. Code uses names only.

## Rules
- Art must be easy to swap: image files and the manifest, no shapes hard-coded in game logic, collision sizes separate from image sizes.
  Exception: effects drawn in code (slime, steam, sun, sky) are fine when they look or run better, if the pixel-art style stays consistent and their numbers are in `config.ts`.
- `npm run dev` -> http://localhost:5173. Keep polling in `vite.config.ts` (Windows folder shared into Docker).
- **Plan First:** Before editing code, output a 3-to-5 bullet plan naming the exact files you will touch and any balance values affected.
- **Imperative** ("add stars"): post the plan, then do it. If it changes gameplay, balance, controls or saves, wait for a yes first.
- **Question** ("can the stars show here too?"), or anything that could be one: answer and offer the change; no edits or commits until told to go, even for cosmetic changes.
- **Respect Untouchables:** When adding new buildings, hazards, or UI polish, **do not alter** core tick rates, wave escalation curves, camera/input controls, or existing layout unless explicitly asked.
- Ignore the device's Reduce Motion setting (no `prefers-reduced-motion`): animations the user asked for play everywhere, phones too. Raise any concern in words instead.
- Never run the game to test it (screenshot tool, rule simulations) unless the user says yes. When a test would help, suggest it and ask.
  When allowed, first read `docs/testing.md`: its rules, and the shared helper `tools/game-test.mjs` (opens the game, sets up a station, aims, waits). Use it instead of writing that again.
  For a quick picture: `node tools/screenshot.mjs --out screenshots 'wait:1500' 'shot:game'`. Add `--mobile` for an iPhone 13 (touch steps: `tap`, `touchdrag`, `pinch`). `--profile <dir>` keeps the save between runs (end with `reload`).
- Before finishing: `npm run build` (it checks the language files too; after changing what saves hold, also `npm run check-saves`). Commit when it works. Push or publish only when asked.
- Publishing (only when asked): first turn CHANGELOG.md's "Unreleased" into `## vN (date)`: succinct but complete, for players. N = `git rev-list --count HEAD` after committing it. The deploy workflow then makes the GitHub release and the Discord post (secret DISCORD_WEBHOOK_URL). A fault that can ruin progress: when the user says so, also fill in `critical-update.json` (`safeFrom`: the first safe build; `why`: one sentence, en and fr), which makes older open games save and reload; leave it there afterwards. Custom notices instead: `docs/announcements/*.md` (≤2000 chars), deploy with `-f discord=false`, then run `discord-post.yml` per file.
- Statistics on making the game: `npm run stats` (just before each publish, committed with the changelog; or when asked) updates `previews/stats/`, made from `tools/dev-stats.html`. It's online, so counts only, never chat text or anything private.
- **Speed:** before adding or changing visuals, effects, animations or systems that run all the time, read `.claude/skills/framerate/best-practices.md`, answer its questions in the plan, and warn about costly choices. What we found in this game is in `docs/optimization.md`: add new findings to its table. A way that worked is used in similar places too, without being asked (the user, 2027-01-01), as long as it looks the same and a measurement shows it helps: the game will get far more buildings and enemies.
- The dev container's firewall only allows npm, GitHub and Claude.

## Decisions
(Short, one line each. This file is read in every session, so keep it small; put long plans in `docs/`.)
- Game design (what's built, what's decided, open questions): `docs/design.md`. Keep it up to date.
- Words, in the game, the code and when talking about it: expedition (not run), field station (not colony; `station` in code), Restoration Program (all of a planet's expeditions), Deploy (not restart), Plasmodia (the first planet), Cortex (the orbiter's column for fitting chips; same in French), sector (what players read for a tile; French secteur), Spin (a day on a planet; French Rotation). Scientific, not military.
- Ideas for later: `private/journal.md` (its top says how to add and review notes). `private/` is the private repository `plasmodia-vault`, ignored by this one: commit and push it there right after each change (missing: `gh repo clone iwoo/plasmodia-vault private`). Never copy its notes into this public repository. Anything the user calls a spoiler or private goes there too: notes in `private/notes/`, preview pages in `private/previews/` (not in `lab/pages.js`). "Journal" or "note this for later" means that file; when work finishes a note or reaches its "Bring up when", tell the user.
- What waits for the user (choices, things only they can test): `private/waiting.md`. Update it, commit and push there, whenever something is added or settled; "what's waiting?" means: show it, short. Without being asked: at the end of the first reply of a session, and when a larger piece of work is finished, say in one line how many things wait and which matters most (not in between, and not if nothing waits).
- To test slow things (slime), press F to toggle 20x time (dev and published builds). To test later stages: Options → Jump to stage (dev server only; never touches the player's save: `docs/testing.md`).
- Tuning page: http://localhost:5173/tuning.html, also online (https://iwoo.github.io/plasmodia/tuning.html); in-game, the Look settings tab on the right edge (on phones, Options → Look settings) tunes the nebula, console, sun & lens live (tabs: `src/tuning/look.ts`; describe new settings in `src/tuning/descriptions.ts`). An attached `plasmodia-tuning-*.json`, or a pasted "Apply these tuning changes" list, means: apply the changes to `config.ts` (check `from`/`was` still matches).
- The Manual: http://localhost:5173/manual.html (online too), a page under Tuning: how each group of mechanics works, a tab each, with its settings. Text in `src/tuning/manual/` (numbers from CONFIG): when a rule changes, change its text there too; new settings go under a tab (folders make themselves: `src/tuning/folders.ts`). Spoilers already in the game: list them in `src/tuning/spoilers.ts`, they stay covered. Online, so no secrets, not even covered.
- Plasmodia Research Lab: http://localhost:5173/lab/index.html, also online (https://iwoo.github.io/plasmodia/lab/): the one place that lists the tools and preview pages, with what the project is. Plain HTML in `lab/`.
- Preview pages: when the user asks for suggestions or comparisons, build a page to try the variations and pick. Each has its own folder in `previews/` (add new ones to `lab/pages.js`, then `npm run lab-thumbs -- <id>` for the picture), plain HTML and JavaScript with its own copies of everything: nothing from `src/` or `public/`. Keep them for good. Each deploy also puts them online (https://iwoo.github.io/plasmodia/previews/), so nothing private in them; every page needs the `noindex` tags and the line `Lab / Page · Build N` at its top left (copy both from `previews/zoom-control/index.html`; the build checks), and nothing in the game links to them, the lab or the tuning page. People without the project use them online, so each must be complete on its own: every control, and a copy button whose text says it all. Moving clips are GIFs, for sharing (`tools/make-gif.mjs`). A sound added to the game also goes on the Sounds page (`previews/sounds/recipes.js`).
- Map wraps left-right (800 across x 400 down). Positions, neighbours, ranges, projectile aim and enemy paths must use `src/game/grid.ts` (wrapX, deltaX, distance, neighbours), never plain subtraction.
- Words a player reads: new ones always go in `src/lang/en.json`, with a note for the translator, and are shown with `t('name')` (`src/lang/text.ts`), never while a file is first read. Whole sentences, never glued pieces. Older text moves there step by step: `docs/plans/localization.md`. The localization page, http://localhost:5173/localization.html (online too), shows all of it; pasted "Apply these text changes" means: save it to a file and run `node tools/apply-texts.mjs <file>`. When changing French by hand, also put the English it's from in `src/lang/made-from/fr.json`.
- Saves: `src/game/save.ts` (what's in them), `src/engine/saves.ts` (storing them). When adding to `World`, also save and load it there. Changes that affect old saves or force a new planet are fine for now (the user is the only player); convert when it's simple.
- Terrain with height levels: built and in play. Notes: `docs/plans/terrain-heights.md`.
