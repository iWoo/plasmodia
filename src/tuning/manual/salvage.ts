// The manual's tab on salvage and drones (see ../manualTabs.ts).

import type { ManualTab } from '../../devtools/manualPage';
import { CONFIG, type WreckDef } from '../../game/config';
import { fine, n, name, percent } from './words';

const D = CONFIG.drones;
const S = CONFIG.salvage;
const base = CONFIG.buildings.salvager.salvageRange;
const T = CONFIG.techs;
/** The range after each step of range research. */
const ranges = [0, 1, 2, 3].map((steps) => {
  let k = 1;
  for (let s = 0; s < steps; s++) k += D.rangeGrowth * D.rangeFalloff ** s;
  return base * k;
});
const wrecks = (Object.entries(S.wrecks) as [string, WreckDef][]).sort((a, b) => b[1].metal - a[1].metal);

export const SALVAGE: ManualTab = {
  id: 'salvage',
  title: 'Salvage & drones',
  about: 'Wrecks and ruins are the fastest early metal. Salvagers send drones to strip them, and can later be switched to defending.',
  topics: [
    {
      id: 'glance',
      title: 'At a glance',
      text: [
        {
          table: [
            ['', 'A Salvager’s drones', 'What improves it'],
            ['How many', `${n(D.perSalvager)} each`, 'More Salvagers'],
            ['Range', `${n(base)} sectors`, `Drone Range I to III: ${ranges.slice(1).map(n).join(', ')} sectors`],
            ['Load', `${n(D.carry)} metal a trip`, `Drone Cargo I and II: +${percent(T.droneCarry1.droneCarry)} each. Output chips count too`],
            ['Speed', `${fine(D.speed / CONFIG.map.tileSize)} sectors a second at most`, `Drone Speed I and II: +${percent(T.droneSpeed1.droneSpeed)} each. Capacitor chips: +${percent(CONFIG.chips.capacitor.flight)} each`],
            ['At work', `${n(D.workSeconds)} seconds cutting, ${n(D.restSeconds)} resting at home`, '-'],
          ],
        },
      ],
      settings: [],
    },
    {
      id: 'trips',
      title: 'How salvaging works',
      text: [
        {
          list: [
            '**The nearest first:** drones go to the nearest wreck or ruin in range, until it’s empty and gone.',
            '**Distance matters:** they deliver only when they’re home, so a wreck twice as far gives much less metal a minute.',
            '**Metal full:** they wait at home. What doesn’t fit stays aboard until there’s room.',
            `**Idle:** after ${n(D.idleAfter)} seconds with nothing to do, a Salvager turns its lights off and uses no energy.`,
            '**Upgrades** don’t make its drones faster or carry more. They add metal storage and hit points.',
            `**In the cold** (below ${n(CONFIG.weather.harm.coldBelow)}°) drones carry ${percent(CONFIG.weather.harm.coldPace)} of their load.`,
          ],
        },
      ],
      settings: ['drones', 'buildings.salvager'],
    },
    {
      id: 'defending',
      title: 'Defending instead',
      text: [
        `With a **Sentinel chip**, each Salvager can be switched between salvaging and defending.`,
        {
          list: [
            '**Target:** the slime nearest to any building within its range.',
            `**Shots:** ${n(D.defend.shots)} a flight, and ${n(CONFIG.chips.capacitor.strength)} more with each Capacitor chip. Each needs as much energy as a shot from the Command Center’s laser at level 1, and a drone only leaves when there’s enough for one.`,
            `**Colours:** cyan lights are salvaging, orange are defending. A drone finishes the trip it’s on before it changes.`,
          ],
        },
      ],
      settings: ['drones.defend', 'chips.sentinel', 'chips.capacitor'],
    },
    {
      id: 'wrecks',
      title: 'What’s out there',
      text: [
        `A planet’s wrecks hold about ${n(S.totalMetal)} metal together. Small ones are much more common than big ones, and at least ${n(S.nearStart)} lie within ${n(S.nearStartTiles)} sectors of the first landing.`,
        { table: [['Wreck', 'Metal', 'Sectors'], ...wrecks.map(([id, w]) => [name(`wreck.${id}`), n(w.metal), `${w.tilesWide} × ${w.tilesHigh}`])] },
        `**They don’t come back.** What’s stripped stays gone for all of the planet’s expeditions.`,
      ],
      settings: ['salvage'],
    },
    {
      id: 'ruins',
      title: 'Ruins',
      text: [
        {
          list: [
            `**Metal:** a ruin holds ${percent(S.ruinShare)} of the metal spent on building and upgrading it.`,
            `**After an expedition,** every building becomes a ruin. Stripping all of an expedition’s ruins also makes ${percent(CONFIG.rack.recycled)} of a new Command Center aboard the orbiter.`,
            `**A new Command Center** always lands within ${n(CONFIG.newCommand.nearSalvage)} sectors of something to strip.`,
          ],
        },
      ],
      settings: ['salvage.ruinShare', 'newCommand', 'rack.recycled'],
    },
  ],
};
