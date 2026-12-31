// The manual's tab on the planet and its day (see ../manualTabs.ts).

import type { ManualTab } from '../../devtools/manualPage';
import { CONFIG } from '../../game/config';
import { n, name, percent, time } from './words';

const M = CONFIG.map;
const T = CONFIG.terrain;
const G = CONFIG.geothermal;
const DAY = CONFIG.day;

export const PLANET: ManualTab = {
  id: 'planet',
  title: 'Planet & spin',
  about: 'The land and its heights, day and night, and geothermal vents.',
  topics: [
    {
      id: 'glance',
      title: 'What the land does',
      text: [
        {
          table: [
            ['Ground', 'Building', 'Slime'],
            ['Open land (5 height steps)', 'Yes', 'Spreads, best downhill'],
            [`Lower mountains (the first ${n(T.buildableMountain)} of 5 steps)`, 'Yes. Mines beside mountains make more', 'Climbs slowly'],
            ['Higher mountains', 'No', 'Blocked'],
            ['Lakes and rivers', 'No. Water Generators beside them make more', 'Blocked'],
            ['Ice and meltwater pools', 'No', 'Blocked'],
            ['Cold regions', 'Only after research', 'Polar slime, slow or still'],
            ['Geothermal vents', 'Geothermal Generators, once steaming', 'Drawn to them'],
          ],
        },
      ],
      settings: [],
    },
    {
      id: 'map',
      title: 'The map',
      text: [
        {
          list: [
            `**Size:** ${n(M.width)} by ${n(M.height)} sectors. It wraps round left to right; the top and bottom are the poles.`,
            `**Made new for each planet:** about ${percent(T.mountainShare)} mountains and ${percent(T.lakeShare)} water.`,
            `**A warm band** about ${n(T.warmRows)} sectors tall lies along the equator. Beyond it, the cold grows toward the poles.`,
            `**The first landing spot** is clear of mountains and water for ${n(T.clearRadius)} sectors.`,
          ],
        },
      ],
      settings: ['map', 'terrain'],
    },
    {
      id: 'spin',
      title: 'A spin: day and night',
      text: [
        `One spin takes ${time(DAY.length)}. Daylight moves across the map, so each place has its own time of day.`,
        {
          table: [
            ['', 'Day', 'Night'],
            [name('building.solar'), 'Full power, fading at dusk', 'Nothing'],
            ['Slime', 'Can’t spread', 'Spreads'],
            ['Other buildings', 'No difference', 'No difference'],
          ],
        },
        `**Dusk** is a band about ${n(DAY.duskTiles)} sectors wide. **A new planet’s first landing** is at the end of the night, so daylight comes soon.`,
      ],
      settings: ['day'],
    },
    {
      id: 'vents',
      title: 'Geothermal vents',
      text: [
        {
          list: [
            `**${n(G.startAwake + G.dormant)} on each planet:** ${n(G.startAwake)} steam from the start and ${n(G.dormant)} are dormant.`,
            `**Waking:** as noon passes over a dormant one, it has a ${percent(G.wakeChance)} chance to wake, at most ${n(G.wakesPerDay)} a spin. Those that woke go back to sleep when an expedition ends.`,
            `**Spread out:** at least ${n(G.minTilesFromStart)} sectors from the first Command Center, and usually ${n(G.minSpacing)} from each other.`,
            '**For you,** steady energy day and night. **For slime,** food: it senses the heat and grows toward it.',
          ],
        },
      ],
      settings: ['geothermal'],
    },
  ],
};
