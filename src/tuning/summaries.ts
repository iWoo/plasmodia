// What each building, chip and technology does, for the tuning page and the manual: beside its heading, and for the chips' strength (which means
// something else for each kind). The numbers come from the config. The words players see are in src/lang/en.json.

import { CONFIG, type BuildingType, type ChipKind, type TechDef, type TechKind } from '../game/config';
import { fine, n, name, percent } from './manual/words';

const C = CONFIG.chips;
const T: Record<TechKind, TechDef> = CONFIG.techs;
const B = CONFIG.buildings;
const D = CONFIG.drones;
const CIRCULATION = CONFIG.recovery.circulation;
const HARM = CONFIG.weather.harm;

const CHIPS: Record<ChipKind, { does: string; strength: string }> = {
  cluster: {
    does: 'Rewards building the same type side by side.',
    strength: `More output for each working building of the same type touching it, corners too (${fine(C.cluster.strength)} = ${percent(C.cluster.strength)} each). Up to ${n(C.cluster.most)} neighbours count, so one chip gives ${percent(C.cluster.strength * C.cluster.most)} at most.`,
  },
  learning: {
    does: 'Output grows slowly for as long as the chip stays where it is. It costs more upkeep as it learns. Moving it starts it again.',
    strength: `The most extra output it can learn (${fine(C.learning.strength)} = ${percent(C.learning.strength)}). At ${percent(C.learning.perMinute)} a minute, that takes ${n(C.learning.strength / C.learning.perMinute)} minutes of work.`,
  },
  armoured: {
    does: 'Tougher buildings that make a little less.',
    strength: `Extra hit points: ${percent(C.armoured.strength)} more now (0.5 = half as many again, 1 = twice as many).`,
  },
  efficient: {
    does: 'Lower upkeep, for a little less output.',
    strength: `The share of upkeep saved (${fine(C.efficient.strength)} = ${percent(C.efficient.strength)}). All of a type's chips together save ${percent(CONFIG.upkeep.mostSaved)} at most.`,
  },
  insulated: {
    does: 'The Cryophile chip: more output in the cold. It doesn’t protect against it.',
    strength: `Extra output on ground colder than the "below" setting, now ${n(C.insulated.below)}° (${fine(C.insulated.strength)} = ${percent(C.insulated.strength)}). Below ${n(HARM.coldBelow)}° the cold also slows buildings to ${percent(HARM.coldPace)}, so one chip brings a building to ${percent((1 + C.insulated.strength) * HARM.coldPace)} of its usual output there.`,
  },
  heatshield: {
    does: 'The Thermophile chip: more output in the heat. It doesn’t protect against it.',
    strength: `Extra output on ground hotter than the "above" setting, now ${n(C.heatshield.above)}° (${fine(C.heatshield.strength)} = ${percent(C.heatshield.strength)}). Over ${n(HARM.hotFrom)}° buildings also lose hit points.`,
  },
  capacitor: {
    does: 'For Salvagers only: faster drones, with more shots when they defend.',
    strength: `Extra shots each drone gets on a flight when defending, on top of the usual ${n(D.defend.shots)} (a whole number). How much faster drones fly is the "flight" setting.`,
  },
  sentinel: {
    does: 'For Salvagers only, one at most: each Salvager can be switched between salvaging and defending against slime.',
    strength: 'Has no effect: this chip only turns defending on, and works the same at any number.',
  },
};

/** All the storage there is with this technology and the ones before it (1 = none). */
const storageWith = (kind: TechKind): number => (T[kind].storageBonus ?? 0) + (T[kind].needs ? storageWith(T[kind].needs) : 1);
const storage = (kind: TechKind) => `Every resource: room for ${percent(T[kind].storageBonus!)} more than without research. With the ones before it, ${fine(storageWith(kind))} times the room in all.`;
/** (Each step of range research adds less than the one before.) */
const rangeAt = (steps: number) => {
  let k = 1;
  for (let i = 0; i < steps; i++) k += D.rangeGrowth * D.rangeFalloff ** i;
  return Math.floor(B.salvager.salvageRange * k);
};
const range = (step: number) => `Every Salvager's drones reach ${n(rangeAt(step))} sectors, instead of ${n(rangeAt(step - 1))}.`;
const speed = (kind: TechKind, more = '') => `Every Salvager's drones fly ${more}${percent(T[kind].droneSpeed!)} faster (of their speed without research).`;
const cargo = (kind: TechKind, more = '') => `Every Salvager's drones bring back ${more}${percent(T[kind].droneCarry!)} more metal each trip (of their load without research).`;

const TECHS: Record<TechKind, string> = {
  storage1: storage('storage1'),
  storage2: storage('storage2'),
  storage3: storage('storage3'),
  storage4: storage('storage4'),
  geothermal: `Unlocks the ${name('building.geo')}: ${n(B.geo.produces.energy)} energy an income cycle, day and night, but only on a steaming geothermal vent, and it draws slime.`,
  polar1: 'Not in the lab for now: it comes back with Biomass. Building can go further into the cold toward the poles, though not onto the ice caps.',
  polar2: 'Not in the lab for now: it comes back with Biomass. Building can go anywhere, ice caps included.',
  climate: `Unlocks the ${name('building.climate')}, which keeps everything within ${n(B.climate.climate.radius)} sectors at a mild ${n(B.climate.climate.target)}°, safe from heat and cold.`,
  airChemistry: `Unlocks the ${name('building.scrubber')}, which cleans the planet's air.`,
  soilEcology: `Unlocks the ${name('building.soilRemediator')}, which cleans the planet's soil.`,
  waterTreatment: `Unlocks the ${name('building.lakeRestorer')}, which cleans the lake or ocean it's built beside.`,
  planetaryClimate: `Unlocks the ${name('building.siphon')}, which beams the planet's surplus heat into space.`,
  circulation: `Lakes and oceans of more than ${n(CIRCULATION.from)} sectors take far less work to clean, and the bigger they are, the more it saves.`,
  droneRange1: range(1),
  droneRange2: range(2),
  droneRange3: range(3),
  droneSpeed1: speed('droneSpeed1'),
  droneSpeed2: speed('droneSpeed2', 'another '),
  droneCarry1: cargo('droneCarry1'),
  droneCarry2: cargo('droneCarry2', 'another '),
};

const BUILDINGS: Record<BuildingType, string> = {
  command: 'Where the station starts. Losing it ends the expedition.',
  solar: 'Makes energy while the sun is up.',
  mine: 'Makes metal, more beside mountains.',
  water: 'Makes water, more beside lakes and in the rain.',
  bio: 'Makes biomass from water.',
  salvager: 'Sends out drones that strip wrecks and ruins for metal.',
  lab: 'Researches chips and technologies.',
  geo: 'Makes energy day and night, on a steaming geothermal vent.',
  climate: 'Keeps the land around it mild, for energy.',
  scrubber: "Cleans the planet's air.",
  soilRemediator: "Cleans the planet's soil.",
  lakeRestorer: "Cleans the lake or ocean it's built beside.",
  siphon: "Beams the planet's surplus heat into space.",
  battery: 'Holds more energy.',
  depot: 'Holds more metal.',
  tank: 'Holds more water.',
  silo: 'Holds more biomass.',
};

const ALL: Record<string, string> = {};
for (const [id, does] of Object.entries(BUILDINGS)) ALL[`buildings.${id}`] = does;
for (const [kind, { does, strength }] of Object.entries(CHIPS)) Object.assign(ALL, { [`chips.${kind}`]: does, [`chips.${kind}.strength`]: strength });
for (const [kind, does] of Object.entries(TECHS) as [TechKind, string][]) {
  const { needs } = T[kind];
  ALL[`techs.${kind}`] = needs ? `${does} Needs ${name(`tech.${needs}`)} first.` : does;
}

/** What a building, a chip, a technology or a chip's strength does, by its path in the config. */
export const summary = (path: string): string | undefined => ALL[path];
