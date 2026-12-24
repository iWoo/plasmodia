// The expedition log: one record per finished expedition, kept in this browser's storage (separate from saves).

import { GAME_ID } from '../engine/settings';
import { CHIP_KINDS } from './config';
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
  /** Telemetry it paid (missing in older records). */
  telemetry?: number;
  /** How big a unit of resource was (older records: 1; see RESOURCE_UNITS). */
  units?: number;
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
    const expeditions = JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY) ?? '[]');
    if (!Array.isArray(expeditions)) return [];
    return expeditions.map((r: ExpeditionRecord) => {
      const k = RESOURCE_UNITS / (r.units ?? 1);
      return k === 1 ? r : { ...r, peakRate: r.peakRate * k, gathered: r.gathered * k, units: RESOURCE_UNITS };
    });
  } catch {
    return [];
  }
}

/** Erases every recorded expedition. */
export function eraseExpeditions() {
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(OLD_KEY);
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
    chips: CHIP_KINDS.reduce((n, k) => n + w.researched[k], 0),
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
    // (Between expeditions, the last one has been paid already.)
    telemetry: w.landing ? 0 : awardFor(w).total,
  };
  const expeditions = [expedition, ...loadExpeditions()].slice(0, MAX_EXPEDITIONS);
  try {
    localStorage.setItem(KEY, JSON.stringify(expeditions));
    localStorage.removeItem(OLD_KEY);
  } catch {
    // Storage full or blocked: the expedition just isn't kept.
  }
  return expedition;
}
