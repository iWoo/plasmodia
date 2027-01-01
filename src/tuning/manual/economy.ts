// The manual's tab on buildings and resources (see ../manualTabs.ts).

import type { ManualTab } from '../../devtools/manualPage';
import { CONFIG, RESOURCES, type Resource } from '../../game/config';
import { BUILDINGS, amounts, fine, line, n, name, percent, time } from './words';

const B = CONFIG.buildings;
const UP = CONFIG.upkeep;
const cycle = `${n(CONFIG.income.cycleSeconds)} seconds`;
const MADE_BY: Record<Resource, string> = {
  energy: `${name('building.solar')}, ${name('building.geo')}`,
  metal: `${name('building.mine')}, Salvager drones`,
  water: name('building.water'),
  food: name('building.bio'),
};
const store = (r: Resource) => BUILDINGS.find(([, b]) => b.stores?.[r])![0];
/** Where a building's settings are: the ones under "Where to build" have theirs there. */
const settingsOf = (id: string) => `[${name(`building.${id}`)}](#economy/${['solar', 'mine', 'water', 'geo'].includes(id) ? 'ground' : 'buildings'}/buildings.${id})`;
const TIERS = [1, 2, 3, 4, 5, 10];

export const ECONOMY: ManualTab = {
  id: 'economy',
  title: 'Buildings & resources',
  about: 'What the station makes, holds and uses up, what buildings and upgrades cost, and what happens when it can’t pay.',
  topics: [
    {
      id: 'glance',
      title: 'At a glance',
      text: [
        {
          table: [
            ['Resource', 'Made by', 'Start with', 'Held without storage', 'More storage from'],
            ...RESOURCES.map((r) => [name(`resource.${r}`), MADE_BY[r], n(CONFIG.startResources[r]), n(CONFIG.baseCaps[r]), `${name(`building.${store(r)}`)} (+${n(B[store(r) as 'tank'].stores[r as 'water']!)})`]),
          ],
        },
        `The Command Center makes a little of everything: ${amounts(B.command.produces)} every ${cycle}.`,
      ],
      settings: [],
    },
    {
      id: 'income',
      title: 'Income and storage',
      text: [
        {
          list: [
            `**Paid in cycles:** what’s made, less upkeep, is added up and paid every ${cycle}.`,
            '**Full storage wastes income:** anything past the limit is lost. It doesn’t count toward chip slots or Telemetry either.',
            `**Storage buildings** hold ${n(CONFIG.outputGrowth)} times more with each tier. Each upgraded Salvager also adds ${n(B.salvager.storesPerTier.metal)} metal storage per tier.`,
            '**Storage research** multiplies the total, so the two work well together.',
          ],
        },
      ],
      settings: ['income', 'startResources', 'baseCaps'],
    },
    {
      id: 'buildings',
      title: 'Every building',
      text: [
        `Amounts are for tier 1, every ${cycle}. The cost is for the first one, and the upgrade is the one to tier 2. A name opens that building’s settings.`,
        {
          table: [
            ['Building', 'Costs', 'Upgrade', 'Build time', 'Makes', 'Uses', 'Highest tier'],
            ...BUILDINGS.map(([id, b]) =>
              line(`buildings.${id}`, [
                settingsOf(id),
                amounts(b.cost),
                b.maxTier > 1 ? amounts(b.upgradeCost) : '-',
                b.buildTime ? time(b.buildTime) : '-',
                b.stores ? `Holds ${amounts(b.stores)} more` : amounts(b.produces),
                b.climate ? 'Energy, by the weather' : b.shot ? `${amounts(b.shot.uses)} a shot` : amounts(b.upkeep ?? {}),
                b.maxTier > 1 ? n(b.maxTier) : '-',
              ]),
            ),
          ],
        },
        'The highest tier is also limited by the planet’s recovery: see Restoring the planet.',
      ],
      settings: ['buildings'],
    },
    {
      id: 'costs',
      title: 'Prices, upgrades and tiers',
      text: [
        {
          list: [
            `**Each further building** of a kind costs ${fine(CONFIG.buildCostGrowth)} times the last (storage: ${fine(B.battery.costGrowth)} times). Losing one brings the price back down.`,
            `**Each upgrade** of a building costs ${fine(CONFIG.upgradeCostGrowth)} times the one before.`,
            '**The orbiter’s Economy upgrades** make both grow more slowly.',
          ],
        },
        'How a building changes with its tier, compared with tier 1:',
        {
          table: [
            ['Tier', ...TIERS.map(n)],
            ['Makes', ...TIERS.map((t) => `×${n(CONFIG.outputGrowth ** (t - 1))}`)],
            ['Uses', ...TIERS.map((t) => `×${n(UP.growth ** (t - 1))}`)],
            ['Upgrade to it costs', ...TIERS.map((t) => (t === 1 ? '-' : `×${n(CONFIG.upgradeCostGrowth ** (t - 2))}`))],
          ],
        },
        '**Upkeep grows faster than output,** so high tiers save space but are less efficient.',
      ],
      settings: ['buildCostGrowth', 'upgradeCostGrowth', 'outputGrowth'],
    },
    {
      id: 'upkeep',
      title: 'Upkeep, and what happens when it runs out',
      text: [
        {
          list: [
            '**When a resource runs out,** the newest buildings using it switch off until income covers the rest.',
            `**They switch back on** by themselves, oldest first, once income covers them or ${n(UP.switchOnReserve)} seconds of their upkeep is saved up.`,
            `**Switched off, they decay:** ${n(UP.decayPerSecond)} hit point a second, then they’re a ruin. The orbiter’s Standby slows this, then stops it.`,
            `**A warning** shows when something will run out within ${n(UP.warnSeconds)} seconds.`,
            '**No upkeep** while there’s nothing to do: an idle Salvager, or a restoring building that has finished its work.',
          ],
        },
      ],
      settings: ['upkeep'],
    },
    {
      id: 'connection',
      title: 'The connection to the Command Center',
      text: [
        {
          list: [
            '**Every building needs a route** to the Command Center, from building to building, each step within building range (the longer of the two buildings’ ranges). Any route will do: losing one building in the middle changes nothing if there’s another way round.',
            '**Any finished building passes it on,** even overgrown or switched off. Only losing one breaks a route.',
            '**Cut off,** a building makes, uses and stores nothing, decays like one without upkeep, and nothing can be built from it. Its wires turn red and it gets a red mark with a pulled plug. It comes back on as soon as it has a route again.',
            `**Reserve power** (the orbiter’s Standby) keeps cut-off buildings running as usual for ${n(CONFIG.orbiter.spokes.standby.levels[1].reserve ?? 0)} seconds. It’s full again once they’re reconnected.`,
          ],
        },
      ],
      settings: ['wires'],
    },
    {
      id: 'ground',
      title: 'Where to build',
      text: [
        {
          list: [
            `**Close to the station:** within ${n(B.command.buildRange)} sectors of the Command Center, or touching another working building (corners count). The orbiter’s Reach and Relay extend this.`,
            `**Solar Panels** make full power in daylight, less at dusk and nothing at night.`,
            `**Mines** make ${percent(B.mine.terrain.perMountain)} more for each mountain sector around them, up to ${n(B.mine.terrain.maxMountains)}.`,
            `**Water Generators** make ${percent(B.water.terrain.nextToWater)} more beside water, and ${percent(-B.water.terrain.perStepUp)} less for each step of height. Rain adds ${percent(B.water.rainBonus)}.`,
            '**Geothermal Generators** need a steaming geothermal vent, and work day and night. Slime is drawn to them.',
          ],
        },
      ],
      settings: ['buildRange', 'buildings.solar', 'buildings.mine', 'buildings.water', 'buildings.geo'],
    },
    {
      id: 'damage',
      title: 'Damage and repair',
      text: [
        {
          list: [
            `**Repair:** a working building with no slime touching it, and not overheating, mends ${n(UP.repairPerSecond)} hit points a second. The orbiter’s Repair speeds this up near the Command Center.`,
            `**Ruins:** a building lost to decay or heat leaves a ruin with ${percent(CONFIG.salvage.ruinShare)} of the metal spent on it, for Salvagers to strip. One consumed by slime leaves nothing.`,
          ],
        },
      ],
      settings: ['upkeep.repairPerSecond', 'upkeep.decayPerSecond'],
    },
  ],
};
