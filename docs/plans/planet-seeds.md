# Planet codes and save cards: plan

Written 2026-12-28 at the user's request. **Nothing is built.** Each step waits for the user's go-ahead.

Two things to share, for two purposes:

| | Planet card | Save card |
|---|---|---|
| Holds | A 9-character code, printed on the picture | The whole game, hidden in the picture's file |
| Opens | The planet as it was at the start | The game exactly as it was left |
| Survives shrinking, conversion to JPEG, a screenshot | Yes: anyone can read the code | No: only the original file works |

## 1. Planets from a seed

A seed is a number that makes every "dice roll" come out the same, so the same seed makes the same planet.

**The code:** `1-K7QM-2XPR` (made up): generator version (1 character), seed (7), check character (1). Letters and digits without O/0 and I/1 (32 of them). 32 bits: 4.3 billion planets.

**In the code**
- `src/engine/random.ts` (new): a small seeded generator using whole-number arithmetic only, so every browser gets the same numbers. No library.
- `src/game/terrain.ts`: `makeTerrain(seed)` in place of its 5 `Math.random` calls; `src/game/jobs.ts` and `jobs.worker.ts` pass the seed along.
- `src/game/world.ts`, `createWorld`: also the geothermal vents, the wrecks, and the first slime (`addHeatVents`, `addWrecks`, `addVent`, `addPressureVent`, `addColdSlime`). `addVent` is also used during play: there it stays random.
- The planet's number of major species (280 to 920; `heat-and-life.md`): rolled when a planet is made, and from its code once there are codes.
- Each part gets its own dice, made from the seed and the part's name. Then a change to the wrecks can't move the mountains.
- `src/game/save.ts`: the world remembers its code. Planets made before this have none, and can't get one.
- Weather, slime growth and everything else during play stay random: two players share a planet, not its future.

**Keeping old codes working.** The settings in `CONFIG.terrain` are part of the recipe: changing the share of lakes changes every planet. So:
- A generator version is the code *and* its numbers. Changing either means a new version.
- `npm run check-seeds` (new, part of the build): makes a few known planets and compares their check codes with stored ones. It fails if a change alters existing planets by accident.
- Until codes are shared with players, versions can simply be replaced. After that, old ones are kept, or the game says that a code is from an older version.

**Planets with different characters (optional, later).** The seed could also roll the settings, within limits: water, mountains, size of features, starting temperature. This changes balance, so it needs its own decision and try-outs. The code doesn't get longer.

## 2. Planet card

A PNG picture: the planet as seen from far orbit, its name, its code in large type, and perhaps a QR code with a link that opens the game on that planet (a QR maker is a library to approve, or a small one of our own).
The code is printed, so the card works everywhere, even as a screenshot.

## 3. Save card

The same kind of picture, with the player's progress on it, and the game inside the file. Hiding data in something ordinary-looking is called steganography. Two ways:

| | In the pixels (true steganography) | In a data block of the PNG file |
|---|---|---|
| How | The last bit of each colour changes, too little to see | PNG files can carry extra labelled blocks that picture viewers skip |
| Room | A 1080 x 1350 card holds about 540 KB; a compressed save is about 103 KB | No practical limit |
| Survives a lossless conversion that keeps the pixels | Yes | Probably not |
| Survives JPEG, resizing, a screenshot | No | No |
| Reading it back | Through the browser's canvas: privacy protection in some browsers adds noise, which breaks it | Straight from the file's bytes: exact |

**Suggested: the data block.** It's simpler and reads back exactly; the pixels only win in a rare case. The player sees no difference.

**In the code:** `src/engine/pngData.ts` (new) puts a text in a PNG's bytes and takes it out. What goes in is what Export already makes (`src/game/saveFile.ts`), compressed with the browser's own `CompressionStream`. Its check code already detects damage. Import accepts either a .json file or a card. Export to .json stays: it is the safe backup.

**When it's broken:** the game says "This picture has lost its save. Ask for the original file", not just that it's damaged. If the planet has a code, it's still printed on the card.

## Discord

Not officially documented; from other people's tests (2025 to 2026):
- **PNG attachments are kept as they are.** A University of Colorado Denver thesis found PNG image data fully preserved, and another test got back a byte-identical file, extra data blocks included.
- **The preview in the chat is another picture** (WebP, often smaller). Saving that one loses the save. The original has to be opened or downloaded.
- **The phone app can shrink pictures before sending** when its data saving setting is on. That would destroy the save.
- **JPEGs are changed.** So a card is always a PNG.

Sources: https://artsandmedia.ucdenver.edu/docs/librariesprovider27/alma-mater/nash_thesis_fall2025.pdf, https://imagecompressor.tools/guides/does-discord-compress-images

Other apps are untested. Assume that messaging and social apps convert pictures, and that iPhone Photos may when a picture is picked from it: "Save to Files" is the safer way.

**Safest on Discord:** the .json export, or the card inside a .zip: neither is treated as a picture.

**To test for real (step 3):** send a card from PC to phone and back, through the browser and the app, with data saving on and off, saved from the preview and from the original.

## Seeds in saves (last)

Late-game saves, measured on generated games: 234 KB today; 103 KB compressed; 68 KB with the seed in place of the land; 33 KB with both.
Compression alone gives more than half with no risk, so it comes first. The seed replaces the land only once the generator has settled, with a check code of the land: if the rebuilt land doesn't match, the game refuses instead of putting buildings in a lake.

## Order

1. **Seeds inside the game:** nothing visible, except the code shown in Options with a copy button. Check that a few codes give identical planets on PC and iPhone.
2. **Starting on a code:** a box to type or paste one, and links that hold one.
3. **A trial save card:** a preview page that puts test data in a picture, both ways, and says whether it survived. Test on Discord with it. Try card designs there too.
4. **Planet card and save card** in the game, with compression.
5. **Later:** planets with different characters; seeds in saves.

## To decide

- **Starting on someone's code:** does it replace the current planet, or is it a second game beside it? Replacing is simple but loses a planet being restored (suggested: keep the old one as a backup, and ask first).
- **Research, Telemetry and chips:** brought along to the shared planet, or a fresh start? (A challenge is only fair with a fresh start.)
- **Importing a save card from someone else:** it replaces the player's game, as Import does today, after a question. Is that enough?
- **What the card shows:** Recovery Index, spins, expeditions, a player's name?
