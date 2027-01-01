// What's a spoiler in this game: covered on the tuning page and in the manual until someone chooses to see it (devtools/spoilers.ts).
// Only for what's already in the game, but better found out by playing. Secrets (story, later planets) never go in these pages at all.
// In the manual's text, ||two bars|| cover the words between them.

import type { SpoilerRules } from '../devtools/spoilers';

export const SPOILERS: SpoilerRules = {
  settings: [
    // The discoveries (game/goals.ts): Resonance, slime that withers, sealed vents. The words below find most of their settings.
    'resonance',
    'slime.wither',
    // The Thermal Siphon, and the circle where it can't go.
    'buildings.siphon',
    'siphonBeam',
    'orbiterCircle',
    'recovery.heat.warmth',
    // What the sky does some time after a burst on the sun.
    'aurora',
    // The late technologies.
    'techs.planetaryClimate',
    'techs.circulation',
    'techs.polar2',
    'techs.storage4',
  ],
  words: /aurora|siphon|resonan|\bwither|\bseal/i,
};
