// The manual's Weather tab (see ../manualTabs.ts).

import type { ManualTab } from '../../devtools/manualPage';
import { CONFIG } from '../../game/config';
import { minutes, n, percent, range } from './words';

const W = CONFIG.weather;
const RAIN = W.rain;
const HEAT = CONFIG.recovery.heat;
const REGULATOR = CONFIG.buildings.climate.climate!;
const AUTOMATIC = CONFIG.orbiter.spokes.automation.levels[0].value;
const COLD_SLIME = CONFIG.slime.cold;

/** "30 to 45", from the mildest, without the minus. */
const colder = range([-W.cold[1], -W.cold[0]]);
const lasts = minutes([W.riseSeconds * 2 + W.hold[0], W.riseSeconds * 2 + W.hold[1]]);
const siphon = (HEAT.warmth.map(([at, strength]) => `${percent(strength)} at ${n(at)}°`)).join(', ');

export const WEATHER: ManualTab = {
  id: 'weather',
  title: 'Weather',
  about: 'Heatwaves, cold snaps and rainstorms: what each one does, and how it plays together with buildings, slime, ice and the planet’s recovery.',
  topics: [
    {
      id: 'glance',
      title: 'At a glance',
      text: [
        {
          table: [
            ['', 'Heatwave', 'Cold snap', 'Rainstorm'],
            ['Temperature', `+${range(W.heat)}° at its strongest`, `${colder}° colder at its strongest`, `Up to ${n(RAIN.cools)}° cooler, never below freezing`],
            ['Size', `${range(W.size)} sectors, worst in valleys`, 'Same as a heatwave', `A cloud ${range(RAIN.radius)} sectors in radius, drifting on the wind`],
            ['Lasts', `${lasts} minutes`, 'Same as a heatwave', `${minutes(RAIN.seconds)} minutes`],
            ['How often', `One heatwave or cold snap every ${minutes(W.every)} minutes`, `${percent(1 - W.heatShare)} of them are cold snaps`, `Every ${minutes(RAIN.every)} minutes`],
            ['Buildings', `Over ${n(W.harm.hotFrom)}°: lose ${n(W.harm.heatDamage)} hit points a second, can’t repair, and end as ruins`, `Below ${n(W.harm.coldBelow)}°: work at ${percent(W.harm.coldPace)} speed`, `Water Generators make ${percent(CONFIG.buildings.water.rainBonus!)} more`],
            ['Slime', 'No direct harm. Warms cold ground, where slime was held back', `Slows below ${n(COLD_SLIME.slowsFrom)}°, stops at ${n(COLD_SLIME.stopsAt)}°`, 'Can’t spread, and its edges wash away'],
            ['Ice', 'Melts, sometimes leaving pools', 'Grows', 'No direct effect'],
            ['||Thermal Siphon||', '||Stronger on hot ground||', '||Weaker, and slowed again below freezing||', '||Slightly weaker, from the cooling||'],
          ],
        },
      ],
      settings: [],
    },
    {
      id: 'heat-and-cold',
      title: 'Heatwaves and cold snaps',
      text: [
        `Each is a big pool of hot or cold air. It comes down on one spot and settles over the land like a liquid: **the low ground fills first**, so valleys get the worst of it, slopes less, and peaks can stand clear.`,
        {
          list: [
            `**Where:** ${percent(W.nearShare)} come down within ${n(W.nearRange)} sectors of the Command Center, the rest anywhere on the planet.`,
            `**How it comes and goes:** it builds up over ${n(W.riseSeconds)} seconds, stays at full strength for ${minutes(W.hold)} minutes, and drains away over another ${n(W.riseSeconds)}.`,
            `**How many:** at most ${n(W.most)} at once, counting those on their way.`,
            '**Where two of a kind overlap,** only the stronger counts. Heat and cold together are added up, so they weaken each other.',
          ],
        },
      ],
      settings: ['weather'],
    },
    {
      id: 'buildings',
      title: 'What they do to buildings',
      text: [
        {
          list: [
            `**Too hot (over ${n(W.harm.hotFrom)}°):** the building loses ${n(W.harm.heatDamage)} hit points a second and can’t repair itself. At 0 it’s left as a ruin.`,
            `**Too cold (below ${n(W.harm.coldBelow)}°):** everything it does runs at ${percent(W.harm.coldPace)} speed: output, research, restoring the planet, and what Salvager drones carry.`,
            'What counts is the temperature of the ground it stands on, so the same heatwave can ruin a building in warm lowland and spare one on a cooler slope.',
            '**The Command Center is immune** to both.',
          ],
        },
      ],
      settings: ['weather.harm'],
    },
    {
      id: 'rain',
      title: 'Rainstorms',
      text: [
        'Clouds that drift on the wind. Everything here needs rain to be falling: the cloud must be thick enough overhead, and the ground above freezing.',
        {
          list: [
            `**Water Generators** make ${percent(CONFIG.buildings.water.rainBonus!)} more.`,
            `**Slime** can’t spread into rain. Each second, each sector at its edge has a ${percent(RAIN.wash)} chance of washing away. Vents and overgrown buildings are never washed clean, and no part is cut off from its vent.`,
            `**How many:** at most ${n(RAIN.most)} at once. They take ${n(RAIN.gatherSeconds)} seconds to gather and as long to clear.`,
          ],
        },
      ],
      settings: ['weather.rain', 'buildings.water.rainBonus', 'wind'],
    },
    {
      id: 'overlaps',
      title: 'When they meet',
      text: [
        {
          list: [
            '**Rain on a heatwave** weakens it, and cancels it completely under the thickest part of the cloud.',
            '**Rain on a cold snap:** where the ground freezes no rain falls, so its bonuses stop there.',
            '**Heatwave on frozen ground:** ice melts back from its edges and slime that was too cold to move can grow again.',
          ],
        },
      ],
      settings: [],
    },
    {
      id: 'ice',
      title: 'Ice and slime in the cold',
      text: [
        'The weather changes the same temperatures the ice and slime follow.',
        {
          list: [
            '**Ice** grows onto ground cold enough and melts back from its edges when it warms, sometimes leaving meltwater pools in hollows. Nothing can be built on ice or pools, and slime can’t cross them.',
            `**Slime** moves slower and slower below ${n(COLD_SLIME.slowsFrom)}°, stops at ${n(COLD_SLIME.stopsAt)}°, and never grows right up to ice.`,
          ],
        },
      ],
      settings: ['ice', 'cold', 'slime.cold'],
    },
    {
      id: 'protection',
      title: 'Protection, and making use of it',
      text: [
        {
          list: [
            `**Climate Regulator:** keeps everything within ${n(REGULATOR.radius)} sectors (+${n(REGULATOR.radiusPerTier)} per tier) at ${n(REGULATOR.target)}°, whatever the weather.`,
            `**What it costs:** ${n(REGULATOR.energyPerDegree)} energy per income cycle for each degree its spot would otherwise be away from ${n(REGULATOR.target)}°, ${percent(REGULATOR.savesPerTier)} less per tier. So it’s cheap in mild weather and dear in extremes.`,
            `**Automatic:** with the orbiter’s Climate Automation, a regulator can run only when a building in its circle would be over ${n(W.harm.hotFrom)}° or below ${n(W.harm.coldBelow)}°, and ${n(AUTOMATIC)} seconds longer. Standing by costs nothing, but ice can grow back meanwhile.`,
            `**Thermophile chips:** +${percent(CONFIG.chips.heatshield.strength)} output each where it’s over ${n(CONFIG.chips.heatshield.above!)}°. **Cryophile chips:** +${percent(CONFIG.chips.insulated.strength)} each where it’s below ${n(CONFIG.chips.insulated.below!)}°. Neither protects the building.`,
          ],
        },
      ],
      settings: ['buildings.climate', 'climateCircle', 'orbiter.spokes.automation', 'chips.heatshield', 'chips.insulated'],
    },
    {
      id: 'warnings',
      title: 'Warnings',
      text: [
        {
          list: [
            `**Heatwaves and cold snaps:** ${n(W.warnSeconds)} seconds ahead, or ${n(W.warnSeconds + W.surveyWarn)} with the orbiter’s Survey. Only if unprotected buildings will be hit.`,
            '**Rain:** no warning ahead, only a notice while it falls on a building.',
            '**Thermal View** shows the temperature of the ground everywhere.',
          ],
        },
      ],
      settings: ['weather.warnSeconds', 'weather.surveyWarn', 'thermal'],
    },
    {
      id: 'recovery',
      title: 'Weather and the planet’s recovery',
      text: [
        {
          list: [
            `**Milder with time:** new heatwaves and cold snaps get weaker as Temperature recovers, down to ${percent(1 - HEAT.extremes)} of their strength. Rain doesn’t change.`,
            `||**Thermal Siphons** work better on hot ground: ${siphon}, and in between in proportion. Below ${n(W.harm.coldBelow)}° the cold also slows them like any building.||`,
          ],
        },
      ],
      settings: ['recovery.heat'],
    },
  ],
};
