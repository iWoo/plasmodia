# Other languages (French first)

**Status (2026-12-26):** steps 1 to 5 are built, and step 6's first French draft is in (542 texts). Next: the chips window's names on phones, then a native speaker checks it. Decided by the user: FormatJS, moved over in steps.

**Goal:** every text a player can read comes from one file per language, found by its name. Adding a language
then means adding a file, not changing code. The English wording is still changing, so the system comes first and
the real translation last.

## Decided
- **Library:** `@formatjs/intl` in the game (free, MIT; about 13 KB more to download, compressed; the game's code is
  about 228 KB). Not `react-intl`: changing language reloads the page, which is safe because the game saves first.
- **Tool:** `@formatjs/cli`, only for building and checking. Players never download it.
- **A table page** to read and edit the texts, which shows the files and is not a second copy of them.
- Tried on 2026-12-26 with sample texts, outside the project: plurals (0 is singular in French), French numbers
  (`1 234,5` and `45 %`), the test language, and the check for missing or mismatched French lines all work.

## How it will look

`src/lang/en.json`: each text with its name, the English, and a note for the translator.

```json
"welcome.hold": {
  "defaultMessage": "Hold to synchronize signal",
  "description": "Button on the welcome screen. Keep it short: it must fit on a phone."
},
"scan.structures": {
  "defaultMessage": "Surface scan: {count, plural, one {# structure} other {# structures}} online",
  "description": "Startup log. count: buildings standing."
}
```

`src/lang/fr.json`: only names and French.

```json
"welcome.hold": "Maintenir pour synchroniser"
```

In the code: `t('welcome.hold')`, `t('scan.structures', { count: 3 })`. TypeScript knows every name, so a mistyped
one stops the build.

**Names** say where a text is used, then what it is: `welcome.hold`, `building.mine.name`, `tech.climate.about`,
`warning.slime`. A name never changes when its wording does.

**Whole sentences only.** Never glue pieces together (`'Warning: ' + n + ' offline'`): French may need another order.
Anything inserted has a name: `{count}`, `{building}`.

## What the code must keep to
- **Rules give names, not sentences.** `world.ts` and the other rule files return a name and its values; the interface
  turns that into words. So the simulation never depends on the language.
- **`config.ts` keeps all numbers; its names and descriptions move out.** They're found by the id that's already
  there: `mine` -> `building.mine.name`. The tuning page looks its headings up too (`src/tuning/tuning.ts`).
- **`src/kit/` and `src/engine/` never import the game's texts.** `Drawer` and `UiSwitch` take theirs as `words`; the Options parts from `<OptionWords>` (`kit/optionWords.ts`, English unless given; the game's: `src/optionWords.ts`). Not yet copied to the starter template. `kit/options.tsx` has about 30 of its own: the game hands them over,
  as it already does for some. (The starter template shares these folders: copy the change over.)
- **Look a text up when it changes, not on every frame**, for anything that's redrawn constantly (welcome screen, startup log).

## Saves
Checked on 2026-12-26 by reading `save.ts` and `expeditionLog.ts`: buildings, chips, research and how an expedition ended are stored
as ids (`mine`, `lost`), never sentences. Nothing needs converting.
- Keep it so: only ids and numbers are stored.
- `npm run check-saves` makes a late-game save and an expedition log, and looks for words in them.
- The chosen language is a setting, like interface size: it's not part of a save, so a save opens in any language.

## The test language
A made-up language, made from the English by the tool (`en-XA`): "Surface scan" becomes "[Şŭŭřƒȧȧƈḗḗ şƈȧȧƞ]". It's longer, like French, so:
- text that doesn't fit shows up before anything is translated;
- anything still in plain English hasn't been moved yet;
- a sentence with several pairs of brackets is still glued together from pieces.

Chosen in Options -> Language on the dev server only, never in the published game (nor is French, until step 6).

## Steps
Each step works by itself and can be published. English players should notice nothing until step 6.

1. **The system (done).** Install the two packages; `src/lang/` (files, `t`, the language setting); the test language; the checks below; the save check.
   Add to CLAUDE.md: new text always goes in `en.json` with a note.
   *Done when:* one text on the welcome screen comes from the file, and shows in the test language.
2. **Trial: welcome screen and startup log (done)** (`WelcomeScreen.tsx`, `welcomeSearch.ts`, `BootConsole.tsx`, `SignalConsole.tsx`, `bootText.ts`, and the landing hint): 117 texts.
   Tried in the test language on a computer and an iPhone 13: everything fits except the landing hint, whose lines have a limit (in its note).
   Left for step 4 or 5: the names of firsts (`config.ts`), clocks, and short amounts and times (`format.ts`).
   They have every hard case: plurals, percentages, random lines, a very narrow button.
   *Done when:* English looks the same as before, and the test language fits on a computer and an iPhone 13.
   **Stop here and look at it together before going on.**
3. **The table page (done)** (below).
4. **The rest, one area at a time.** Done: names and effects of buildings, research, chips and wrecks, with the lab and chips windows and their
   notices (`src/names.ts` turns an id into words). Tried in the test language on a computer and an iPhone 13: no plain English left in either window, and
   the text wraps, except building names in the chips window on a phone (5.5rem wide: a word over about 10 letters is too wide). Also done: resource names, warnings, prices and shortages,
   the building and wreck cards, build tooltips, placing tips and landing site notes; tried in the test language on a computer and an iPhone 13 (long warnings now wrap). Also done: the main screen, with far
   orbit's statistics, save messages and Telemetry (`common.telemetry`); tried in the test language on both (far orbit's statistics shrink a little on a phone, and still fit). Also done: the orbiter's window and
   upgrades (their numbers come from `CONFIG.orbiter`: `upgradeEffect` in `names.ts`), the firsts and the expedition log; tried in the test language on both ("Ready" by the ship's slots has room for 7 letters: in its note). Also done: Options,
   what can be wrong with an imported file, and the crash screen; Options fits in the test language on both. Icons or coloured numbers inside
   a text: `rich()` (`src/lang/rich.ts`).
   *Done when:* the test language shows no plain English anywhere.
5. **Numbers, times and dates (done)** (`format.ts`): decimal commas, percents, short amounts (English K, M, B, T; French k, M, Md, Bn), times and dates.
   The units are texts (`number.*`, `time.*`), already drafted in French. A number that can have decimals goes into a text through `plain()` or `figure()`.
   Dates follow the game's language, written as the player's device does if it's the same one (British or American English).
   Not yet looked at in French on a screen.
   Must follow the game's language, not the device's: dates now follow the device.
6. **French.** Drafted by Claude (2026-12-27): all of it. The language choice is in Options for everyone, and a first visit follows the browser's language.
   Seen on both screens in French (2026-12-27): it all fits, apart from three building names in the chips window on phones (*Bioréacteur*,
   *Récupérateur*, *Centrale géothermique* run into the slots). Idea: the icon above the name, long names slightly smaller.
   Still to do: that fix, the user's edits in the table, a native speaker's check.

## The table page
The localization page, `localization.html`, made by `src/lang/table/` (`table.ts` the page, `message.ts` how a text becomes boxes and back). Edits stay in the browser until
"Copy changes for Claude" is pasted into the chat; `tools/apply-texts.mjs` checks them and changes the files.
Like the tuning page: on the dev server and online with `noindex` (so nothing private in it), and not linked from the game.
- Columns: name, English, French, note, length compared with the English.
- Search, and filters: missing, much longer than the English, and *English changed since it was translated* (`src/lang/made-from/fr.json` keeps which English each French line was made from).
- Plurals show as separate boxes, so nobody has to edit `{count, plural, ...}` by hand.
- English and French can both be edited. **Copy changes for Claude** copies name, old text and new text; Claude checks the old text still matches, then changes the files.
- Later, only if a translator needs it: export and import as CSV.

## Checks
`npm run build` stops when:
- the code asks for a name that doesn't exist;
- a French line has lost an inserted value such as `{count}` (always), or is missing (only from step 6; until then the English shows);
- a text can't be read, such as one with a missing bracket.

## Not translated
The planet's name, the tuning page, preview pages, FPS meter, Jump to stage, the changelog and Discord posts.

## French decided (2026-12-26)
- Buttons: "Maintenir pour...".
- **Never *tu* or *vous*.** Infinitives on buttons (*Zoomer pour continuer*), *le/la* instead of "your" (*La planète sera effacée*), facts and noun phrases
  elsewhere (*En attente d'instructions*). Greetings: *Bon retour*, *Bienvenue*.
- **The title for "Commander"** is *Écologue*: *Bon retour, Écologue.*
- Field station: *Station*. Expedition: *Expédition*. Telemetry: *Télémétrie*.
- **People: epicene nouns**, the same word with *le* or *la* (Écologue, Géologue, Biologiste, Spécialiste, Archiviste), or the name of a
  function (Direction de mission, Coordination). Never a noun with two spellings, and never pairs like *Commandant(e)*. Those starting with a
  vowel sound are the easiest: *l'Écologue* hides the article too. Avoid adjectives and participles that would still agree with the person (*prêt(e)*).

## French decided (2026-12-27)
- Deploy: *Déployer*. Command Center: *Centre de contrôle* (CC in the startup log). First visit: the browser's language.
- Restoration Program: *Programme Renouveau* (as long as the English).
- *Restauration* is the work done, *rétablissement* the world's return to health (restoration and recovery). *Restauration* alone is fine
  in context; not *renaturalisation* (the OQLF advises against it). For the Recovery Index, not on screen yet: *Indice de rétablissement*
  or *Indice d'intégrité écologique*, to choose.
- **Vocabulary reference**, for the native speaker too: Parks Canada's principles and guidelines for ecological restoration, in French:
  https://parcs.canada.ca/nature/science/conservation/ie-ei/re-er/pag-pel (the dev container can't open it; only search summaries
  of it were used so far). Also the OQLF: https://vitrinelinguistique.oqlf.gouv.qc.ca/fiche-gdt/fiche/8360637/restauration-ecologique

## Chosen in the draft, to confirm
- Slime: *le blob*, the popular French name for slime moulds.
- Salvager: *Récupérateur*. Water Generator: *Condenseur d'eau*. Upkeep: *entretien*. Tier: *niveau* (N3 on the upgrade button). HP: *PV*.
- To avoid *du / de la / de l'* before a name put in by the game: "Démontage : {wreck}", "À l'arrêt : {building}".
- A non-breaking space goes before : ? ! ; and %.

## Risks
- **Room on phones.** French often runs 15 to 30% longer. Tightest: build buttons, resource bar, the landing hint (three short lines), statistics.
- **Forgotten text.** Tooltips and labels for screen readers are easy to miss: search for `title=` and `aria-label=` in each area.
- **Changed by accident.** English wording must not change while it's being moved; wording changes go in separate commits.
- **Download size.** If it matters: preparing the texts during the build brings the library from about 13 KB to 6 KB.
