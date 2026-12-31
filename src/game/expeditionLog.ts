// The expedition log: one record per finished expedition, kept in this browser's storage (separate from saves).

import { GAME_ID } from '../engine/settings';
import { storage } from '../engine/storage';
import { countsForRecord, readCounts, type Counts } from './history';
import { awardFor, expeditionSeconds } from './orbiter';
import type { World } from './world';

export interface ExpeditionRecord {
  /** Game build it was played on, e.g. "v12". */
  version: string;
  /** When it ended (Date.now() style). */
  endedAt: number;
  /**
   * 'overrun': slime destroyed every building (older versions). 'ended': the player ended it.
   * 'update': a new version of the game needed a new planet. 'lost': the Command Center was
   * lost (a new one carried on on the same planet).
   */
  how: 'overrun' | 'ended' | 'update' | 'lost';
  /** Seconds of play. */
  time: number;
  built: number;
  lost: number;
  highestTier: number;
  peakRate: number;
  gathered: number;
  chips: number;
  /** Slime sectors burned by lasers and drones (missing in older records). */
  burned?: number;
  /** Telemetry it paid (missing in older records). */
  telemetry?: number;
  /** How big a unit of resource was (older records: 1; see RESOURCE_UNITS). */
  units?: number;
  /** What it made, and what it used that for (history.ts; missing in older records). partial: only counted from partway on. */
  counts?: Counts;
  partial?: boolean;
  /** The Recovery Index when it began and when it ended, 0 to 1 (missing in older records). */
  recovered?: [number, number];
}

/** Resource amounts were scaled up this many times (to whole numbers): older records are scaled to match. */
const RESOURCE_UNITS = 20;

/** At most this many expeditions are kept (the oldest are dropped). */
const MAX_EXPEDITIONS = 500;
const KEY = `${GAME_ID}.expeditions`;
/** What it was stored as before expeditions had their name (read when there's no log under the new one yet). */
const OLD_KEY = `${GAME_ID}.runs`;

export const VERSION = `v${__BUILD__}`;

/** All recorded expeditions, newest first. */
export function loadExpeditions(): ExpeditionRecord[] {
  try {
    return parse(storage().getItem(KEY) ?? storage().getItem(OLD_KEY) ?? '[]');
  } catch {
    return [];
  }
}

/** The records in a log's text (none if it can't be read). */
function parse(text: string): ExpeditionRecord[] {
  try {
    const expeditions = JSON.parse(text);
    if (!Array.isArray(expeditions)) return [];
    return expeditions.map((old: ExpeditionRecord) => {
      const { counts, recovered, ...rest } = old;
      const r: ExpeditionRecord = { ...rest, ...(counts && { counts: readCounts(counts) }), ...(Array.isArray(recovered) && recovered.length === 2 && recovered.every(Number.isFinite) && { recovered }) };
      const k = RESOURCE_UNITS / (r.units ?? 1);
      return k === 1 ? r : { ...r, peakRate: r.peakRate * k, gathered: r.gathered * k, units: RESOURCE_UNITS };
    });
  } catch {
    return [];
  }
}

/** The records in another log's text (an imported file's), leaving out any that aren't whole. */
export function readExpeditions(text: string): ExpeditionRecord[] {
  const numbers = ['endedAt', 'time', 'built', 'lost', 'highestTier', 'peakRate', 'gathered', 'chips'] as const;
  return parse(text).filter(
    (r) => typeof r.version === 'string' && ['overrun', 'ended', 'update', 'lost'].includes(r.how) && numbers.every((k) => Number.isFinite(r[k])) && [r.telemetry, r.burned].every((v) => v === undefined || Number.isFinite(v)),
  );
}

/** Adds another log's records to this one, each expedition once (they're told apart by when they ended). */
export function mergeExpeditions(others: ExpeditionRecord[]) {
  const all = new Map([...others, ...loadExpeditions()].map((r) => [r.endedAt, r]));
  store([...all.values()].sort((a, b) => b.endedAt - a.endedAt));
}

function store(expeditions: ExpeditionRecord[]) {
  try {
    storage().setItem(KEY, JSON.stringify(expeditions.slice(0, MAX_EXPEDITIONS)));
    storage().removeItem(OLD_KEY);
  } catch {
    // Storage full or blocked: they just aren't kept.
  }
}

/** Erases every recorded expedition. */
export function eraseExpeditions() {
  try {
    storage().removeItem(KEY);
    storage().removeItem(OLD_KEY);
  } catch {
    // Storage blocked: there was nothing kept.
  }
}

/** A world's statistics so far, as an expedition's record keeps them. */
export function expeditionStats(w: World) {
  const s = w.stats;
  return {
    time: expeditionSeconds(w),
    built: s.built,
    lost: s.lost,
    highestTier: s.highestTier,
    peakRate: s.peakRate,
    gathered: s.gathered,
    chips: s.chips,
  };
}
export type ExpeditionStats = ReturnType<typeof expeditionStats>;

/** Makes the record for an expedition that just ended, and stores it. Call before payAward (which marks its firsts as paid). */
export function recordExpedition(w: World, how: ExpeditionRecord['how']): ExpeditionRecord {
  const expedition: ExpeditionRecord = {
    version: VERSION,
    endedAt: Date.now(),
    units: RESOURCE_UNITS,
    how,
    ...expeditionStats(w),
    burned: w.stats.cleared,
    // (Between expeditions, the last one has been paid already.)
    telemetry: w.landing ? 0 : awardFor(w).total,
    ...countsForRecord(w),
  };
  store([expedition, ...loadExpeditions()]);
  return expedition;
}
