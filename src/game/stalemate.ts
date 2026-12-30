// The Command Center notices a stalemate: the slime takes most of the energy (laser and drones), and nothing new gets
// done. First it says what it sees, and what helps; if nothing changes, it recommends ending the expedition, which
// the player decides (Expedition's stats.advice). Numbers: CONFIG.stalemate. Words: advice.* in the language files.

import { CONFIG } from './config';
import type { World } from './world';

/** What the Command Center has said so far in this expedition. */
export const ADVICE = { none: 0, observed: 1, recommended: 2, declined: 3 } as const;

/** The share of the energy made lately that went into shots (0 to 1). */
export function shotShare(w: World): number {
  const { spent, made } = w.cache.stalemate;
  return made > 0 ? Math.min(1, spent / made) : 0;
}

/** Something was built, upgraded or researched: no stalemate (any more). */
export function progressed(w: World) {
  w.cache.stalemate.still = 0;
  if (w.stats.advice !== ADVICE.declined) w.stats.advice = ADVICE.none;
}

/** The player would rather go on: nothing more about it in this expedition. */
export function declineAdvice(w: World) {
  w.stats.advice = ADVICE.declined;
}

/** `made`: the energy the field station made in this step; `most`: how much it can hold. */
export function updateStalemate(w: World, dt: number, made: number, most: number) {
  const cfg = CONFIG.stalemate;
  const c = w.cache.stalemate;
  // (Averages that slowly forget: about the last overSeconds.)
  const keep = Math.exp(-dt / cfg.overSeconds);
  c.spent = c.spent * keep + c.shots;
  c.made = c.made * keep + made;
  c.shots = 0;
  // (Research under way is progress too.)
  if (w.research.length) return progressed(w);
  c.still += dt;
  const { stats } = w;
  if (stats.advice >= ADVICE.recommended || c.still < cfg.stillSeconds) return;
  if (stats.advice === ADVICE.observed && w.time < stats.advisedAt + cfg.againSeconds) return;
  if (shotShare(w) < cfg.shotShare || w.resources.energy > most * cfg.energyBelow) return;
  stats.advice++;
  stats.advisedAt = w.time;
  w.notices.push({ kind: 'stalemate', step: stats.advice, share: shotShare(w) });
  w.sounds.push('sfx.slot');
}
