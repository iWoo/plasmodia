# Project notes for Claude

## About
- The game: sci-fi idle/incremental colony builder on a grid: colonize and terraform an alien planet. Many resources and progression layers feed a deep tech tree of choices,
  starting with human-grounded tech and ending in exotic alien tech. Short tower-defense interludes. Progress does not continue offline until upgrades unlock it.
- The user is new to coding. Explain in plain language. Keep changes small.

## Stack
TypeScript + React + Vite, with a small homemade 2D pixel-art engine. No game engine library.

## Where things are
- `src/engine/`: reusable engine. It works; only read the file you need. Never import from `src/game/` here.
  `crt.ts` (old-TV effect) and `glow.ts` are optional and not set up.
- `src/game/config.ts`: every tuning number. `world.ts`: rules, no drawing. `render.ts`: drawing. `Game.ts`: connects them.
- `src/App.tsx`: the canvas and on-screen text.
- `public/assets/manifest.json`: names -> art and sound files. Code uses names only.

## Rules
- Art must be easy to swap: image files and the manifest, no shapes hard-coded in game logic, collision sizes separate from image sizes.
  Exception: effects drawn in code (slime, steam, sun, sky) are fine when they look or run better, if the pixel-art style stays consistent and their numbers are in `config.ts`.
- `npm run dev` -> http://localhost:5173. Keep polling in `vite.config.ts` (Windows folder shared into Docker).
- Never run the game to test it (screenshot tool, rule simulations) unless the user says yes. When a test would help, suggest it and ask.
  The tool, when allowed: `node tools/screenshot.mjs --out screenshots 'wait:1500' 'shot:game'`. Add `--mobile` for an iPhone 13 (touch steps: `tap`, `touchdrag`, `pinch`). `--profile <dir>` keeps the save between runs (end with `reload`).
- Before finishing: `npm run build`. Commit when it works. Push or publish only when asked.
- Publishing (only when asked): first turn CHANGELOG.md's "Unreleased" into `## vN (date)`: succinct but complete, for players. N = `git rev-list --count HEAD` after committing it. The deploy workflow then makes the GitHub release and the Discord post (secret DISCORD_WEBHOOK_URL). Custom notices instead: `docs/announcements/*.md` (≤2000 chars), deploy with `-f discord=false`, then run `discord-post.yml` per file.
- The dev container's firewall only allows npm, GitHub and Claude.

## Decisions
(Short, one line each. This file is read in every session, so keep it small; put long plans in `docs/`.)
- Game design (what's built, what's decided, open questions): `docs/design.md`. Keep it up to date.
- To test slow things (slime), press F to toggle 20x time (dev and published builds).
- Tuning page: http://localhost:5173/tuning.html (dev only). An attached `plasmodia-tuning-*.json`, or a pasted "Apply these tuning changes" list, means: apply the changes to `config.ts` (check `from`/`was` still matches).
- Map wraps left-right (800 across x 128 down). Positions, neighbours, ranges, projectile aim and enemy paths must use `src/game/grid.ts` (wrapX, deltaX, distance, neighbours), never plain subtraction.
- Saves: `src/game/save.ts`. When adding to `World`, also save and load it there (old saves must still load).
- Terrain with height levels: built and in play. Notes: `docs/plans/terrain-heights.md`.
