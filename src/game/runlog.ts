// The run log: one record per finished run, kept in this browser's storage (separate from saves).

import { GAME_ID } from '../engine/settings';
import { CHIP_KINDS } from './config';
import type { World } from './world';

export interface RunRecord {
  /** Game build it was played on, e.g. "v12". */
  version: string;
  /** When it ended (Date.now() style). */
  endedAt: number;
  /** 'overrun': slime destroyed every building. 'ended': the player ended it. 'update': a new version of the game needed a new planet. */
  /** lost: the Command Center was lost (a new one carried on on the same planet). */
  how: 'overrun' | 'ended' | 'update' | 'lost';
  /** Seconds of play. */
  time: number;
  built: number;
  lost: number;
  highestTier: number;
  peakRate: number;
  gathered: number;
  chips: number;
}

/** At most this many runs are kept (the oldest are dropped). */
const MAX_RUNS = 500;
const KEY = `${GAME_ID}.runs`;

export const VERSION = `v${__BUILD__}`;

/** All recorded runs, newest first. */
export function loadRuns(): RunRecord[] {
  try {
    const runs = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(runs) ? runs : [];
  } catch {
    return [];
  }
}

/** Makes the record for a run that just ended, and stores it. */
export function recordRun(w: World, how: RunRecord['how']): RunRecord {
  const s = w.stats;
  const run: RunRecord = {
    version: VERSION,
    endedAt: Date.now(),
    how,
    time: w.time,
    built: s.built,
    lost: s.lost,
    highestTier: s.highestTier,
    peakRate: s.peakRate,
    gathered: s.gathered,
    chips: CHIP_KINDS.reduce((n, k) => n + w.researched[k], 0),
  };
  const runs = [run, ...loadRuns()].slice(0, MAX_RUNS);
  try {
    localStorage.setItem(KEY, JSON.stringify(runs));
  } catch {
    // Storage full or blocked: the run just isn't kept.
  }
  return run;
}
