// The background worker: does slow, self-contained jobs off the main thread, so the game
// keeps running smoothly while they happen. jobs.ts sends the jobs and gets the results.
// Only rules and pixel maths here: a worker can't draw on the page.

import { CONFIG } from './config';
import { computeFlowField } from './flowfield';
import { makeNebula } from './nebula';
import { makeTerrain } from './terrain';
import { artSizes, cachedArtSizes, mapStrip, wholeMapPictures } from './terrainPixels';
import type { Job, JobResult } from './jobs';

const me = self as unknown as {
  onmessage: (e: MessageEvent<{ id: number; job: Job }>) => void;
  postMessage: (msg: { id: number; result?: JobResult; error?: string }, transfer: Transferable[]) => void;
};

me.onmessage = (e) => {
  const { id, job } = e.data;
  try {
    const [result, transfer] = run(job);
    me.postMessage({ id, result }, transfer);
  } catch (err) {
    me.postMessage({ id, error: String(err) }, []);
  }
};

function run(job: Job): [JobResult, Transferable[]] {
  if (job.kind === 'terrain') {
    const terrain = makeTerrain();
    return [{ kind: 'terrain', terrain }, [terrain.map.buffer, terrain.poles.buffer, terrain.height.buffer]];
  }
  if (job.kind === 'wholeMap') {
    const pics = wholeMapPictures(artSizes(job.art, CONFIG.map.tileSize), job.terrain, job.poles, job.height, job.coldSeed);
    return [{ kind: 'wholeMap', ...pics }, [pics.two.data.buffer, pics.one.data.buffer, pics.globe.data.buffer]];
  }
  if (job.kind === 'mapStrip') {
    const px = mapStrip(cachedArtSizes(job.artId, job.art), job.terrain, job.height, job.coldSeed, job.row0, job.rows);
    return [{ kind: 'mapStrip', px }, [px.data.buffer]];
  }
  if (job.kind === 'nebula') {
    const fields = makeNebula(job.shape);
    return [{ kind: 'nebula', fields }, [fields.buffer]];
  }
  const dist = computeFlowField(job.cost, job.targets);
  return [{ kind: 'flowField', dist }, [dist.buffer]];
}
