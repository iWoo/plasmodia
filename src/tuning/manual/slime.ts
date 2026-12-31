// The manual's tab on slime and defense (see ../manualTabs.ts).

import type { ManualTab } from '../../devtools/manualPage';
import { CONFIG } from '../../game/config';
import type { SpokeLevel } from '../../game/orbiter';
import { fine, minutes, n, percent, time } from './words';

const S = CONFIG.slime;
const H = S.hunger;
const L = CONFIG.orbiter.spokes.laser.levels;
const T: readonly SpokeLevel[] = CONFIG.orbiter.spokes.targeting.levels;
const R = CONFIG.resonance;
const G = CONFIG.geothermal;
const chips = CONFIG.chips;

export const SLIME: ManualTab = {
  id: 'slime',
  title: 'Slime & defense',
  about: 'How slime grows, what it’s looking for, what it does to buildings, and everything that holds it back.',
  topics: [
    {
      id: 'glance',
      title: 'What changes its growth',
      text: [
        {
          table: [
            ['', 'What it does to slime'],
            ['Daylight', 'Stops it spreading. It grows at night and near dawn and dusk'],
            ['Rain', 'Stops it spreading, and washes its edges away'],
            ['Cold', `Slows it below ${n(S.cold.slowsFrom)}°, stops it at ${n(S.cold.stopsAt)}°`],
            ['Uphill', `One step of height up takes ${n(1 + S.uphillCost)} times as long as flat ground, and each further step ${n(S.uphillCost)} more`],
            ['Downhill', `Takes ${percent(S.downhillCost)} of the usual time, and it prefers that way`],
            ['Lakes, high mountains, ice, buildings', 'It has to go round. Buildings it eats away'],
            ['Steaming geothermal vents', `Draw it from up to ${n(S.seek.reach)} sectors. Each one covered makes that patch grow ${percent(S.seek.feedBoost)} faster`],
            ['Clean soil', `Makes it hungry: straighter, and up to ${n(H.speed)} times as fast`],
          ],
        },
      ],
      settings: [],
    },
    {
      id: 'growth',
      title: 'Where it comes from',
      text: [
        `Slime grows from **slime vents**, one sector at a time: about ${n(60 / S.secondsPerTile)} a minute for each vent on flat, dark ground.`,
        {
          list: [
            `**At the start** there are ${n(S.startVents)} vents, at least ${n(S.minTilesFromStart)} sectors from the Command Center.`,
            `**A new vent** opens every ${time(S.newVentEvery)}.`,
            `**Early expeditions** get one extra vent close by, so they end sooner: ${CONFIG.pressure.distances.join(', ')} sectors away for the first ${n(CONFIG.pressure.distances.length)}.`,
            '**Polar slime** covers parts of the cold regions from the start. Most of it is dormant.',
          ],
        },
      ],
      settings: ['slime', 'pressure'],
    },
    {
      id: 'aim',
      title: 'What it aims for, and hunger',
      text: [
        {
          list: [
            `**Heat first:** uncovered steaming vents draw it, and a Geothermal Generator smells ${n(S.seek.generatorBonus)} sectors closer than a bare vent. That makes one a target, or a lure.`,
            '**Then the station:** everywhere, it leans a little toward the nearest building.',
            `**Hunger:** it lives off the pollution in the soil. Once the soil is ${percent(H.from)} clean it starts to go hungry, and by 100% it heads almost straight for heat and buildings, grows in long fingers, and moves ${n(H.speed)} times as fast.`,
          ],
        },
        '**So cleaning the soil makes the slime more dangerous.** Build up defenses before many Soil Remediators.',
      ],
      settings: ['slime.seek', 'slime.hunger'],
    },
    {
      id: 'damage',
      title: 'What it does to buildings',
      text: [
        {
          table: [
            ['Stage', 'What happens', 'How long'],
            ['Touched', `Loses ${fine(S.damagePerSecond)} hit points a second for each slime sector against its sides, and can’t mend`, `${minutes([100 / S.damagePerSecond / 4, 100 / S.damagePerSecond])} minutes for 100 hit points (four sectors, or one)`],
            ['Overgrown', 'Switched off, but can still be saved', time(S.overgrownTime)],
            ['Consumed', 'Being dissolved, but can still be saved', time(S.consumeTime)],
            ['Gone', 'Nothing left to salvage', '-'],
          ],
        },
        '**The Command Center gets no second chance:** at 0 hit points it’s lost, and the expedition ends.',
      ],
      settings: ['slime.damagePerSecond', 'slime.overgrownTime', 'slime.consumeTime', 'slime.overgrowth'],
    },
    {
      id: 'laser',
      title: 'The Command Center’s laser',
      text: [
        'An upgrade of the orbiter. It burns the nearest slime sector in range, by itself, whenever there’s enough energy for a shot.',
        { table: [['Laser', 'Telemetry', 'Fires every', 'Energy a shot'], ...L.map((l, i) => [`Level ${i + 1}`, n(l.cost), `${n(l.value)} seconds`, `×${n(l.energy)}`])] },
        {
          list: [
            `**The first shots take ${n(R.levels[0].energy)} energy** at level 1: more than some new stations can store, so build energy storage early. ||Resonance makes them cheaper.||`,
            `**Range:** ${n(CONFIG.orbiter.laser.range)} sectors, up to ${n(Math.max(...T.map((t) => t.value)))} with Targeting.`,
            '**It can be paused** in the Command Center’s window, to save energy.',
          ],
        },
      ],
      settings: ['orbiter.laser', 'orbiter.spokes.laser', 'orbiter.spokes.targeting'],
    },
    {
      id: 'others',
      title: 'Other defenses',
      text: [
        {
          list: [
            `**Defending Salvagers** (Sentinel chip): their drones fly out and burn the slime nearest your buildings. The chip can be made after ${n(chips.sentinel.needs.expeditions)} expeditions of at least a spin, and ${n(chips.sentinel.needs.burned)} slime sectors burned.`,
            `**Armoured chips:** +${percent(chips.armoured.strength)} hit points for a building type, for ${percent(chips.armoured.lessOutput)} of its output.`,
            '**Hull and Repair** upgrades make the Command Center last longer.',
            '**The land itself:** lakes, high mountains and slopes slow slime down. A station on high ground is harder to reach.',
          ],
        },
      ],
      settings: ['chips.sentinel', 'chips.armoured'],
    },
    {
      id: 'learning',
      title: 'Resonance: lasers learn',
      spoiler: true,
      text: [
        'Every sector burned, in all expeditions together, teaches the lasers more about slime. It’s kept for good, and counts for drones too.',
        { table: [['Slime sectors burned', 'Energy a shot (laser level 1)', 'Burns a second sector'], ...R.levels.map((l) => [n(l.from), n(l.energy), l.doubleEvery ? `Every ${n(l.doubleEvery)} shots` : 'Never'])] },
        `**Losing teaches too:** each Command Center lost to slime counts as ${n(R.losses.burned)} sectors burned, for the first ${n(R.losses.most)}.`,
      ],
      settings: ['resonance'],
    },
    {
      id: 'withering',
      title: 'Cutting slime off',
      spoiler: true,
      text: [
        {
          list: [
            `**Slime with no path back to a vent withers:** it stops growing, stops doing harm, and dies at ${n(S.wither.perSecond)} sectors a second, from the cut outward.`,
            `**Buildings under it are freed,** with ${percent(S.wither.rescuedHp)} of their hit points, even while being consumed.`,
            '**It can recover** if living slime grows back into it first.',
            'So burning one thin spot near its vent can kill a whole patch. Dormant polar slime doesn’t wither.',
          ],
        },
      ],
      settings: ['slime.wither'],
    },
    {
      id: 'sealing',
      title: 'Sealing vents',
      spoiler: true,
      text: [
        {
          list: [
            `**With the last Targeting upgrade** (${n(T[T.length - 1].cost)} Telemetry, and ${n(T[T.length - 1].burned!)} sectors burned), shots can collapse a slime vent for good.`,
            `**It takes ${n(R.sealShots)} shots,** from the laser and drones together, and they stay counted.`,
            `**Vents come first** once this is possible, unless slime is within ${n(CONFIG.drones.defend.sealBefore)} sectors of a building.`,
            'What had grown from the vent then withers, unless it touches slime from another.',
          ],
        },
      ],
      settings: ['resonance.sealShots', 'drones.defend.sealBefore'],
    },
    {
      id: 'warnings',
      title: 'Warnings and advice',
      text: [
        {
          list: [
            `**Slime warning:** when it’s within ${n(S.alert.range)} sectors of a building, or ${n(S.alert.range + CONFIG.orbiter.surveyAlert)} with the orbiter’s Survey.`,
            `**Stalemate:** if nothing new has been done for ${time(CONFIG.stalemate.stillSeconds)} and shots take at least ${percent(CONFIG.stalemate.shotShare)} of the energy made, the Command Center says so. Later it recommends ending the expedition. That’s always your choice.`,
          ],
        },
      ],
      settings: ['slime.alert', 'stalemate'],
    },
    {
      id: 'heat-vents',
      title: 'Geothermal vents and slime',
      text: [`Of a planet’s ${n(G.startAwake + G.dormant)} geothermal vents, ${n(G.startAwake)} steam from the start. The others may wake as noon passes over them, and each one that does can change where the slime is heading.`],
      settings: [],
    },
  ],
};
