// The manual's tab on research and chips (see ../manualTabs.ts).

import type { ManualTab } from '../../devtools/manualPage';
import { CONFIG, type ChipDef, type ChipKind, type TechDef, type TechKind } from '../../game/config';
import { BUILDINGS, amounts, fine, line, n, name, percent, time } from './words';

const C = CONFIG.chips;
const SLOTS = CONFIG.chipSlots;
const TECHS = (Object.entries(CONFIG.techs) as [TechKind, TechDef][]).filter(([, t]) => !t.later);

/** What a technology does, from its numbers. */
function gives(kind: TechKind, t: TechDef): string {
  const opens = BUILDINGS.find(([, b]) => b.tech === kind);
  if (opens) return name(`building.${opens[0]}`);
  if (t.storageBonus) return `+${percent(t.storageBonus)} storage of everything`;
  if (t.droneRange) return 'Drones reach further';
  if (t.droneSpeed) return `Drones fly ${percent(t.droneSpeed)} faster`;
  if (t.droneCarry) return `Drones carry ${percent(t.droneCarry)} more`;
  return kind === 'circulation' ? 'Big lakes and oceans take far less work to clean' : '-';
}
const DOES: Record<ChipKind, string> = {
  cluster: `+${percent(C.cluster.strength)} output for each building of the same type touching it, up to ${n(C.cluster.most)}`,
  learning: `Learns +${percent(C.learning.perMinute)} output a minute, up to ${percent(C.learning.strength)}, and costs up to ${percent(C.learning.moreUpkeep)} more upkeep. Moving it starts it again`,
  armoured: `+${percent(C.armoured.strength)} hit points, −${percent(C.armoured.lessOutput)} output`,
  efficient: `−${percent(C.efficient.strength)} upkeep, −${percent(C.efficient.lessOutput)} output`,
  insulated: `+${percent(C.insulated.strength)} output below ${n(C.insulated.below)}°`,
  heatshield: `+${percent(C.heatshield.strength)} output above ${n(C.heatshield.above)}°`,
  capacitor: `Salvagers only: drones fly ${percent(C.capacitor.flight)} faster and get ${n(C.capacitor.strength)} more shot a flight`,
  sentinel: `Salvagers only, one of them: lets drones defend`,
};

export const RESEARCH: ManualTab = {
  id: 'research',
  title: 'Research & chips',
  about: 'What the Research Laboratory can work out: technologies that unlock things, and chips that change a whole type of building.',
  topics: [
    {
      id: 'glance',
      title: 'How research works',
      text: [
        {
          list: [
            '**One project at a time** for each working Research Laboratory. A station can have one, or up to three with the orbiter’s Labs.',
            '**What’s learned is kept** when an expedition ends: technologies, chips and chip slots. A project still under way is lost, with what it cost.',
            `**In the cold** (below ${n(CONFIG.weather.harm.coldBelow)}°) a laboratory works at ${percent(CONFIG.weather.harm.coldPace)} speed. Without upkeep, or overgrown, it stops.`,
          ],
        },
      ],
      settings: [],
    },
    {
      id: 'technologies',
      title: 'Technologies',
      text: [
        'Each is researched once.',
        {
          table: [
            ['Technology', 'Gives', 'Needs first', 'Costs', 'Takes'],
            ...TECHS.map(([kind, t]) => line(`techs.${kind}`, [name(`tech.${kind}`), gives(kind, t), t.needs ? name(`tech.${t.needs}`) : '-', amounts(t.researchCost), time(t.researchTime)])),
          ],
        },
        'Storage bonuses are added together, then multiply everything the station can hold.',
      ],
      settings: ['techs'],
    },
    {
      id: 'chips',
      title: 'Chips',
      text: [
        'A chip goes into a slot of a **building type**, and works for every building of that type at once.',
        { table: [['Chip', 'Does', 'First one costs'], ...(Object.entries(C) as [ChipKind, ChipDef][]).map(([kind, c]) => [name(`chip.${kind}`), DOES[kind], amounts(c.researchCost)])] },
        {
          list: [
            `**Each further chip** of a kind costs ${fine(CONFIG.researchCostGrowth)} times the last.`,
            '**Several together:** what they add to output is added up. What they take off is multiplied, so output never reaches nothing.',
            `**A Learning chip’s upkeep** rises as it learns: ${percent(C.learning.moreUpkeep)} more once it has learned everything, and each one adds its own.`,
            `**Upkeep** can’t be cut by more than ${percent(CONFIG.upkeep.mostSaved)}.`,
            '**They can be moved** freely in the Cortex.',
          ],
        },
      ],
      settings: ['chips', 'researchCostGrowth', 'upkeep.mostSaved'],
    },
    {
      id: 'slots',
      title: 'Chip slots',
      text: [
        {
          table: [
            ['Slot', 'Opens'],
            ['First', 'Open from the start'],
            ['Second', `Once that building type has made ${n(SLOTS.resourcesFor2nd)} resources in all, in all expeditions. What’s lost to full storage doesn’t count`],
            ['Third', `Once one of that type is tier ${n(SLOTS.tierFor3rd)} (and the second is open)`],
            ['Fourth and up', 'Not in the game yet'],
          ],
        },
      ],
      settings: ['startChipSlots', 'chipSlots'],
    },
  ],
};
