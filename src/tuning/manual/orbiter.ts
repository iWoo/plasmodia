// The manual's tab on the orbiter and expeditions (see ../manualTabs.ts).

import type { ManualTab } from '../../devtools/manualPage';
import { CONFIG } from '../../game/config';
import { FIRSTS, SPOKES, type Spoke, type SpokeLevel } from '../../game/orbiter';
import { n, name, percent, range, time } from './words';

const O = CONFIG.orbiter;
const A = O.award;
const levels = (s: Spoke): readonly SpokeLevel[] => O.spokes[s].levels;
const last = (s: Spoke) => levels(s)[levels(s).length - 1].value;
const pays = (amount: number, c: { per: number; power: number }) => n(Math.floor((amount / c.per) ** c.power));
const FAR = CONFIG.buildings.command.buildRange;

const DOES: Record<Spoke, string> = {
  hull: `The Command Center gets up to ${n(last('hull'))} more hit points (it has ${n(CONFIG.buildings.command.hitPoints)})`,
  repair: `Buildings within ${n(O.repairRange)} sectors of it mend up to ${n(last('repair'))} times as fast`,
  standby: `Switched-off and cut-off buildings decay half as fast. Then reserve power: cut-off ones keep running for ${n(CONFIG.orbiter.spokes.standby.levels[1].reserve ?? 0)} seconds. Then no decay at all`,
  automation: `Climate Regulators get an automatic setting: they run only when something in their circle needs it, and ${n(last('automation'))} seconds longer`,
  reach: `Build up to ${n(FAR + last('reach'))} sectors from the Command Center, instead of ${n(FAR)}`,
  relay: `Build up to ${n(CONFIG.buildRange.radius + last('relay'))} sectors from every other building, instead of ${n(CONFIG.buildRange.radius)}`,
  laser: `The Command Center burns slime by itself: at first within ${n(levels('laser')[0].tiles ?? 0)} sectors every ${n(levels('laser')[0].value)} seconds, in the end within ${n(Math.max(...levels('laser').map((l) => l.tiles ?? 0)))} every ${n(last('laser'))}. Each level takes a little more energy a shot. ||The last one seals slime vents||`,
  cargo: `Land with up to ${percent(last('cargo'))} of what the station can hold, on top of the usual`,
  economy: `Prices grow up to ${percent(last('economy'))} less with each building and upgrade`,
  biopower: `Bioreactors from tier ${n(O.biopower.fromTier)} also make energy`,
  drone: `The Command Center gets a salvage drone that reaches ${n(O.droneRange)} sectors`,
  fabrication: `Command Centers print while the game is closed, then in as little as ${time(CONFIG.rack.printSeconds * last('fabrication'))}`,
  labs: `Up to ${n(1 + last('labs'))} Research Laboratories`,
  survey: `Slime is reported ${n(O.surveyAlert)} sectors further away and weather ${time(CONFIG.weather.surveyWarn)} sooner, then a choice of up to ${n(last('survey'))} landing sites`,
};

export const ORBITER: ManualTab = {
  id: 'orbiter',
  title: 'Orbiter & expeditions',
  about: 'What an expedition is, what survives it, the Telemetry it pays, and what that buys.',
  topics: [
    {
      id: 'glance',
      title: 'When an expedition ends',
      text: [
        'It ends when the Command Center is lost, or when you choose to end it.',
        {
          table: [
            ['Kept', 'Lost or started again'],
            ['The planet’s recovery', 'Resources'],
            ['Technologies, chips and chip slots', 'Buildings: they become ruins to salvage'],
            ['Telemetry and the orbiter’s upgrades', 'Research still under way'],
            ['Wrecks and older ruins, as they were left', 'Slime, which starts again from new vents'],
            ['||What the lasers have learned about slime||', 'Geothermal vents that had woken'],
          ],
        },
        'The next Command Center lands somewhere else on the same planet.',
      ],
      settings: [],
    },
    {
      id: 'telemetry',
      title: 'Telemetry',
      text: [
        'Paid when an expedition ends, added together and rounded down.',
        {
          table: [
            ['For', 'Pays'],
            ['Time', `${[1, 4, 12, 50].map((x) => `${pays(x, A.time)} for ${n(x)}`).join(', ')} spins`],
            ['Resources gathered', `${[6000, 100000, 1000000, 10000000].map((x) => `${pays(x, A.gathered)} for ${n(x)}`).join(', ')}`],
            ['Slime sectors burned', `${[25, 100, 500, 2000].map((x) => `${pays(x, A.cleared)} for ${n(x)}`).join(', ')}`],
            ['Planet restored', `${pays(0.01, A.restored)} for each 1% of the Recovery Index gained`],
            ...FIRSTS.map((f) => [name(`first.${f}`), `${n(O.firsts[f].pays)}, once ever`]),
          ],
        },
        '**Time, resources and slime pay less and less** the more there is, so several solid expeditions pay better than one endless one, and waiting in a stalemate pays little. Restoring the planet always pays the same.',
      ],
      settings: ['orbiter.award', 'orbiter.firsts'],
    },
    {
      id: 'upgrades',
      title: 'Upgrades',
      text: [
        'Bought between expeditions and kept for good, on every planet. They can be paid for bit by bit, but not taken back.',
        { table: [['Upgrade', 'What it does', 'Telemetry for each level'], ...SPOKES.map((s) => [name(`orbiter.${s}`), DOES[s], levels(s).map((l) => n(l.cost)).join(', ')])] },
      ],
      settings: ['orbiter'],
    },
    {
      id: 'command-centers',
      title: 'Spare Command Centers and landing',
      text: [
        {
          list: [
            `**The orbiter holds ${n(CONFIG.rack.size)},** and each expedition uses one. It prints new ones, one at a time, in ${time(CONFIG.rack.printSeconds)} each.`,
            '**While the game is closed,** nothing goes on unless the Fabrication upgrade is fitted. Then only the printing does.',
            `**Salvaging an old station’s ruins** makes up to ${percent(CONFIG.rack.recycled)} of one.`,
            `**It lands** on a random open spot, within ${n(CONFIG.newCommand.nearSalvage)} sectors of a wreck or ruin.`,
          ],
        },
      ],
      settings: ['rack', 'orbiter.siteSpacing', 'newCommand'],
    },
    {
      id: 'protocol',
      title: 'The protocol',
      text: [
        'The checklist at the top left. It suggests what to do or find out next. Nothing in it is required, and nothing is paid for it.',
        {
          list: [
            '**Establish:** the first buildings, and assessing the planet.',
            '**Understand:** run a laboratory, learn from an expedition, allocate Telemetry, study the slime.',
            `**Restore:** begin on air, soil and water, restore a first lake, then all three at ${[CONFIG.protocol.marks.quarter, CONFIG.protocol.marks.half, CONFIG.protocol.marks.most].map(percent).join(', ')}.`,
            `**Scans** run by themselves, once for each planet, and take ${range([Math.min(...Object.values(CONFIG.protocol.scans)) / 60, Math.max(...Object.values(CONFIG.protocol.scans)) / 60])} minutes.`,
          ],
        },
      ],
      settings: ['protocol'],
    },
    {
      id: 'history',
      title: 'Recovery history',
      text: [`Once a spin, the game notes how far each part has recovered, and what the station made and used. It keeps up to ${n(CONFIG.history.most)} rows and thins out the oldest. The Archive, a room of the orbiter, shows it as graphs, once ${n(CONFIG.history.opensAfter)} expeditions are finished. Its first tab, the Status Report, makes a picture to save or share, from expedition ${n(CONFIG.history.cardAfter + 1)} on. Options → Expeditions copies it as text.`],
      settings: ['history'],
    },
  ],
};
