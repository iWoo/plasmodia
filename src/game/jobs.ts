// Slow jobs done in the background (by jobs.worker.ts), so the game doesn't freeze while
// they run: making a new planet's terrain, the globe's picture of the planet, the
// nebula in the sky, and enemy routes (flow fields). Each returns a promise: the answer arrives a little later.
// The sky's view of the nebula is painted by a second worker of its own ('sky' lane), so it
// never waits behind a slow map job (and runs on yet another processor core).
// How workers are run (or done without, if the browser can't start one): engine/jobs.ts.

import { JobLane } from '../engine/jobs';
import { coldLayer } from './cold';
import { CONFIG } from './config';
import { computeFlowField } from './flowfield';
import { makeNebula, paintNebulaView, type NebulaLookCache, type NebulaShape, type NebulaView } from './nebula';
import { makeTerrain, type PlanetTerrain } from './terrain';
import { artSizes, planetPicture, type Pixels, type TerrainArt } from './terrainPixels';

export type Job =
  | { kind: 'terrain' }
  | { kind: 'cold'; seed: number }
  | { kind: 'planet'; art: TerrainArt; terrain: Uint8Array; poles: Uint8Array; height: Uint8Array; coldSeed: number }
  | { kind: 'flowField'; cost: Uint8Array; targets: number[] }
  | { kind: 'nebula'; shape: NebulaShape }
  /** `fields` (the nebula's shapes) only when the worker doesn't have this `version` yet: it keeps them. */
  | { kind: 'nebulaPaint'; view: NebulaView; version: number; fields?: Uint8Array };

export type JobResult =
  | { kind: 'terrain'; terrain: PlanetTerrain }
  | { kind: 'cold'; cold: Float32Array }
  | { kind: 'planet'; px: Pixels }
  | { kind: 'flowField'; dist: Float32Array }
  | { kind: 'nebula'; fields: Uint8Array }
  | { kind: 'nebulaPaint'; px: Uint32Array };

/** For painting the nebula here, when there's no worker. */
const lookHere: NebulaLookCache = { key: '', us: new Float32Array(0), vs: new Float32Array(0) };
/** The nebula's shapes, for painting here when there's no worker (nebulaPaint jobs only send them once). */
let nebulaFieldsHere: Uint8Array | null = null;

function runHere(job: Job): JobResult {
  if (job.kind === 'terrain') return { kind: 'terrain', terrain: makeTerrain() };
  if (job.kind === 'cold') return { kind: 'cold', cold: coldLayer(job.seed) };
  if (job.kind === 'planet') return { kind: 'planet', px: planetPicture(artSizes(job.art, CONFIG.map.tileSize), job.terrain, job.poles, job.height, job.coldSeed) };
  if (job.kind === 'nebula') return { kind: 'nebula', fields: makeNebula(job.shape) };
  if (job.kind === 'nebulaPaint') return { kind: 'nebulaPaint', px: paintNebulaView(job.view, job.fields ?? nebulaFieldsHere!, lookHere) };
  return { kind: 'flowField', dist: computeFlowField(job.cost, job.targets) };
}

// (Written out here, not in engine/jobs.ts, for Vite to find the worker's file.)
const startWorker = () => new Worker(new URL('./jobs.worker.ts', import.meta.url), { type: 'module' });
const main = new JobLane<Job, JobResult>(startWorker, runHere);
const skyLane = new JobLane<Job, JobResult>(startWorker, runHere);
/** The nebula shapes' version the sky's worker has. */
let nebulaVersionSent = -1;

/** A new planet's terrain. */
export async function newTerrain(): Promise<PlanetTerrain> {
  const r = await main.run({ kind: 'terrain' });
  return (r as Extract<JobResult, { kind: 'terrain' }>).terrain;
}

/** How cold each spot of the globe looks (see coldLayer). */
export async function coldJob(seed: number): Promise<Float32Array> {
  const r = await main.run({ kind: 'cold', seed });
  return (r as Extract<JobResult, { kind: 'cold' }>).cold;
}

/**
 * The whole planet's surface for the globe (1 pixel per tile, poles included: see planetPicture).
 * The terrain is copied. `planetHeight`: every tile's height level, whole planet.
 */
export async function planetJob(art: TerrainArt, terrain: Uint8Array, poles: Uint8Array, planetHeight: Uint8Array, coldSeed: number): Promise<Pixels> {
  const r = await main.run({ kind: 'planet', art, terrain, poles, height: planetHeight, coldSeed });
  return (r as Extract<JobResult, { kind: 'planet' }>).px;
}

/** Enemy routes: distance from every tile to the nearest target (see flowfield.ts). `cost` is copied. */
export async function flowField(cost: Uint8Array, targets: number[]): Promise<Float32Array> {
  const r = await main.run({ kind: 'flowField', cost, targets });
  return (r as Extract<JobResult, { kind: 'flowField' }>).dist;
}

/** The nebula's shapes (see nebula.ts), from its shape settings. */
export async function nebulaJob(shape: NebulaShape): Promise<Uint8Array> {
  const r = await main.run({ kind: 'nebula', shape: { ...shape } });
  return (r as Extract<JobResult, { kind: 'nebula' }>).fields;
}

/**
 * Paints the sky's view of the nebula (see paintNebulaView) on the sky's own worker. `fields`:
 * the nebula's shapes, sent only the first time for each `version` (the worker keeps them).
 */
export async function nebulaPaintJob(view: NebulaView, fields: Uint8Array, version: number): Promise<Uint32Array> {
  nebulaFieldsHere = fields;
  const send = nebulaVersionSent !== version;
  nebulaVersionSent = version;
  let r = (await skyLane.run({ kind: 'nebulaPaint', view, version, fields: send ? fields : undefined })) as Extract<JobResult, { kind: 'nebulaPaint' }>;
  // (The worker didn't have the shapes after all: send them this time.)
  if (!r.px.length) r = (await skyLane.run({ kind: 'nebulaPaint', view, version, fields })) as Extract<JobResult, { kind: 'nebulaPaint' }>;
  return r.px;
}
