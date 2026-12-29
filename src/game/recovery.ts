// Restoring the planet: how much pollution it still holds, and how healthy that makes each part of it. Rules only, no drawing.
//
// What's kept (World.pollution) is the pollution itself: an amount, 1 = as bad as when the first expedition arrived,
// 0 = clean. The Recovery Index and its parts are only readings, worked out from it.
//
// The air: each scrubber takes out a share of what's left, while the ground keeps leaking a little. So each further
// scrubber helps less, and they stop gaining where the two balance out: scrubbers alone never get it all.
// The air never gets worse again (the leak only eats into what the scrubbers gain): recovery isn't lost.

import { CONFIG, type BuildingType, type RecoveryPart } from './config';
import { coldPace, defOf, working, type Building, type World } from './world';

/** What still pollutes the planet (see above). */
export interface Pollution {
  /** Greenhouse gases and industrial residue in the air. */
  air: number;
}

export const newPollution = (): Pollution => ({ air: 1 });

/** The parts of the Recovery Index, in the order they're shown. */
export const RECOVERY_PARTS: RecoveryPart[] = ['air', 'heat', 'water', 'life'];

/** How recovered a part of the planet is: 0 to 1. (Heat, water and life: docs/plans/roadmap.md, step 2.) */
export function recoveryOf(w: World, part: RecoveryPart): number {
  return part === 'air' ? 1 - w.pollution.air : 0;
}

/** The Recovery Index, 0 to 1: the average of its parts. */
export const recoveryIndex = (w: World) => RECOVERY_PARTS.reduce((sum, p) => sum + recoveryOf(w, p), 0) / RECOVERY_PARTS.length;

/** The share of what's left in the air that a scrubber takes out in a day, at its tier (0: another kind of building). `now`: as it works at this moment. */
export function scrubs(b: Building, now = false): number {
  const each = defOf(b.type).scrubs;
  if (!each || (now && !working(b))) return 0;
  return each * CONFIG.recovery.tierGrowth ** (b.tier - 1) * (now ? coldPace(b) : 1);
}

/** All the scrubbers working now, together. */
const allScrubs = (w: World) => w.buildings.reduce((sum, b) => sum + scrubs(b, true), 0);

/** How much cleaner the air gets in a day at this moment (of all there was at first). */
export const airPerSpin = (w: World, taken = allScrubs(w)) => Math.max(0, taken * w.pollution.air - CONFIG.recovery.leak);

/** How far the scrubbers working now can bring the air (0 to 1), or where it is already if that's further. */
export function airLimit(w: World): number {
  const taken = allScrubs(w);
  return Math.max(recoveryOf(w, 'air'), taken ? 1 - CONFIG.recovery.leak / taken : 0);
}

/** Called with the slow systems. */
export function updateRecovery(w: World, dt: number) {
  const change = (airPerSpin(w) * dt) / CONFIG.day.length;
  if (change) w.pollution.air = Math.max(0, w.pollution.air - change);
}

/** How much more a building type makes thanks to the planet's recovery (0.1 = 10% more). */
export function recoveryBonus(w: World, type: BuildingType): number {
  const helps = defOf(type).recoveryBonus;
  return helps ? recoveryOf(w, helps.part) * helps.most : 0;
}
