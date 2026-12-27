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
- **Another tip:** 1 minute = 1 Earth hour. Just say it: no explanation of why (no complicated relativity).
- **Where to show them (decided 2026-12-27):** in the Command Center's panel, under the buttons to the orbiter's rooms, so far orbit and Orbit stay clean ("screensaver mode"). Statistics may go there later too.
- **Bring up when:** the Command Center's panel is built (`docs/plans/cortex.md`), new players' first expeditions are next worked on, another rule turns up that players wouldn't guess, or the far orbit messages are next reworked.
- **Where:** the far orbit message above the orbiter (`landing-hint` in `src/App.tsx`, first-time words: `landing.firstHint` in `src/lang/en.json`) and the boot console's words (`src/lang/en.json`, chosen by `src/game/bootText.ts`) already show lines like this.

### 4. Commander manual
- **Added:** 2026-12-25. **Status:** waiting
- **Idea:** a "Commander manual" (name subject to change) in the game, with simple breakdowns of its rules and features, for things the player should see. Written like the breakdown of upkeep given on the day this was added: one bold sentence with the main point, then short groups of plain bullets with the real numbers (upkeep, shutdown, decay, recovery). Leave out what works behind the scenes: the early pressure vents, for example.
- **Bring up when:** the rules for a feature are next explained or reworked, enemy waves are added, or tips and hints (note 3) are built: a tip could open its page in the manual.
- **Where:** numbers should be read from `src/game/config.ts`, so the manual never goes out of date when the balance changes. First page: upkeep (`CONFIG.upkeep`; `switchOff`, `switchOnOne` and `updateDecay` in `src/game/world.ts`). It could open from the Options menu or a building's card.
- **To decide:** the name. "Commander" sounds military, and the game's words are scientific: Field Manual, Field Guide or Expedition Handbook would fit.

### 5. A queue for Telemetry upgrades
- **Added:** 2026-12-25. **Status:** waiting
- **Idea:** a later upgrade lets the player queue their next Telemetry upgrades, in order. On each return to the orbiter, the "hold to invest" happens by itself on the queued items, one after another, until the Telemetry is used up.
- **Bring up when:** the orbiter's upgrades are next extended or rebalanced, or players have so many upgrades that investing by hand gets repetitive.
- **Where:** `investUpgrade` in `src/game/world.ts` (already takes part-payments), the list saved in `Orbiter` (`src/game/orbiter.ts`), and the wheel's clocks in `src/OrbiterWindow.tsx` for showing it happen, after the statistics' tally.

### 6. Planets with uneven days and nights
- **Added:** 2026-12-25. **Status:** waiting
- **Idea:** the day/night cycle could have a different ratio on each planet, not two equal halves. A long night would give the feeling of a weaker or more distant star, and probably bring a more noticeable cycle of cooling and heating with it.
- **Bring up when:** a second planet is planned, planets get their own settings, or the temperature or solar power rules are next reworked.
- **Where:** `daylight` and `lightFromHeight` in `src/game/sun.ts` (the sun's height above the horizon: moving that horizon makes the night longer) and `CONFIG.day` (the day's length is there too); the day's warming and cooling in `src/game/cold.ts` and `ice.ts`; the night on the map and the globe; the day clock's colours; and `upkeepForecast.ts`, which already follows `daylight`.

### 7. Lore words for time and technology
- **Added:** 2026-12-25. **Status:** waiting
- **Idea:** I explored lore-related time terminology here: https://share.google/aimode/I3jD8t5YzBDOQPRE5 (the user's own research; Claude hasn't read it). It goes with the idea of local time on each planet: a day is a "spin", one real minute is one hour in the lore, and local time is in centispins (percent of the day: 50.0 is noon; decided 2026-12-26, because hours look too much like station time).
- **Also:** TV Tropes has some good references for how to describe tech in science fiction: https://tvtropes.org/pmwiki/pmwiki.php/Main/SubspaceAnsible (the welcome screen's "Ansible signal" is one of these).
- **Bring up when:** more of the game's words for time are chosen (the statistics still use days and hours), or a second planet is planned (note 6).
- **Where:** the welcome screen (`src/WelcomeScreen.tsx`) already shows spins and centispins; the day's length is `CONFIG.day.length`, the time of day `timeAt` in `src/game/sun.ts`.

### 8. More ways to earn Telemetry
- **Added:** 2026-12-26. **Status:** waiting
- **Idea:** there will eventually be many more upgrades, so we'll probably be looking at how to grant more currency, not at raising prices. Rewards that slow down for the same metric (like total resources gathered) make sense for now. In the future, steady rewards may be a viable form of "grinding" currency, so longer survival = more reward. The time part is the first step: a flat 1 per spin.
- **Bring up when:** the orbiter's upgrades are next extended or rebalanced (see note 5), enemy waves are added, or progress while away is next worked on (a flat rate for time would pay for that too).
- **Where:** `CONFIG.orbiter.award` and `awardFor` in `src/game/orbiter.ts`.

### 9. Climate Regulator limits for extreme planets
- **Added:** 2026-12-26. **Status:** waiting
- **Idea:** energy alone shouldn't be enough to live at -200° or +700°: it seems unrealistic that a Climate Regulator does that well before any research or Telemetry upgrades (or both). Suggested: a limit on how many degrees it can shift. On Plasmodia about 80°, enough for the worst heatwave, so its promise always holds and new players never meet the limit. Beyond it the inside falls short (at +700° with an 80° limit it's still 620° inside). Research raises the limit in big steps (such as 80, 250, 750), each opening a new class of planet; Telemetry upgrades lower the energy cost. Research decides whether you can live there, Telemetry how cheaply. The card gets one more line, only when it matters: "Too extreme: needs better climate research."
- **Bring up when:** a second planet is planned, planets get their own temperatures, or climate research or the orbiter's upgrades are next extended.
- **Where:** `BuildingDef.climate` in `src/game/config.ts`, `climateEnergy` and `climateOf` in `src/game/world.ts`, `climate` and `underWeather` in `src/game/ice.ts` (they hold the circle at its target), `CONFIG.techs`, `CONFIG.orbiter`.

### 10. Revisit what the heat and cold chips do
- **Added:** 2026-12-26, changed 2026-12-27. **Status:** waiting
- **Idea:** revisit the heat and cold chips' function later. They used to protect buildings from the weather, which made Climate Regulators unnecessary. Since 2026-12-27 they profit from it instead (Thermophile: +30% output over 50°; Cryophile: +60% below 0°) and only the regulator protects. Other options considered: soften the harm, widen the range buildings can bear, help the regulator (less energy or a wider circle), or remove both.
- **Bring up when:** the user has played with them through some heatwaves and cold snaps, or chips, the weather or the Climate Regulator are next changed (such as when the regulator gets its own side of the Cortex: `docs/plans/cortex.md`, step 4).
- **Where:** `CONFIG.chips` (`insulated`, `heatshield`), `weatherBonus` in `src/game/world.ts`.

### 11. Late-game energy outgrows its storage
- **Added:** 2026-12-26. **Status:** waiting
- **Idea:** seen in the late test stage (Options → Jump to stage), not in real play: at noon the station made about 95,000 energy every 5 seconds but could store only about 75,000, so energy costs stop mattering by day. It had 15 top-tier solar panels with 3 chips each, and 2 top-tier Battery Banks. First check whether a real late game gets there too. If so, weigh changing the numbers against something to unlock (a use for the extra energy, or bigger storage).
- **Bring up when:** the late game or energy is next balanced, or the user has a real late-game station to compare.
- **Where:** `CONFIG.outputGrowth`, the `solar` and `battery` buildings and the Cluster and Learning chips in `src/game/config.ts`; the test stage in `src/game/stages.ts`.

### 12. Check the welcome screen's sound on a real iPhone
- **Added:** 2026-12-26. **Status:** waiting
- **Idea:** since v274, tapping a signal on the welcome screen should wake the sound before the rings are dragged. It passed on a simulated iPhone, but was never confirmed on a real one. To check: open the published game on the phone with silent mode off, tap the right signal, then drag the rings: the modem should be heard.
- **Bring up when:** the user next plays on their phone, or the welcome screen or the sound's start-up is changed.
- **Where:** `src/WelcomeScreen.tsx`, `src/welcomeSearch.ts`, `src/engine/sound.ts`.

### 14. Easter egg: fuse with the slime mould
- **Added:** 2026-12-27. **Status:** waiting
- **Idea:** an Easter egg mode where you fuse with the slime mould.
- **To decide:** how players find it, and what changes once fused (for example, whether you grow and steer the slime yourself).
- **Bring up when:** the slime's rules are next extended, a way to remove slime is designed, or secrets and extra modes come up.
- **Where:** the slime's growth in `src/game/world.ts` (`grow`, `heatField`), its numbers in `CONFIG.slime`, "Slime mould" in `docs/design.md`.

### 15. The orbiter's engine room: the trip to the next planet
- **Added:** 2026-12-27. **Status:** waiting
- **Idea:** the engine room of the orbiter could need a certain amount of investment of resources, and the condition of finishing the restoration project on the planet, in order to make the trip to the next project (planet).
- **Fits with:** the idea of the orbiter having rooms to switch between (Telemetry and the Cortex: `docs/plans/cortex.md`, tried out in `previews/orbiter-rooms/`, not built yet). The engine room would be a third.
- **To decide:** which resources, how many, and how they get up to the ship; whether they can be put in bit by bit, like Telemetry; whether what's invested is kept when a Command Center is lost.
- **Bring up when:** the orbiter's rooms are built, reaching 100% Recovery Index is given its ending, or a second planet is planned (notes 2, 6 and 9).
- **Where:** `src/game/orbiter.ts` (what belongs to the player and is kept), `src/OrbiterWindow.tsx`. Today Options → End expedition goes to a new planet without any condition.

## Done

### 13. Chip pictures without initials
- **Added:** 2026-12-27. **Status:** done (2026-12-27)
- **Idea:** localizing the game would make the chip initials incorrect, or maybe unhelpful, in other languages. Perhaps a unique colour per chip category and an abstract design may be enough.
- **Done:** the game's chips have no initials: Molecules by default, Icons or Curves in Options, each chip with its own drawing.
- **Worth weighing then:** colour alone is hard for colour-blind players, and chips in the same category share a colour (Cluster and Learning are both green), so the abstract design has to tell each chip apart by itself.
- **Bring up when:** the chip pictures are next changed, the Cortex or its cards go into the game, or a third language is added.
- **Where:** the preview's cards: `chipPicture` in `previews/chip-rack/art.js`, the abstract designs in `designs.js`, families and colours in `page.js`, initials for each language in `words.js`. The game's own chip pictures have no initials.
