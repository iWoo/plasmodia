// What the tuning page and the manual need to know about this game's settings: every number and colour in src/game/config.ts.

import type { TuningOptions } from '../devtools/tuningPage';
import { CONFIG, RESOURCES } from '../game/config';
import configSource from '../game/config.ts?raw';
import texts from '../lang/en.json';
import { describe } from './descriptions';
import { FOLDERS } from './folders';
import { HINTS } from './hints';
import { manualLink } from './manualTabs';
import { PREVIEW_ONLY } from './previewOnly';
import { SPOILERS } from './spoilers';
import { summary } from './summaries';

/** Where the names of a list's things are (src/lang/en.json; without its notes, see vite.config.ts). */
const NAMES: Record<string, string> = { buildings: 'building', techs: 'tech', chips: 'chip', 'salvage.wrecks': 'wreck', 'orbiter.spokes': 'orbiter', 'orbiter.firsts': 'first' };
const words = texts as unknown as Record<string, string>;
const titles = (path: string) => {
  const [, list, id] = /^(.+)\.(\w+)$/.exec(path) ?? [];
  return words[`${NAMES[list]}.${id}.name`];
};

export const TUNING: TuningOptions = {
  name: 'Plasmodia',
  config: CONFIG,
  source: configSource,
  file: 'src/game/config.ts',
  build: __BUILD__,
  home: { name: 'Research Lab', href: './lab/index.html' },
  hints: HINTS,
  titles,
  describe: (path) => summary(path) ?? describe(path),
  kinds: { BuildingDef: 'buildings', TechDef: 'techs', ChipDef: 'chips', WreckDef: 'salvage.wrecks' },
  amounts: { keys: ['produces', 'cost', 'upgradeCost', 'researchCost', 'startResources'], names: Object.fromEntries(RESOURCES.map((r) => [r, words[`resource.${r}.name`]])) },
  manual: manualLink,
  folders: FOLDERS,
  spoilers: SPOILERS,
  previewOnly: PREVIEW_ONLY,
};
