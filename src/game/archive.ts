// What the Archive shows (Archive.tsx, a room of the orbiter): the planet's history (history.ts) and the expedition log
// (expeditionLog.ts), read into rows. Only looks; changes nothing.

import { CONFIG, RESOURCES, RESTORING, type RecoveryPart } from './config';
import { expeditionStats, loadExpeditions, type ExpeditionRecord } from './expeditionLog';
import { COLUMNS, USES, countsForRecord, historyRow, spinsPlayed, type PerResource, type Use } from './history';
import { RECOVERY_PARTS, recoveryIndex } from './recovery';
import type { World } from './world';

/** How things stood at a spin. */
export interface ArchiveRow {
  spin: number;
  expedition: number;
  /** Recovered, 0 to 1: the Recovery Index, and each part. */
  index: number;
  parts: Record<RecoveryPart, number>;
  /** Made and used for each spin since the row before. */
  made: PerResource;
  used: PerResource;
  buildings: number;
}

export interface ArchiveExpedition {
  /** Its number on this planet (null: it was on an earlier one, or from before they were counted). */
  number: number | null;
  /** 'now': the one under way. */
  how: ExpeditionRecord['how'] | 'now';
  spins: number;
  built: number;
  lost: number;
  /** Slime sectors burned (null: it ended before that was kept). */
  burned: number | null;
}

export interface ArchiveData {
  /** Changes when there's something new to show. */
  stamp: string;
  /** Oldest first, a row a spin (or fewer, on an old planet). */
  rows: ArchiveRow[];
  /** How things stand now, partway through a spin (null: between expeditions). */
  now: ArchiveRow | null;
  /** Newest first. */
  expeditions: ArchiveExpedition[];
  /** What each resource was used for in all recorded expeditions. */
  uses: Record<Use, PerResource>;
}

/** Whether there's anything to show: from the first finished building that restores the planet on. (What it recovers is never lost, so the room stays.) */
export const archiveOpen = (w: World) => recoveryIndex(w) > 0 || w.buildings.some((b) => RESTORING.includes(b.type) && b.buildLeft <= 0);

/** Changes once a spin, and when an expedition begins or ends. */
export const archiveStamp = (w: World) => [w.coldSeed, w.history.expedition, !!w.landing, Math.floor(spinsPlayed(w))].join(' ');

const at = Object.fromEntries(COLUMNS.map((name, i) => [name, i]));

function readRow(row: number[], before: number[] | undefined): ArchiveRow {
  const spins = before ? Math.max(1, row[at.spin] - before[at.spin]) : 1;
  const since = (what: 'made' | 'used') =>
    Object.fromEntries(RESOURCES.map((r) => [r, before ? Math.max(0, row[at[`${what}.${r}`]] - before[at[`${what}.${r}`]]) / spins : 0])) as PerResource;
  const parts = Object.fromEntries(RECOVERY_PARTS.map((p) => [p, row[at[p]]])) as Record<RecoveryPart, number>;
  return {
    spin: row[at.spin],
    expedition: row[at.expedition],
    index: RECOVERY_PARTS.reduce((sum, p) => sum + parts[p], 0) / RECOVERY_PARTS.length,
    parts,
    made: since('made'),
    used: since('used'),
    buildings: row[at.buildings],
  };
}

export function archiveOf(w: World): ArchiveData {
  const kept = w.history.rows;
  const log = loadExpeditions();
  const under = !w.landing;
  // (The log's newest is the one before the one under way or about to land.)
  const newest = w.history.expedition - 1;
  const expeditions: ArchiveExpedition[] = log.map((r, i) => ({
    number: newest - i > 0 ? newest - i : null, how: r.how, spins: r.time / CONFIG.day.length, built: r.built, lost: r.lost, burned: r.burned ?? null,
  }));
  const stats = expeditionStats(w);
  if (under) expeditions.unshift({ number: w.history.expedition, how: 'now', spins: stats.time / CONFIG.day.length, built: stats.built, lost: stats.lost, burned: w.stats.cleared });
  const counted = [...log.map((r) => r.counts), under ? countsForRecord(w).counts : undefined];
  const uses = Object.fromEntries(USES.map((u) => [u, Object.fromEntries(RESOURCES.map((r) => [r, counted.reduce((sum, c) => sum + (c?.used[u][r] ?? 0), 0)]))])) as Record<Use, PerResource>;
  return { stamp: archiveStamp(w), rows: kept.map((row, i) => readRow(row, kept[i - 1])), now: under ? readRow(historyRow(w), kept[kept.length - 1]) : null, expeditions, uses };
}
