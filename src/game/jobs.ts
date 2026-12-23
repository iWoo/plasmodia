// Slow jobs done in the background (by jobs.worker.ts), so the game doesn't freeze while
// they run: making a new planet's terrain, the zoomed-out pictures of the whole map, the
// nebula in the sky, and enemy routes (flow fields). Each returns a promise: the answer arrives a little later.
// If the browser can't start a worker, the job just runs here instead (slower, same result).

import { CONFIG } from './config';
import { computeFlowField } from './flowfield';
import { makeNebula, type NebulaShape } from './nebula';
import { makeTerrain, type PlanetTerrain } from './terrain';
import { artSizes, cachedArtSizes, mapStrip, wholeMapPictures, type Pixels, type TerrainArt } from './terrainPixels';

export type Job =
  | { kind: 'terrain' }
  | { kind: 'wholeMap'; art: TerrainArt; terrain: Uint8Array; poles: Uint8Array; height: Uint8Array; coldSeed: number }
  | { kind: 'mapStrip'; artId: number; art: TerrainArt; terrain: Uint8Array; height: Uint8Array; coldSeed: number; row0: number; rows: number }
  | { kind: 'flowField'; cost: Uint8Array; targets: number[] }
  | { kind: 'nebula'; shape: NebulaShape };

export type JobResult =
  | { kind: 'terrain'; terrain: PlanetTerrain }
  | { kind: 'wholeMap'; two: Pixels; one: Pixels; globe: Pixels }
  | { kind: 'mapStrip'; px: Pixels }
  | { kind: 'flowField'; dist: Float32Array }
  | { kind: 'nebula'; fields: Uint8Array };

let worker: Worker | null | undefined;
let nextId = 1;
const waiting = new Map<number, { resolve: (r: JobResult) => void; reject: (e: Error) => void }>();

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('./jobs.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; result?: JobResult; error?: string }>) => {
      const w = waiting.get(e.data.id);
      waiting.delete(e.data.id);
      if (!w) return;
      if (e.data.result) w.resolve(e.data.result);
      else w.reject(new Error(e.data.error ?? 'job failed'));
    };
    // The worker broke: finish what was waiting here instead, and stop using it.
    worker.onerror = () => {
      worker?.terminate();
      worker = null;
      for (const w of waiting.values()) w.reject(new Error('worker failed'));
      waiting.clear();
    };
  } catch {
    worker = null;
  }
  return worker;
}

function runHere(job: Job): JobResult {
  if (job.kind === 'terrain') return { kind: 'terrain', terrain: makeTerrain() };
  if (job.kind === 'wholeMap') return { kind: 'wholeMap', ...wholeMapPictures(artSizes(job.art, CONFIG.map.tileSize), job.terrain, job.poles, job.height, job.coldSeed) };
  if (job.kind === 'nebula') return { kind: 'nebula', fields: makeNebula(job.shape) };
  if (job.kind === 'mapStrip') return { kind: 'mapStrip', px: mapStrip(cachedArtSizes(job.artId, job.art), job.terrain, job.height, job.coldSeed, job.row0, job.rows) };
  return { kind: 'flowField', dist: computeFlowField(job.cost, job.targets) };
}

/** Runs a job in the background (or here, if there's no worker). What it's sent is copied. */
function run(job: Job): Promise<JobResult> {
  const w = getWorker();
  if (!w) return Promise.resolve().then(() => runHere(job));
  const id = nextId++;
  return new Promise<JobResult>((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    w.postMessage({ id, job });
  }).catch(() => runHere(job));
}

/** A new planet's terrain. */
export async function newTerrain(): Promise<PlanetTerrain> {
  const r = await run({ kind: 'terrain' });
  return (r as Extract<JobResult, { kind: 'terrain' }>).terrain;
}

/**
 * The zoomed-out pictures of the whole map (2 and 1 pixels per tile; 4 is made in bands: mapStripJob), and the whole
 * planet's surface for the globe (1 pixel per tile, poles included), and the polar regions
 * beyond the map's edges (see wholeMapPictures). The terrain is copied.
 * `planetHeight`: every tile's height level, whole planet.
 */
export async function wholeMapJob(art: TerrainArt, terrain: Uint8Array, poles: Uint8Array, planetHeight: Uint8Array, coldSeed: number) {
  const r = await run({ kind: 'wholeMap', art, terrain, poles, height: planetHeight, coldSeed });
  return r as Extract<JobResult, { kind: 'wholeMap' }>;
}

/**
 * One band of the zoomed-out map picture at 4 pixels per tile (see mapStrip). `artId` changes
 * when the art does. What it's sent is copied.
 */
export async function mapStripJob(artId: number, art: TerrainArt, terrain: Uint8Array, height: Uint8Array, coldSeed: number, row0: number, rows: number): Promise<Pixels> {
  const r = await run({ kind: 'mapStrip', artId, art, terrain, height, coldSeed, row0, rows });
  return (r as Extract<JobResult, { kind: 'mapStrip' }>).px;
}

/** Enemy routes: distance from every tile to the nearest target (see flowfield.ts). `cost` is copied. */
export async function flowField(cost: Uint8Array, targets: number[]): Promise<Float32Array> {
  const r = await run({ kind: 'flowField', cost, targets });
  return (r as Extract<JobResult, { kind: 'flowField' }>).dist;
}

/** The nebula's shapes (see nebula.ts), from its shape settings. */
export async function nebulaJob(shape: NebulaShape): Promise<Uint8Array> {
  const r = await run({ kind: 'nebula', shape: { ...shape } });
  return (r as Extract<JobResult, { kind: 'nebula' }>).fields;
}
