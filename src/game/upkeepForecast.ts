// Looks a day ahead: will what's made cover the upkeep, night included? For the warnings before
// building or upgrading, and shortly before a resource runs out. Only looks; changes nothing.

import { CONFIG, RESOURCES, type Amounts, type BuildingType, type Resource } from './config';
import { daylight } from './sun';
import { capsOf, commandOf, defOf, outputOf, upkeepOf, type Building, type World } from './world';

/** A resource that will run out. */
export interface Shortage {
  resource: Resource;
  /** Seconds until then. */
  seconds: number;
  /** How it changes per second at the start of that time: above 0, it's the night that uses it up. */
  rate: number;
}

/** What something adds (or, below 0, uses up) per second at each step of the coming day. */
type Day = Record<Resource, Float64Array>;

/** The day is looked at in this many steps. */
const STEPS = 60;
/** Running out later than this (seconds) isn't worth a warning. */
const TOO_LATE = 3600;

const newDay = (): Day => ({ energy: new Float64Array(STEPS), metal: new Float64Array(STEPS), water: new Float64Array(STEPS), food: new Float64Array(STEPS) });

/** Adds to a day `k` times what's made (only in daylight at column `x`, if `sun`) less what's used up. */
function addTo(day: Day, w: World, out: Amounts, up: Amounts, sun: boolean, x: number, k = 1) {
  for (let i = 0; i < STEPS; i++) {
    const light = sun ? daylight((w.dayPhase + i / STEPS) % 1, x) : 1;
    for (const r of RESOURCES) day[r][i] += k * ((out[r] ?? 0) * light - (up[r] ?? 0));
  }
}

function addBuilding(day: Day, w: World, b: Building, k = 1) {
  const def = defOf(b.type);
  addTo(day, w, outputOf(w, b, true), upkeepOf(w, b), !!def.needsSun, b.tx + def.tilesWide / 2, k);
}

/** The field station's coming day. `finished`: as if what's being built were done. */
export function dayAhead(w: World, finished: boolean): Day {
  const day = newDay();
  for (const b of w.buildings) {
    if (b.status !== 'ok' || b.unpaid || b.cutOff === 0 || (b.buildLeft > 0 && !finished)) continue;
    addBuilding(day, w, b.buildLeft > 0 ? { ...b, buildLeft: 0 } : b);
  }
  return day;
}

/** When a resource runs out, starting with `have` (null: not within the next hour). */
function runsOut(flow: Float64Array, have: number, cap: number): number | null {
  const step = CONFIG.day.length / STEPS;
  let left = have;
  let sum = 0;
  for (let i = 0; i < STEPS; i++) {
    const change = flow[i] * step;
    if (left + change < 0) return (i + left / -change) * step;
    // (More than fits is lost, but what's stored past the limit already stays.)
    left = change > 0 ? Math.max(left, Math.min(cap, left + change)) : left + change;
    sum += change;
  }
  // It lasts the day, but shrinks from day to day.
  if (sum >= 0) return null;
  const seconds = CONFIG.day.length * (1 + left / -sum);
  return seconds <= TOO_LATE ? seconds : null;
}

/** What's stored, with this cycle's income so far. */
const held = (w: World, r: Resource) => Math.max(0, w.resources[r] + w.income[r].pending);

/** The first resource to run out as things are now. */
export function nextShortage(w: World): Shortage | null {
  const day = dayAhead(w, false);
  const caps = capsOf(w);
  let first: Shortage | null = null;
  for (const r of RESOURCES) {
    const seconds = runsOut(day[r], held(w, r), caps[r]);
    if (seconds !== null && (!first || seconds < first.seconds)) first = { resource: r, seconds, rate: day[r][0] };
  }
  return first;
}

/** The first resource to run out if `change` came on top of `day`, after paying `cost`. Only those it uses more of than it makes. */
function shortageWith(w: World, day: Day, change: Day, cost: Amounts): Shortage | null {
  const caps = capsOf(w);
  let first: Shortage | null = null;
  for (const r of RESOURCES) {
    if (change[r].reduce((a, b) => a + b, 0) >= -1e-9) continue;
    const flow = day[r].map((v, i) => v + change[r][i]);
    const seconds = runsOut(flow, Math.max(0, held(w, r) - (cost[r] ?? 0)), caps[r]);
    if (seconds !== null && (!first || seconds < first.seconds)) first = { resource: r, seconds, rate: flow[0] };
  }
  return first;
}

/** What would run out after building one of these (on plain ground: where it goes isn't known yet). `day`: dayAhead(w, true). */
export function shortageIfBuilt(w: World, day: Day, type: BuildingType, cost: Amounts): Shortage | null {
  const def = defOf(type);
  const at = commandOf(w) ?? w.home;
  const b: Building = { type, tx: at.tx, ty: at.ty, tier: 1, hp: def.hitPoints, status: 'ok', statusLeft: 0, buildLeft: 0, unpaid: false, spent: 0 };
  const change = newDay();
  const c = CONFIG.income.cycleSeconds;
  const made: Amounts = {};
  for (const r of RESOURCES) if (def.produces?.[r]) made[r] = def.produces[r]! / c;
  addTo(change, w, made, upkeepOf(w, b), !!def.needsSun, at.tx);
  return shortageWith(w, day, change, cost);
}

/** What would run out after a building's next upgrade. `day`: dayAhead(w, true). */
export function shortageIfUpgraded(w: World, day: Day, b: Building, cost: Amounts): Shortage | null {
  if (b.status !== 'ok' || b.buildLeft > 0 || b.unpaid || b.cutOff === 0) return null;
  const change = newDay();
  addBuilding(change, w, { ...b, tier: b.tier + 1 });
  addBuilding(change, w, b, -1);
  return shortageWith(w, day, change, cost);
}
