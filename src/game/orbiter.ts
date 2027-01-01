// The orbiter's upgrades and what they're bought with (Telemetry). Numbers: CONFIG.orbiter.
//
// Both belong to the player, not to a planet: they're kept when a Command Center is lost and
// when a new planet starts. Telemetry is worked out from what an expedition did, and paid when it ends.
// Upgrades are bought between expeditions (see buyUpgrade in world.ts, and OrbiterWindow.tsx).

import { CONFIG, LIFEFORMS, type Lifeform } from './config';
import { GOALS, PROTOCOL_STEPS, type Goal, type ProtocolStep } from './protocol';
import { recoveryIndex } from './recovery';
import type { World } from './world';

/** The kinds of upgrade: each is a spoke of the wheel, in the order they go round it (clockwise from the top). */
export type Spoke = keyof typeof CONFIG.orbiter.spokes;
export const SPOKES = Object.keys(CONFIG.orbiter.spokes) as Spoke[];

/** Things that pay extra Telemetry the first time ever. */
export type First = keyof typeof CONFIG.orbiter.firsts;
export const FIRSTS = Object.keys(CONFIG.orbiter.firsts) as First[];

export interface Orbiter {
  /** Telemetry held. */
  telemetry: number;
  /** How many upgrades each spoke has. */
  levels: Record<Spoke, number>;
  /** Telemetry already invested in each spoke's next upgrade. */
  paid: Record<Spoke, number>;
  /** The firsts already paid for. */
  firsts: First[];
  /** Steps of the restoration protocol done (protocol.ts). */
  protocol: ProtocolStep[];
  /** Goals of the protocol reached (goals.ts). */
  goals: Goal[];
  /** What's been burned of each lifeform, in all expeditions together, and how many Command Centers it took that taught something (resonance.ts). */
  resonance: Record<Lifeform, number>;
  losses: Record<Lifeform, number>;
  /** Expeditions finished that lasted at least a spin (a day on the planet). */
  expeditions: number;
  /** Whether slime cut off from its vent has been seen withering (announced the first time ever). */
  sawWither: boolean;
  /** How many steps Standby had when this was saved (older saves: none, it had two: see readOrbiter). */
  standbySteps: number;
  /** How many steps the laser had when this was saved (older saves: none, its reach was a line of its own: see readOrbiter). */
  laserSteps: number;
}

/** One level of a spoke. `value`: what the spoke does at this level (see each spoke in CONFIG.orbiter). */
export interface SpokeLevel {
  cost: number;
  value: number;
  /** laser: how far it reaches (tiles). */
  tiles?: number;
  /** laser: how many times Resonance's price a shot takes (not the drones'). */
  energy?: number;
  /** standby: seconds cut-off buildings keep running. */
  reserve?: number;
  /** laser: from this one on, vents can be sealed. */
  seals?: boolean;
  /** Slime sectors burned in all before it can be bought. */
  burned?: number;
}

const noLife = () => Object.fromEntries(LIFEFORMS.map((l) => [l, 0])) as Record<Lifeform, number>;

export function newOrbiter(): Orbiter {
  const none = () => Object.fromEntries(SPOKES.map((s) => [s, 0])) as Record<Spoke, number>;
  return { telemetry: 0, levels: none(), paid: none(), firsts: [], protocol: [], goals: [], resonance: noLife(), losses: noLife(), expeditions: 0, sawWither: false, standbySteps: levelsOf('standby').length, laserSteps: levelsOf('laser').length };
}

export const levelsOf = (spoke: Spoke): readonly SpokeLevel[] => CONFIG.orbiter.spokes[spoke].levels;

/** What a spoke does now (its latest level's value), or `none` without any. */
export function fitted(w: World, spoke: Spoke, none = 0): number {
  const n = w.orbiter.levels[spoke];
  return n > 0 ? levelsOf(spoke)[n - 1].value : none;
}

/** A spoke's next upgrade (null: it has them all). */
export function nextLevel(o: Orbiter, spoke: Spoke): SpokeLevel | null {
  return levelsOf(spoke)[o.levels[spoke]] ?? null;
}

/** What a spoke's next upgrade waits for, besides Telemetry and the ones before it (null: nothing). */
export type Waits = { spoke: Spoke; level: number } | { burned: number; of: number };
export function waitsFor(o: Orbiter, spoke: Spoke): Waits | null {
  const next = nextLevel(o, spoke);
  if (!next) return null;
  const { needs } = CONFIG.orbiter.spokes[spoke] as { needs?: { spoke: Spoke; level: number } };
  if (needs && o.levels[needs.spoke] < needs.level) return needs;
  return next.burned && o.resonance.slime < next.burned ? { burned: o.resonance.slime, of: next.burned } : null;
}

/** Seconds that buildings cut off from the Command Center keep running. */
export const reservePower = (o: Orbiter) => levelsOf('standby')[o.levels.standby - 1]?.reserve ?? 0;

/** Whether shots can seal slime vents by now. */
export const canSeal = (o: Orbiter) => levelsOf('laser').slice(0, o.levels.laser).some((l) => l.seals);

/** How far the Command Center's laser reaches (tiles; 0 without one). */
export const laserReach = (o: Orbiter) => levelsOf('laser')[o.levels.laser - 1]?.tiles ?? 0;

/** What's left to pay for a spoke's next upgrade (0: it has them all). */
export const leftToPay = (o: Orbiter, spoke: Spoke) => Math.max(0, (nextLevel(o, spoke)?.cost ?? 0) - o.paid[spoke]);

/** What Telemetry is paid for, besides the firsts: each has its numbers in CONFIG.orbiter.award. */
export const PAID_FOR = ['gathered', 'time', 'cleared', 'restored'] as const;
export type PaidFor = (typeof PAID_FOR)[number];

/** What an expedition's Telemetry is made of. */
export interface Award {
  total: number;
  /** How much of it is for what (whole numbers; with the firsts they add up to the total). */
  parts: Record<PaidFor, number>;
  /** Things done for the first time ever in this expedition. */
  firsts: First[];
  /** What losing the Command Center added to Resonance. */
  taught: number;
}

/** Seconds since this expedition began (World.time counts from when the planet was made). */
export const expeditionSeconds = (w: World) => Math.max(0, w.time - w.stats.startedAt);

/** The Telemetry this expedition would pay if it ended now. */
export function awardFor(w: World): Award {
  const amounts: Record<PaidFor, number> = {
    gathered: w.stats.gathered,
    time: expeditionSeconds(w) / CONFIG.day.length,
    cleared: w.stats.cleared,
    restored: recoveryIndex(w) - w.stats.recoveredFrom,
  };
  // (Most grow more slowly the more there is: late expeditions pay far more, but not hundreds of times more.)
  const exact = PAID_FOR.map((part) => {
    const { per, power } = CONFIG.orbiter.award[part];
    return { part, pays: (Math.max(0, amounts[part]) / per) ** power };
  });
  const earned = Math.floor(exact.reduce((n, e) => n + e.pays, 0));
  // (Each rounded down; what that loses goes to those that lost most, so they add up.)
  const parts = Object.fromEntries(exact.map((e) => [e.part, Math.floor(e.pays)])) as Record<PaidFor, number>;
  const left = earned - PAID_FOR.reduce((n, p) => n + parts[p], 0);
  for (const { part } of exact.sort((a, b) => (b.pays % 1) - (a.pays % 1)).slice(0, left)) parts[part]++;
  const done: Record<First, boolean> = {
    chip: Object.values(w.researched).some((n) => n > 0),
    tech: w.techs.length > 0,
    tier5: w.stats.highestTier >= 5,
    tier10: w.stats.highestTier >= 10,
    hour: expeditionSeconds(w) >= 3600,
  };
  const firsts = FIRSTS.filter((f) => done[f] && !w.orbiter.firsts.includes(f));
  return { total: earned + firsts.reduce((n, f) => n + CONFIG.orbiter.firsts[f].pays, 0), parts, firsts, taught: w.stats.taught };
}

/** The expedition is over: pays its Telemetry. Call once per expedition. */
export function payAward(w: World): Award {
  const award = awardFor(w);
  w.orbiter.telemetry += award.total;
  w.orbiter.firsts.push(...award.firsts);
  if (expeditionSeconds(w) >= CONFIG.day.length) w.orbiter.expeditions++;
  return award;
}

/**
 * The orbiter from a save. Hull and printing upgrades used to be lab research (`techs`, by
 * their old names): anyone who has them keeps them, as upgrades. `past`: expeditions ended on this
 * planet (older saves didn't count finished ones, so these stand in for them).
 */
export function readOrbiter(saved: unknown, techs: unknown[], past: number): Orbiter {
  const o = newOrbiter();
  const s = (saved && typeof saved === 'object' ? saved : {}) as { telemetry?: unknown; standbySteps?: unknown; laserSteps?: unknown; levels?: Record<string, unknown>; paid?: Record<string, unknown>; firsts?: unknown; protocol?: unknown; goals?: unknown; resonance?: Record<string, unknown>; losses?: Record<string, unknown>; expeditions?: unknown; sawWither?: unknown };
  const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
  o.telemetry = count(s.telemetry);
  o.expeditions = count(s.expeditions ?? past);
  o.sawWither = s.sawWither === true;
  for (const l of LIFEFORMS) {
    o.resonance[l] = count(s.resonance?.[l]);
    o.losses[l] = count(s.losses?.[l]);
  }
  const old: Partial<Record<Spoke, string[]>> = { hull: ['hull1', 'hull2', 'hull3'], fabrication: ['offlinePrint', 'offlinePrint2', 'offlinePrint3'] };
  for (const spoke of SPOKES) {
    const had = (old[spoke] ?? []).filter((t) => techs.includes(t)).length;
    o.levels[spoke] = Math.min(levelsOf(spoke).length, Math.max(had, count(s.levels?.[spoke])));
    // (Always something left to pay, in case the price has come down since.)
    o.paid[spoke] = Math.max(0, Math.min((nextLevel(o, spoke)?.cost ?? 0) - 1, count(s.paid?.[spoke])));
  }
  // (Reserve power came in between Standby's two steps, on 2026-12-31: who had both gets it for free, and what was paid
  // toward the old second step beyond the new one's price comes back.)
  if (!s.standbySteps) {
    if (o.levels.standby === 2) o.levels.standby = 3;
    if (o.levels.standby === 1) o.telemetry += Math.max(0, count(s.paid?.standby) - o.paid.standby);
  }
  // (The laser's speed and its reach, Targeting, were two lines until 2027-01-01: all that was spent on both counts toward
  // the one there is now. Who could seal vents still can.)
  if (!s.laserSteps) {
    const spent = (costs: number[], spoke: string) => costs.slice(0, count(s.levels?.[spoke])).reduce((n, c) => n + c, count(s.paid?.[spoke]));
    let left = spent([5, 14, 32, 70], 'laser') + spent([6, 16, 36, 75, 120], 'targeting');
    const sealed = count(s.levels?.targeting) >= 5;
    o.levels.laser = 0;
    for (const l of levelsOf('laser')) {
      if (!sealed && (left < l.cost || (l.burned ?? 0) > o.resonance.slime)) break;
      left = Math.max(0, left - l.cost);
      o.levels.laser++;
    }
    o.paid.laser = Math.max(0, Math.min((nextLevel(o, 'laser')?.cost ?? 0) - 1, left));
    o.telemetry += left - o.paid.laser;
  }
  if (Array.isArray(s.firsts)) o.firsts = FIRSTS.filter((f) => (s.firsts as unknown[]).includes(f));
  if (Array.isArray(s.protocol)) o.protocol = PROTOCOL_STEPS.filter((p) => (s.protocol as unknown[]).includes(p));
  if (Array.isArray(s.goals)) o.goals = GOALS.filter((g) => (s.goals as unknown[]).includes(g));
  return o;
}
