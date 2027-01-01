// The background worker: does slow, self-contained jobs off the main thread, so the game
// keeps running smoothly while they happen. jobs.ts sends the jobs and gets the results.
// Only rules and pixel maths here: a worker can't draw on the page.

import { answerJobs } from '../engine/jobs';
import { coldLayer } from './cold';
import { CONFIG } from './config';
import { computeFlowField } from './flowfield';
import { makeNebula, paintNebulaView, type NebulaLookCache } from './nebula';
import { makeTerrain } from './terrain';
import { artSizes, planetPicture } from './terrainPixels';
import type { Job, JobResult } from './jobs';

/** The nebula's shapes (kept: nebulaPaint jobs only send them when they change), and where each sky pixel looks. */
let nebulaFields: { version: number; data: Uint8Array } | null = null;
const nebulaLook: NebulaLookCache = { key: '', us: new Float32Array(0), vs: new Float32Array(0) };

function run(job: Job): [JobResult, Transferable[]] {
  if (job.kind === 'nebulaPaint') {
    if (job.fields) nebulaFields = { version: job.version, data: job.fields };
    // (Missing, e.g. this worker was restarted: an empty answer asks for them to be sent again.)
    if (!nebulaFields || nebulaFields.version !== job.version) return [{ kind: 'nebulaPaint', px: new Uint32Array(0) }, []];
    const px = paintNebulaView(job.view, nebulaFields.data, nebulaLook);
    return [{ kind: 'nebulaPaint', px }, [px.buffer]];
  }
  if (job.kind === 'terrain') {
    const terrain = makeTerrain();
    return [{ kind: 'terrain', terrain }, [terrain.map.buffer, terrain.poles.buffer, terrain.height.buffer]];
  }
  if (job.kind === 'cold') {
    const cold = coldLayer(job.seed);
    return [{ kind: 'cold', cold }, [cold.buffer]];
  }
  if (job.kind === 'planet') {
    const px = planetPicture(artSizes(job.art, CONFIG.map.tileSize), job.terrain, job.poles, job.height, job.coldSeed);
    return [{ kind: 'planet', px }, [px.data.buffer]];
  }
  if (job.kind === 'nebula') {
    const fields = makeNebula(job.shape);
    return [{ kind: 'nebula', fields }, [fields.buffer]];
  }
  const dist = computeFlowField(job.cost, job.targets);
  return [{ kind: 'flowField', dist }, [dist.buffer]];
}

answerJobs(run);
