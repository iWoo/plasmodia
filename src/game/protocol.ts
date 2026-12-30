// The restoration protocol: a new player's first buildings, and the first look at a planet. Rules only, no drawing. (The
// goals after those: goals.ts.)
//
// - Steps (CONFIG.protocol.steps): buildings to put up. Each is done for good, the first time ever, in any order:
//   they belong to the player (Orbiter.protocol).
// - Scans (CONFIG.protocol.scans): they run by themselves, all at once, while there's a field station. They
//   belong to the planet (World.scanned), so losing a Command Center doesn't start them again.

import { CONFIG } from './config';
import type { World } from './world';

export type ProtocolStep = keyof typeof CONFIG.protocol.steps;
export const PROTOCOL_STEPS = Object.keys(CONFIG.protocol.steps) as ProtocolStep[];
export type Scan = keyof typeof CONFIG.protocol.scans;
export const SCANS = Object.keys(CONFIG.protocol.scans) as Scan[];

/** A goal of the protocol (goals.ts; seal: not a goal, but noted the same way when it happens). */
export const GOALS = [...PROTOCOL_STEPS, 'assess', 'lab', 'learn', 'allocate', 'slime', 'begin', 'lake', 'quarter', 'half', 'most', 'seal'] as const;
export type Goal = (typeof GOALS)[number];

const LONGEST = Math.max(...Object.values(CONFIG.protocol.scans));

/** How many of a step's buildings are up (finished ones; all of them once the step is done). */
export function stepCount(w: World, step: ProtocolStep): number {
  const most = CONFIG.protocol.steps[step];
  if (w.orbiter.protocol.includes(step)) return most;
  return Math.min(most, w.buildings.filter((b) => b.type === step && b.buildLeft === 0).length);
}

/** How far a scan is: 0 to 1 = finished. */
export const scanShare = (w: World, scan: Scan) => Math.min(1, w.scanned / CONFIG.protocol.scans[scan]);

/** Called with the slow systems: the scans go on, and finished steps are ticked off. */
export function updateProtocol(w: World, dt: number) {
  w.scanned = Math.min(LONGEST, w.scanned + dt);
  for (const step of PROTOCOL_STEPS)
    if (!w.orbiter.protocol.includes(step) && stepCount(w, step) >= CONFIG.protocol.steps[step]) w.orbiter.protocol.push(step);
}
