// The run log: one record per finished run, kept in this browser's storage (separate from saves).

import { GAME_ID } from '../engine/settings';
import { CHIP_KINDS } from './config';
import { awardFor, runSeconds } from './orbiter';
import type { World } from './world';

export interface RunRecord {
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

/** At most this many runs are kept (the oldest are dropped). */
const MAX_RUNS = 500;
const KEY = `${GAME_ID}.runs`;

export const VERSION = `v${__BUILD__}`;

/** All recorded runs, newest first. */
export function loadRuns(): RunRecord[] {
  try {
    const runs = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(runs)) return [];
    return runs.map((r: RunRecord) => {
      const k = RESOURCE_UNITS / (r.units ?? 1);
      return k === 1 ? r : { ...r, peakRate: r.peakRate * k, gathered: r.gathered * k, units: RESOURCE_UNITS };
    });
  } catch {
    return [];
  }
}

/** Erases every recorded run. */
export function eraseRuns() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Storage blocked: there was nothing kept.
  }
}

/** A world's statistics so far, as a run's record keeps them. */
export function runStats(w: World) {
  const s = w.stats;
  return {
    time: runSeconds(w),
    built: s.built,
    lost: s.lost,
    highestTier: s.highestTier,
    peakRate: s.peakRate,
    gathered: s.gathered,
    chips: CHIP_KINDS.reduce((n, k) => n + w.researched[k], 0),
  };
}
export type RunStats = ReturnType<typeof runStats>;

/** Makes the record for a run that just ended, and stores it. Call before payAward (which marks its firsts as paid). */
export function recordRun(w: World, how: RunRecord['how']): RunRecord {
  const run: RunRecord = {
    version: VERSION,
    endedAt: Date.now(),
    units: RESOURCE_UNITS,
    how,
    ...runStats(w),
    // (Between runs, the last one has been paid already.)
    telemetry: w.landing ? 0 : awardFor(w).total,
  };
  const runs = [run, ...loadRuns()].slice(0, MAX_RUNS);
  try {
    localStorage.setItem(KEY, JSON.stringify(runs));
  } catch {
    // Storage full or blocked: the run just isn't kept.
  }
  return run;
}
