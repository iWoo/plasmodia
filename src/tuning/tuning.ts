// This game's tuning page (tuning.html: on the dev server, and published with the game): every
// number and colour in src/game/config.ts. The page itself is devtools/tuningPage.ts.

import { tuningPage } from '../devtools/tuningPage';
import { CONFIG, RESOURCE_NAMES } from '../game/config';
import configSource from '../game/config.ts?raw';
import texts from '../lang/en.json';
import { HINTS } from './hints';

/** Where the names of a list's things are (src/lang/en.json; without its notes, see vite.config.ts). */
const NAMES: Record<string, string> = { buildings: 'building', techs: 'tech', chips: 'chip', 'salvage.wrecks': 'wreck' };
const titles = (path: string) => {
  const [, list, id] = /^(.+)\.(\w+)$/.exec(path) ?? [];
  return (texts as unknown as Record<string, string>)[`${NAMES[list]}.${id}.name`];
};

tuningPage({
  name: 'Plasmodia',
  config: CONFIG,
  source: configSource,
  file: 'src/game/config.ts',
  build: __BUILD__,
  home: { name: 'Research Lab', href: './lab/index.html' },
  hints: HINTS,
  titles,
  amounts: { keys: ['produces', 'cost', 'upgradeCost', 'researchCost', 'startResources'], names: RESOURCE_NAMES },
});
