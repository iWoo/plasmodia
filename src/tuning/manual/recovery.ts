// The manual's tab on restoring the planet (see ../manualTabs.ts).

import type { ManualTab } from '../../devtools/manualPage';
import { CONFIG } from '../../game/config';
import { amounts, fine, n, name, percent } from './words';

const R = CONFIG.recovery;
const B = CONFIG.buildings;
const SHOT = B.siphon.shot;
/** What one does in a spin at tier 1, as the pace is set now. */
const scrubs = `${fine(B.scrubber.scrubs * (R.speed / R.work.air) * 100)}%`;
const heals = `${fine(B.soilRemediator.heals * (R.speed / R.work.soil) * 100)}%`;
const restores = n(B.lakeRestorer.restores * (R.speed / R.work.water));
const draws = `${fine(B.siphon.draws * (R.speed / R.work.heat) * 100)}%`;
/** How much less work Circulation makes of a body of water this big. */
const circulated = (size: number) => R.circulation.from * (size / R.circulation.from) ** R.circulation.power;

export const RECOVERY: ManualTab = {
  id: 'recovery',
  title: 'Restoring the planet',
  about: 'The five parts of the Recovery Index, what restores each, and how they hold each other back.',
  topics: [
    {
      id: 'glance',
      title: 'At a glance',
      text: [
        {
          table: [
            ['Part', 'Restored by', 'Each does, per spin at tier 1', 'Held back by'],
            ['Atmosphere', name('building.scrubber'), `${scrubs} of the pollution it can still remove`, 'Dirty soil and water, which keep giving pollution back'],
            ['Soil', name('building.soilRemediator'), `${heals} of what’s left`, 'Dirty air'],
            ['Water', name('building.lakeRestorer'), `${restores} sectors of the lake it touches`, 'Dirty soil, and the size of the lake'],
            ['Temperature', `||${name('building.siphon')}||`, `||${draws} of the heat it can still remove, on warm ground||`, 'Dirty air, which traps heat'],
            ['Biomass', 'Not in the game yet', '-', '-'],
          ],
        },
        `**The Recovery Index** is the average of the five. Until Biomass is in the game, it can reach ${percent(0.8)}.`,
        '**It never goes down.** Losing the station costs buildings and resources, never recovery.',
      ],
      settings: ['recovery'],
    },
    {
      id: 'order',
      title: 'How they hold each other back',
      text: [
        {
          list: [
            `**Soil and water → air:** with both as dirty as at first, the air can’t get cleaner than ${percent(1 - R.givenBack)}. As they clear, that limit rises.`,
            `**Air → soil:** under the dirtiest air, soil recovers at ${percent(1 - R.airSlowsSoil)} speed.`,
            `**Soil → water:** beside the dirtiest soil, water recovers at ${percent(1 - R.soilSlowsWater)} speed.`,
            `**Air → temperature:** with the air as dirty as at first, Temperature stops at ${percent(1 - R.heat.trapped)}.`,
          ],
        },
        '**So none can be finished alone.** The Command Center’s advice names whichever is furthest behind.',
        `Air, soil and temperature lose a share of what’s left, so they slow down as they go. Under ${percent(R.finish)} left they keep a steady pace, so they do finish.`,
      ],
      settings: ['recovery.givenBack', 'recovery.airSlowsSoil', 'recovery.soilSlowsWater', 'recovery.finish', 'recovery.heat'],
    },
    {
      id: 'water',
      title: 'Ponds, lakes and oceans',
      text: [
        {
          table: [
            ['Water', 'Size', 'How it clears'],
            ['Ponds', `Under ${n(R.pond)} sectors`, 'By themselves, as the air and soil do'],
            ['Lakes', `${n(R.pond)} to ${n(R.ocean)} sectors`, `With Hydro Electrolyzers. Also slowly by themselves once air and soil are cleaner, up to ${percent(R.lakesClear)} of what’s left a spin`],
            ['Oceans', `${n(R.ocean)} sectors and up`, 'Only with Hydro Electrolyzers. One that lies wholly in the polar cold can’t be reached for now, so Water stops short of 100%'],
          ],
        },
        {
          list: [
            '**A Hydro Electrolyzer** has to touch the shore, corners included. If it touches several waters, it works on the biggest dirty one.',
            '**Bigger lakes count for more** in the Water reading, but less than their size, so small lakes are worth cleaning.',
            `||**Circulation** makes size matter far less: an ocean of ${n(20000)} sectors then takes as much work as ${n(Math.round(circulated(20000)))}.||`,
          ],
        },
      ],
      settings: ['recovery.pond', 'recovery.pondsClearAt', 'recovery.ocean', 'recovery.lakesClear', 'recovery.sizeWeight', 'recovery.circulation', 'recovery.lakesBeforeOcean', 'buildings.lakeRestorer'],
    },
    {
      id: 'buildings',
      title: 'The buildings',
      text: [
        {
          list: [
            `**Each tier** does ${fine(R.tierGrowth)} times the one below, while its upkeep grows ${fine(CONFIG.upkeep.growth)} times. So several low tiers use less than one high one, but take more room.`,
            '**They rest** when there’s nothing left for them to do, and then use no upkeep.',
            `**In the cold** (below ${n(CONFIG.weather.harm.coldBelow)}°) they work at ${percent(CONFIG.weather.harm.coldPace)} speed.`,
          ],
        },
      ],
      settings: ['recovery.tierGrowth', 'recovery.speed', 'recovery.work', 'buildings.scrubber', 'buildings.soilRemediator'],
    },
    {
      id: 'siphon',
      title: 'The Thermal Siphon',
      spoiler: true,
      text: [
        'It beams the planet’s surplus heat into space, as a laser that fires once a minute.',
        {
          list: [
            `**Each shot** takes ${amounts(SHOT.uses)} at tier 1, and more with each tier. It waits if that would leave less than ${percent(SHOT.leaves.water)} of the water storage.`,
            `**Warm ground works best:** ${R.heat.warmth.map(([at, k]) => `${percent(k)} at ${n(at)}°`).join(', ')}. A heatwave helps it; a cold snap slows it.`,
            `**Not near the Command Center:** the orbiter hangs above it, so a Siphon has to stand at least ${n(B.siphon.orbiterRadius)} sectors away.`,
            '**It can be switched off** on its card, to save water and biomass.',
          ],
        },
      ],
      settings: ['buildings.siphon', 'siphonBeam', 'orbiterCircle', 'recovery.heat.warmth'],
    },
    {
      id: 'rewards',
      title: 'What recovery gives you',
      text: [
        {
          table: [
            ['As this recovers', 'You get, at 100%'],
            ['Atmosphere', `${name('building.solar')}s make ${percent(B.solar.recoveryBonus.most)} more`],
            ['Soil', `${name('building.bio')}s make ${percent(B.bio.recoveryBonus.most)} more. But slime goes hungry`],
            ['Water', `${name('building.water')}s make ${percent(B.water.recoveryBonus.most)} more`],
            ['Temperature', `Heatwaves and cold snaps at ${percent(1 - R.heat.extremes)} of their strength`],
          ],
        },
        '**Higher tiers** open with the Recovery Index:',
        { table: [['Recovery Index', 'Buildings can go up to'], ...R.tiers.map((t) => [`From ${percent(t.from)}`, `Tier ${n(t.tier)}`])] },
      ],
      settings: ['recovery.tiers', 'buildings.solar.recoveryBonus', 'buildings.bio.recoveryBonus', 'buildings.water.recoveryBonus'],
    },
  ],
};
