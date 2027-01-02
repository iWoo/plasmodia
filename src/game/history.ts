// What the game remembers for the Archive's graphs: once a spin, how far each part of the planet has recovered, and all that has been
// made and used so far. And for each expedition, what it made and what it used that for. Rules only, no drawing.

import { CONFIG, RESOURCES, type Amounts, type Resource } from './config';
import { recoveryIndex, recoveryOf } from './recovery';
import type { ExpeditionRecord } from './expeditionLog';
import type { World } from './world';

/** What resources are used for. laser: the Command Center's and the drones' shots; siphon: Thermal Siphons' shots. */
export const USES = ['build', 'upgrade', 'research', 'upkeep', 'laser', 'siphon'] as const;
export type Use = (typeof USES)[number];
export type PerResource = Record<Resource, number>;

/**
 * What a row holds, in this order (add new ones at the end: rows from older saves get 0 there).
 * spin: spins played in all of this planet's expeditions; expedition: which one it was; air to life: recovered, 0 to 1;
 * made and used: all so far, not only in this spin (so rows can be left out without losing any).
 */
export const COLUMNS = ['spin', 'expedition', 'air', 'soil', 'water', 'heat', 'life', ...RESOURCES.map((r) => `made.${r}`), ...RESOURCES.map((r) => `used.${r}`), 'buildings', 'slime'] as const;

export interface History {
  /** Oldest first: see COLUMNS. */
  rows: number[][];
  /** All that has been made and used on this planet since the game began to count. */
  made: PerResource;
  used: PerResource;
  /** Seconds played before World.time began again (a new version of the game can need a new planet), and this expedition's number. */
  before: number;
  expedition: number;
  /** Wrecks the drones have stripped bare, in all expeditions. Ruins of the station's own buildings don't count. */
  wrecks: number;
}

/** What an expedition made (as much as could be stored) and what it used that for. */
export interface Counts {
  made: PerResource;
  used: Record<Use, PerResource>;
}

export const none = (): PerResource => ({ energy: 0, metal: 0, water: 0, food: 0 });
export const newCounts = (): Counts => ({ made: none(), used: Object.fromEntries(USES.map((u) => [u, none()])) as Counts['used'] });
export const newHistory = (): History => ({ rows: [], made: none(), used: none(), before: 0, expedition: 1, wrecks: 0 });

export function countMadeOf(w: World, r: Resource, amount: number) {
  w.history.made[r] += amount;
  w.stats.counts.made[r] += amount;
}

export function countUsed(w: World, use: Use, cost: Amounts) {
  for (const r of RESOURCES) {
    const amount = cost[r] ?? 0;
    w.history.used[r] += amount;
    w.stats.counts.used[use][r] += amount;
  }
}

/**
 * What was made and what was used up in an income cycle that has just been paid out. change: what that did to the amount stored;
 * before: what was stored; pending: what was made less the upkeep; upkeep: the upkeep alone.
 * (With too little for the upkeep, all there was got used. What there was no room for doesn't count as made.)
 */
export function settle(before: number, change: number, pending: number, upkeep: number): { made: number; used: number } {
  if (before + pending < 0) {
    const made = Math.max(0, pending + upkeep);
    return { made, used: made - change };
  }
  return { made: Math.max(0, change + upkeep), used: Math.max(upkeep, -change) };
}

/** Spins played on this planet, all expeditions together. */
export const spinsPlayed = (w: World) => (w.history.before + w.time) / CONFIG.day.length;

/** How things stand now, as a row. */
export function historyRow(w: World): number[] {
  const h = w.history;
  let slime = 0;
  for (const s of w.slime) slime += s;
  const part = (p: Parameters<typeof recoveryOf>[1]) => Math.round(recoveryOf(w, p) * 1e5) / 1e5;
  return [
    Math.round(spinsPlayed(w) * 100) / 100, h.expedition, part('air'), part('soil'), part('water'), part('heat'), part('life'),
    ...RESOURCES.map((r) => Math.round(h.made[r])), ...RESOURCES.map((r) => Math.round(h.used[r])), w.buildings.length, slime,
  ];
}

/** Notes how things stand, once a spin (`now`: whatever the time, as when an expedition ends). */
export function keepHistory(w: World, now = false) {
  const { rows } = w.history;
  const last = rows[rows.length - 1];
  if (last && !now && Math.floor(spinsPlayed(w)) <= Math.floor(last[0])) return;
  rows.push(historyRow(w));
  thin(rows);
}

/** Too many rows: leaves out every other one of the older half, but never the first or last of an expedition. */
function thin(rows: number[][]) {
  if (rows.length <= CONFIG.history.most) return;
  const half = rows.length / 2;
  const kept = rows.filter((row, i) => i >= half || i % 2 === 0 || rows[i - 1][1] !== row[1] || rows[i + 1][1] !== row[1]);
  rows.splice(0, rows.length, ...kept);
}

/** The next expedition begins on this planet. Call while the last one still stands. */
export function nextInHistory(w: World) {
  keepHistory(w, true);
  w.history.expedition++;
}

/** A new planet that goes on from another one's recovery: its history goes on too. */
export function carryHistory(w: World, from: World) {
  keepHistory(from, true);
  w.history = { ...from.history, before: from.history.before + from.time, expedition: from.history.expedition + 1 };
}

/** What an expedition's record keeps of all this. partial: the game only began to count when it was already under way. */
export function countsForRecord(w: World) {
  const { counts, countedFrom, startedAt, recoveredFrom } = w.stats;
  return { counts: rounded(counts), recovered: [Math.round(recoveredFrom * 1e5) / 1e5, Math.round(recoveryIndex(w) * 1e5) / 1e5] as [number, number], ...(countedFrom > startedAt && { partial: true }) };
}

const rounded = (c: Counts): Counts => ({ made: each(c.made), used: Object.fromEntries(USES.map((u) => [u, each(c.used[u])])) as Counts['used'] });
const each = (p: PerResource) => Object.fromEntries(RESOURCES.map((r) => [r, Math.round(p[r])])) as PerResource;

// ---------- Reading it back ----------

const number = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : 0);
const readEach = (v: unknown) => Object.fromEntries(RESOURCES.map((r) => [r, number((v as PerResource | undefined)?.[r])])) as PerResource;

export function readCounts(v: unknown): Counts {
  const c = v as Partial<Counts> | undefined;
  return { made: readEach(c?.made), used: Object.fromEntries(USES.map((u) => [u, readEach(c?.used?.[u])])) as Counts['used'] };
}

/** From a save (older ones have none: it begins now). */
export function readHistory(v: unknown, expedition: number): History {
  const h = v as Partial<History> | undefined;
  if (!h || !Array.isArray(h.rows)) return { ...newHistory(), expedition };
  const rows = h.rows.filter((r) => Array.isArray(r) && r.length >= 7).map((r) => COLUMNS.map((_, i) => number(r[i])));
  return { rows, made: readEach(h.made), used: readEach(h.used), before: number(h.before), expedition: Math.max(1, number(h.expedition)), wrecks: number(h.wrecks) };
}

// ---------- To copy ----------

/** All of it as text, to paste somewhere else (a table with commas between the columns, so a spreadsheet can read it too). In no language: ids and numbers. */
export function historyText(w: World, version: string, expeditions: ExpeditionRecord[]): string {
  const uses = USES.flatMap((u) => RESOURCES.map((r) => `${u}.${r}`));
  const line = (r: Omit<ExpeditionRecord, 'version' | 'endedAt' | 'how'>, how: string, build: string) =>
    [build, how, Math.round((r.time / CONFIG.day.length) * 100) / 100, r.built, r.lost, r.highestTier, Math.round(r.gathered), ...(r.recovered ?? ['', '']),
      ...RESOURCES.map((x) => r.counts?.made[x] ?? ''), ...USES.flatMap((u) => RESOURCES.map((x) => r.counts?.used[u][x] ?? '')), r.partial ? 'partial' : '', r.burned ?? ''].join();
  const s = w.stats;
  const now = { time: Math.max(0, w.time - s.startedAt), built: s.built, lost: s.lost, highestTier: s.highestTier, peakRate: s.peakRate, gathered: s.gathered, chips: s.chips, burned: s.cleared, ...countsForRecord(w) };
  return [
    `Plasmodia history, ${version}`,
    `Spins played: ${Math.round(spinsPlayed(w) * 100) / 100}. Recovery Index: ${Math.round(recoveryIndex(w) * 1000) / 10}%`,
    '',
    COLUMNS.join(),
    ...w.history.rows.map((r) => r.join()),
    '',
    ['build', 'ended', 'spins', 'built', 'lost', 'tier', 'gathered', 'recovered.from', 'recovered.to', ...RESOURCES.map((r) => `made.${r}`), ...uses, 'counted', 'burned'].join(),
    ...(w.landing ? [] : [line(now, 'now', version)]),
    ...expeditions.slice(0, 50).map((r) => line(r, r.how, r.version)),
  ].join('\n');
}
