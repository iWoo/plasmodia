---
name: gif
description: Films the running game as an animated GIF, in a separate test game, from a description of what should be in it (/gif a siphon from sunrise to sunset, 6 x 6 sectors). Use when the user types /gif or asks for a GIF or a short clip of something in the game.
---

# Making a GIF of the game

What the user wrote after `/gif` is what to film. Asking for a GIF is also the yes to run a test game for it: it's a new game of its own,
and nobody's save is touched. The dev server must be running (`npm run dev`; don't start a second one), and don't edit `src/` while it films.

1. **Work out the scene:** what's in the middle, how many sectors wide and high, when it starts and ends, how fast.
   - **If the user didn't say how long or how fast, ask before filming,** once, with the choices worked out. For example, a full day is
     300 s at normal speed: "10 s at 30x, 20 s at 15x, or the whole 5 minutes?" Recommend one.
   - Choose the rest sensibly (size, zoom, pictures a second), and say what you chose.
2. **Write a small scene file in the scratch folder** (not the project). Its parts are at the top of `film.mjs` and
   `game.mjs` (the only file that knows this game); an example is `example-scene.mjs`. For setting things up (buildings, time of day,
   research), use the helper `t`: `docs/testing.md`.
   Show the game as it is. If anything was changed for the film (speed, brightness, a rule), say so to the user.
3. **Try it first:** `node .claude/skills/gif/film.mjs <scene.mjs> --try` films six moments only, into one picture, `sheet.png`. Look at it:
   is the right thing in the middle, in the light, not covered, and **plain to see**?
   It also prints the GIF's length and a guess of its file size. **A `WARNING`** (over 45 s, 800 pixels wide or 9 MB) means: don't film
   it like that. Change the settings (speed, sectors, pictures a second, width) until it fits, and say what you changed. If that would lose
   what the user asked for, ask; `--large` films it anyway, only after a yes.
   Length by itself is fine when the file is small (the user, 2027-01-01). What to avoid is a file too big for Discord, or a GIF so slow
   that it's dull: if the six moments look nearly the same, speed it up or start later, and try again.
4. **Film it:** the same without `--try`. Over about a minute of filming, run it in the background.
5. **Look at the new `sheet.png`,** and at single pictures where something small matters. Make sure that what the user asked for can be seen.
6. **Where it goes:** `screenshots/gifs/<name>.gif` (on this computer only, not in git). One made for a preview page goes in that page's
   folder instead (`out` in the scene). It never replaces an older GIF unless told to (`--replace`).
7. **Show it:** send the file to the user, with its length, size, speed, and what to look for. Discord takes up to 10 MB without Nitro: for
   a smaller file, film fewer sectors, fewer pictures a second, or a shorter time.

A way of filming that worked and would help again goes into `film.mjs`, not into a script that's thrown away.
