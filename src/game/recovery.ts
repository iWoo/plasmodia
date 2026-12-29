// Restoring the planet: how much pollution it still holds, and how healthy that makes each part of it. Rules only, no drawing.
//
// What's kept (World.pollution) is the pollution itself: amounts, 1 = as bad as when the first expedition arrived,
// 0 = clean. The Recovery Index and its parts are only readings, worked out from it. Nothing here ever gets worse again.
//
// How the parts hold each other back (numbers: CONFIG.recovery):
// - Air: scrubbers take out a share of what's left each spin, but dirty soil and water keep giving some back, so the air
//   can't get cleaner than those let it (airFloor).
// - Soil: remediators take out a share of what's left each spin, slower while dirty air rains down on it.
// - Water: each lake or ocean on its own, by restorers on its shore, the slower the more water it has, and slower while dirty
//   soil washes into it. Research (Circulation) makes size matter far less. Ponds clear by themselves as air and soil do, and
//   lakes slowly do too, once both are cleaner. Oceans never do.

import { CONFIG, type BuildingType, type RecoveryPart } from './config';
import { tileIndex, tileOf } from './grid';
import { TERRAIN } from './terrain';
import { waterBodies } from './waterBodies';
import { coldPace, defOf, working, type Building, type World } from './world';

/** What still pollutes the planet (see above). */
export interface Pollution {
  /** Greenhouse gases and industrial residue in the air. */
  air: number;
  /** Heavy metals and chemicals in the ground. */
  soil: number;
  /** Each body of water (waterBodies.ts), in their order. */
  water: number[];
}

export const newPollution = (terrain: Uint8Array): Pollution => ({ air: 1, soil: 1, water: waterBodies(terrain).sizes.map(() => 1) });

/** The parts of the Recovery Index, in the order they're shown. */
export const RECOVERY_PARTS: RecoveryPart[] = ['air', 'soil', 'water', 'heat', 'life'];

const cfg = CONFIG.recovery;
const isPond = (size: number) => size < cfg.pond;

/** How polluted the water is, all bodies together: big ones count for more, but less than their size (or only the ocean would matter). */
function waterLeft(w: World): number {
  let sum = 0;
  let all = 0;
  waterBodies(w.terrain).sizes.forEach((size, k) => {
    const weight = size ** cfg.sizeWeight;
    sum += weight * w.pollution.water[k];
    all += weight;
  });
  return all ? sum / all : 0;
}

/** How recovered a part of the planet is: 0 to 1. (Heat and life: docs/plans/roadmap.md, step 2.) */
export function recoveryOf(w: World, part: RecoveryPart): number {
  if (part === 'air') return 1 - w.pollution.air;
  if (part === 'soil') return 1 - w.pollution.soil;
  return part === 'water' ? 1 - waterLeft(w) : 0;
}

/** The Recovery Index, 0 to 1: the average of its parts. */
export const recoveryIndex = (w: World) => RECOVERY_PARTS.reduce((sum, p) => sum + recoveryOf(w, p), 0) / RECOVERY_PARTS.length;

/** How much a restoring building does at its tier, going by its type's number for tier 1 (0: another kind). `now`: as it works at this moment. */
function strength(b: Building, each: number | undefined, now: boolean): number {
  if (!each || (now && !working(b))) return 0;
  return each * cfg.tierGrowth ** (b.tier - 1) * (now ? coldPace(b) : 1);
}

/** The share of the pollution above the floor that a scrubber takes out of the air in a spin. */
export const scrubs = (b: Building, now = false) => strength(b, defOf(b.type).scrubs, now);

/** The share of the pollution left in the soil that a remediator takes out in a spin (before the air slows it). */
export const heals = (b: Building, now = false) => strength(b, defOf(b.type).heals, now);

/** How many sectors of a lake a restorer cleans in a spin (before the soil slows it). */
export const restores = (b: Building, now = false) => strength(b, defOf(b.type).restores, now);

/** How clean the air can get as the soil and water are now: 0 to 1. */
export const airLimit = (w: World) => 1 - airFloor(w);
const airFloor = (w: World) => (cfg.givenBack * (w.pollution.soil + waterLeft(w))) / 2;

/** How fast soil and water recover now, as the parts before them hold them back (1 = at full speed). */
export const soilPace = (w: World) => 1 - cfg.airSlowsSoil * w.pollution.air;
export const waterPace = (w: World) => 1 - cfg.soilSlowsWater * w.pollution.soil;

/** Whether Circulation has been researched: size matters far less. */
const circulates = (w: World) => w.techs.includes('circulation');

/** The work it takes to clean a body of water: its size in sectors, or with Circulation much less for the big ones. */
export function waterWork(w: World, size: number): number {
  const { from, power } = cfg.circulation;
  return circulates(w) && size > from ? from * (size / from) ** power : size;
}

/** The lake or ocean a restorer on this tile would work on: the biggest one still dirty beside it, or if all are clean, the biggest (-1: none. Ponds and rivers don't count). */
export function lakeBeside(w: World, tx: number, ty: number): number {
  const { of, sizes } = waterBodies(w.terrain);
  let best = -1;
  const rank = (k: number) => (w.pollution.water[k] > 0 ? 1e9 : 0) + sizes[k];
  // (Its sides and corners, like the Water Generator's shore.)
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const i = tileIndex(tx + dx, ty + dy);
      if (i < 0 || w.terrain[i] !== TERRAIN.lake || isPond(sizes[of[i]])) continue;
      if (best < 0 || rank(of[i]) > rank(best)) best = of[i];
    }
  return best;
}

/** How many sectors a body of water has. */
export const lakeSize = (w: World, k: number) => waterBodies(w.terrain).sizes[k];

/** The restorers working on a body of water now, together (sectors a spin, with the soil slowing them). */
export const lakeEffort = (w: World, k: number) => w.buildings.reduce((sum, b) => sum + (defOf(b.type).restores && lakeBeside(w, b.tx, b.ty) === k ? restores(b, true) : 0), 0) * waterPace(w);

/** Restorers (tier 1) it would take to clean a body of water in one spin, as things are now. */
export const restorersFor = (w: World, k: number) => Math.ceil((waterWork(w, lakeSize(w, k)) * w.pollution.water[k]) / ((CONFIG.buildings.lakeRestorer.restores ?? 1) * waterPace(w)));

/** A restoring building with nothing left to do for now: it uses no upkeep. */
export function resting(w: World, b: Building): boolean {
  const def = defOf(b.type);
  if (def.scrubs) return w.pollution.air <= airFloor(w);
  if (def.heals) return w.pollution.soil <= 0;
  if (!def.restores) return false;
  const k = lakeBeside(w, b.tx, b.ty);
  return k < 0 || w.pollution.water[k] <= 0;
}

/** Takes a share out of an amount. The last bit goes at a steady pace, or it would never quite be gone. */
const less = (left: number, share: number) => Math.max(0, left - share * Math.max(left, cfg.finish));

/** Called with the slow systems. */
export function updateRecovery(w: World, dt: number) {
  const p = w.pollution;
  const spins = dt / CONFIG.day.length;
  let air = 0;
  let soil = 0;
  const work = new Map<number, number>();
  for (const b of w.buildings) {
    air += scrubs(b, true);
    soil += heals(b, true);
    const water = restores(b, true);
    if (!water) continue;
    const k = lakeBeside(w, b.tx, b.ty);
    if (k >= 0) work.set(k, (work.get(k) ?? 0) + water);
  }
  if (soil) p.soil = less(p.soil, soil * soilPace(w) * spins);
  for (const [k, each] of work) {
    if (p.water[k] <= 0) continue;
    const before = p.water[k];
    const size = lakeSize(w, k);
    p.water[k] = Math.max(0, before - (each * waterPace(w) * spins) / waterWork(w, size));
    if (p.water[k] <= 0) lakeCleaned(w, k);
  }
  // Ponds: as dirty as the air and the ground round them, clean a little before those are.
  const pond = Math.max(0, ((p.air + p.soil) / 2 - cfg.pondsClearAt) / (1 - cfg.pondsClearAt));
  // Lakes: a little by themselves, more and more as the air and the ground clear.
  const alone = cfg.lakesClear * (1 - (p.air + p.soil) / 2) ** 2 * spins;
  waterBodies(w.terrain).sizes.forEach((size, k) => {
    if (isPond(size)) p.water[k] = Math.min(p.water[k], pond);
    else if (size < cfg.ocean && alone && p.water[k] > 0) p.water[k] = less(p.water[k], alone);
  });
  const floor = airFloor(w);
  if (air && p.air > floor) p.air = floor + less(p.air - floor, air * spins);
}

/** One's clean: says so, the first time with what the biggest one left would take. */
function lakeCleaned(w: World, k: number) {
  const { of } = waterBodies(w.terrain);
  w.notices.push({ kind: 'lake', size: lakeSize(w, k), first: cleanLakes(w).clean === 1, at: tileOf(of.indexOf(k)) });
  w.sounds.push('sfx.slot');
}

/** How many lakes and oceans there are, how many are clean, and the biggest still dirty (-1: none). */
export function cleanLakes(w: World): { clean: number; all: number; biggest: number } {
  let clean = 0;
  let all = 0;
  let biggest = -1;
  const { sizes } = waterBodies(w.terrain);
  sizes.forEach((size, k) => {
    if (isPond(size)) return;
    all++;
    if (w.pollution.water[k] <= 0) clean++;
    else if (biggest < 0 || size > sizes[biggest]) biggest = k;
  });
  return { clean, all, biggest };
}

/** The one thing the Command Center would do next (words: advice.recovery.* in the language files). */
export type RecoveryAdvice = 'researchAir' | 'buildAir' | 'researchSoil' | 'buildSoil' | 'researchWater' | 'buildWater' | 'heldBack' | 'moreAir' | 'moreSoil' | 'moreWater' | 'ocean' | 'done';
export function recoveryAdvice(w: World): RecoveryAdvice {
  const p = w.pollution;
  const has = (t: BuildingType) => w.buildings.some((b) => b.type === t);
  const known = (t: BuildingType) => w.techs.includes(defOf(t).tech!);
  const lakes = cleanLakes(w);
  if (p.air > 0 && !known('scrubber')) return 'researchAir';
  if (p.air > airFloor(w) && !has('scrubber')) return 'buildAir';
  if (p.soil > 0 && !known('soilRemediator')) return 'researchSoil';
  if (p.soil > 0 && !has('soilRemediator')) return 'buildSoil';
  if (lakes.biggest >= 0 && !known('lakeRestorer')) return 'researchWater';
  if (lakes.biggest >= 0 && !w.buildings.some((b) => defOf(b.type).restores && !resting(w, b))) return 'buildWater';
  // The scrubbers have caught up: only soil and water can help the air now.
  if (p.air > 0 && p.air <= airFloor(w)) return 'heldBack';
  if (lakes.biggest >= 0 && !circulates(w) && lakes.clean >= cfg.lakesBeforeOcean) return 'ocean';
  // Otherwise whichever is furthest behind.
  const behind = Math.max(p.air, p.soil, waterLeft(w));
  if (behind <= 0) return 'done';
  return behind === p.soil ? 'moreSoil' : behind === p.air ? 'moreAir' : 'moreWater';
}

/** How much more a building type makes thanks to the planet's recovery (0.1 = 10% more). */
export function recoveryBonus(w: World, type: BuildingType): number {
  const helps = defOf(type).recoveryBonus;
  return helps ? recoveryOf(w, helps.part) * helps.most : 0;
}
