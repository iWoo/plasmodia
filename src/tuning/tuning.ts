// This game's tuning page (tuning.html: on the dev server, and published with the game): every
// number and colour in src/game/config.ts. The page itself is devtools/tuningPage.ts.

import { tuningPage } from '../devtools/tuningPage';
import { CONFIG, RESOURCE_NAMES } from '../game/config';
import configSource from '../game/config.ts?raw';
import { HINTS } from './hints';

tuningPage({
  name: 'Plasmodia',
  config: CONFIG,
  source: configSource,
  file: 'src/game/config.ts',
  build: __BUILD__,
  home: { name: 'Research Lab', href: './lab/index.html' },
  hints: HINTS,
  amounts: { keys: ['produces', 'cost', 'upgradeCost', 'researchCost', 'startResources'], names: RESOURCE_NAMES },
});
