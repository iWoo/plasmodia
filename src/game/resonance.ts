// Resonance: what the lasers have learned about each lifeform by burning it, in all expeditions together
// (Orbiter.resonance: kept for good, on every planet). Each milestone makes a shot cheaper or stronger. A Command Center
// lost to a lifeform teaches a little too. Numbers: CONFIG.resonance. Plan: docs/plans/slime-defense.md.

import { CONFIG, type Lifeform } from './config';
import type { Orbiter } from './orbiter';
import type { World } from './world';

/** The last milestone reached (0: none yet, only the start). */
export function resonanceLevel(o: Orbiter, life: Lifeform): number {
  const { levels } = CONFIG.resonance;
  let n = 0;
  while (n + 1 < levels.length && o.resonance[life] >= levels[n + 1].from) n++;
  return n;
}

/** What a laser shot costs and does against a lifeform now, before the laser's upgrades make it cost more (world.ts shotEnergy). */
export const shotAt = (o: Orbiter, life: Lifeform) => CONFIG.resonance.levels[resonanceLevel(o, life)];

/** Adds to what's known about a lifeform. True if that reached a milestone. */
function learn(o: Orbiter, life: Lifeform, amount: number): boolean {
  const before = resonanceLevel(o, life);
  o.resonance[life] += amount;
  return resonanceLevel(o, life) > before;
}

/** This many sectors (or, later, enemies) were burned: they count for Telemetry and for Resonance, and a milestone is announced. */
export function countBurned(w: World, life: Lifeform, amount: number) {
  w.stats.cleared += amount;
  if (!learn(w.orbiter, life, amount)) return;
  w.notices.push({ kind: 'resonance', life, level: resonanceLevel(w.orbiter, life) });
  w.sounds.push('sfx.slot');
}

/** The Command Center was lost to a lifeform: its last readings teach something, the first few times. */
export function learnFromLoss(w: World, life: Lifeform) {
  const { burned, most } = CONFIG.resonance.losses;
  if (w.orbiter.losses[life] >= most) return;
  w.orbiter.losses[life]++;
  learn(w.orbiter, life, burned);
  // (The console tells it, when the expedition ends.)
  w.stats.taught += burned;
}
