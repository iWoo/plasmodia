# Game starter

A tiny working game to build on: walk around and collect coins.

## Start a new game
1. Copy this folder and rename it.
2. Open it in VS Code and choose **Reopen in Container** (Docker Desktop must be running).
3. In the terminal: `npm install`, then `npm run dev`, then open http://localhost:5173.
4. Change the name `plasmodia` in `package.json` and `src/engine/settings.ts`, and the title in `index.html`.
5. Fill in "The game" at the top of `CLAUDE.md`.
6. Run `git init`, then set your git name and email.

The template is for 2D pixel-art games. `npm run make-art` and `npm run make-sfx` recreate missing placeholder files.
Publishing is off until you run the workflow in `.github/workflows/deploy.yml` by hand.
