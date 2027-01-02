# Starter template for new games

Goal: a separate GitHub repository marked as a template, so a new game (of any kind) starts with what
was learned here: small, safe saves, low battery use, and live tuning of how things look. The parts
are separated in Plasmodia first, so it keeps proving that they work. Nothing in `src/engine/`,
`src/devtools/` or `src/kit/` may import from the game (`npx eslint .` reports it).

## Separated (2026-12-24)
- **Saves** (`src/engine/`): `saves.ts` (latest save, backups, damaged saves kept, things that never change stored once in two copies, room made when storage is full), `pack.ts` (small packing, check codes), `saveFile.ts` (export, import, the phone's share sheet). The game supplies two functions: world to text, and text to world.
- **Developer settings** (`src/devtools/`): the Look window (`LookPanel.tsx`, `look.ts`), the tuning page (`tuningPage.ts`), slider guessing (`settings.ts`), descriptions read from the config's comments (`docs.ts`), the FPS meter. The game supplies its `CONFIG` and, in `src/tuning/`, its tabs (`look.ts`), slider exceptions (`hints.ts`), descriptions, and tuning page (`tuning.ts`).

- **Battery and speed** (`src/engine/`): `frameRate.ts` (the player's limit, a lower start on phones, the boost while something moves or they're active), `redraw.ts` (draw only when the picture would change), `idle.ts` (free big pictures when unused), `jobs.ts` (slow work in background workers), `loop.ts` (fixed game steps, `LoopMeter` for the FPS meter). The game supplies its limits, whether its view is moving, a signature of what the picture depends on, and its worker file.
- **Options** (`src/kit/`): `options.tsx` (the Save and Options buttons, the menu, and ready-made sections: interface size, frame rate, sharpness, controls, backups, export and import; plus parts for a game's own: section, choices, switch, a red button that asks first) and `useSaved.ts` (settings remembered in the browser). The game supplies the order, its own sections and its words (`src/OptionsPanel.tsx`).
- **Interface** (`src/kit/`): `useIdleUi.ts` and `UiSwitch.tsx` (the interface fades out when nothing is touched, or when switched off), `Odometer.tsx` (numbers that roll up), `kit.css` (basic text, panels and buttons, and the styles of all of `src/kit/`), `src/devtools/look.css` (the Look window and FPS meter). The game supplies when to hide and after how long, its speeds as CSS variables (`src/uiLook.ts`), and its own styles, loaded last (`src/index.css`).

Everything planned is separated.

## The template: built (2026-12-24)
`pixel-game-starter/` in this folder, a project of its own with its own git history (Plasmodia ignores it). It has a tiny example game (windmills on a field), the reusable folders, workflows, tools, a CLAUDE.md with the working rules, and `START-HERE.md`. On GitHub: https://github.com/iWoo/pixel-game-starter (public since 2027-01-02, MIT licence, marked as a template; it started again there with a fresh history). Anthropic's dev container isn't part of it: its `.gitignore` leaves `.devcontainer/` out, and `START-HERE.md` says where to get it.

**Keeping it up to date:** `src/engine/`, `src/devtools/` and `src/kit/` are the same files in both, except `GAME_ID` in `src/engine/settings.ts` (here `plasmodia`; it was `my-game` until v245, moved by `src/game/oldName.ts`). After improving one here, copy it over (not `settings.ts`), build there, and push it when asked.

**The workshop (2026-12-27; called the lab until 2027-01-02):** the template starts with a workshop page (`workshop/`, like this game's `lab/`), an example preview page to copy (`previews/windmill/`, whose `choices.js` has the controls and the copy button), `tools/workshop-thumbs.mjs`, the build's checks, and the rules for them (its `CLAUDE.md` and `docs/workshop.md`). `src/devtools/` was copied over the same day. `src/kit/` and `src/engine/storage.ts` here have since gained things the template doesn't have (`Drawer.tsx`, volume sliders, translated words, test games in memory).

**Sounds (2026-12-27):** the template has the sound engine (`sound.ts`, `synth.ts`, `soundTune.ts`, `stream.ts`: the same files), the Sounds page with one example sound and the general sets, and `npm run check-sounds`, which compares the page's copies with the game's.

**Speed (2026-12-30):** the template has the `/framerate` skill (`.claude/skills/framerate/`), its line in `CLAUDE.md`, and an empty `docs/optimization.md`. `SKILL.md`, `best-practices.md` and `measure.mjs` are the same files in both; `game.mjs` is each game's own.

## Still to do
- Copy over the rest that `src/kit/` gained, above all the volume sliders.
- Try it on a real phone. (Checked in a test browser at desktop and phone sizes, 2026-12-24: all passed.)
