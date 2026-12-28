// How the slime mould looks on the flat map: a network of tubes like real slime mould on a
// dish, drawn from how each patch really grew.
//
// - The tubes follow each patch's growth tree: every slime tile remembers the tile it grew
//   from (World.slimeFrom), so the tubes run from the vent out to every tile. Each tube is as
//   thick as the amount it carries (how many tiles grew out beyond it), so the trunk is
//   thick and the forks get finer toward the edge; tubes that led to little are starved and
//   vanish from the older parts. The tiles' points are shifted off-centre a little and
//   smoothed, so the tubes bend gradually rather than in right angles. Worked out again
//   every few tiles a patch grows. The slime reaching in from the cold poles gets roughly
//   parallel tubes coming in from the map's edge instead.
// - A solid band runs along the growing edge, joining it all up. When the slime grows onto a
//   tile, that edge pushes smoothly forward onto it, slowing as it settles, like a pool of
//   liquid spreading (drawn each frame until it's done; CONFIG.slime.spill).
// - Behind the growing edge: fine see-through threads growing out of the tubes and bending
//   toward that edge, more of them the closer it is (CONFIG.slime.threads).
// - Close up, the slime is painted into the terrain pictures (terrainRender.ts chunks). Zoomed
//   out (16 pixels per tile or fewer) it's a stain in the ground with the tubes drawn over it
//   instead, so the terrain pictures never need making again for it (drawSlimeFar).

import type { Sprite } from '../engine/assets';
import { freeWhenIdle } from '../engine/idle';
import type { PixelRenderer } from '../engine/renderer';
import { CONFIG } from './config';
import { farChanged, forgetCells, type GroundView } from './farCells';
import { MAP_H, MAP_W, deltaX, wrapX } from './grid';
import { farLandShown } from './landFar';
import { isObstacle } from './terrain';
import { chunkWaiting, markSlimeChunks } from './terrainRender';
import { SLIME_FROM, type World } from './world';

/** Tiles per block (the same as terrainRender's chunks). */
const BLOCK = 16;
const BLOCKS_X = MAP_W / BLOCK;
const BLOCKS_Y = MAP_H / BLOCK;

/**
 * One straight piece of vein (tile units, x not wrapped), `r` its half-width (tiles), `owner`
 * the vent (-1: the cold), `d` how far along the tubes it is from its vent (tiles; for the surges).
 * `thread`: one of the fine see-through threads near the growing edge.
 */
interface Seg {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  r: number;
  owner: number;
  d: number;
  thread?: boolean;
}

// ---------- Which vent each slime tile belongs to, and when it grew ----------

/**
 * For each tile: the vent whose patch it's in (-1: none, or the cold's slime) and its place in
 * that patch (the order it grew in); when tiles were seen growing (World.time), and those still
 * filling in (young), or done but maybe not in the pictures yet (settling).
 */
let owners: { burned: number; vents: World['vents']; terrain: Uint8Array; owner: Int16Array; rank: Int32Array; seen: number[]; grown: Float32Array; young: number[]; settling: { i: number; at: number }[]; lastSeen: number } | null = null;

function ownersOf(w: World) {
  // (A vent was sealed: the others have moved up in the list.)
  if (owners?.vents.some((v, n) => w.vents[n] !== v)) forgetSlime();
  if (!owners || owners.terrain !== w.terrain) {
    const size = MAP_W * MAP_H;
    owners = { burned: w.burned, vents: [], terrain: w.terrain, owner: new Int16Array(size).fill(-1), rank: new Int32Array(size), seen: [], grown: new Float32Array(size).fill(-1e9), young: [], settling: [], lastSeen: -1e9 };
    veins = null;
  }
  const o = owners;
  // The laser burned some slime away: each patch's tiles have moved up, so who owns what is noted again.
  if (o.burned !== w.burned) {
    o.burned = w.burned;
    // (Also the tubes of slime without a vent, if there is any.)
    if (veins?.cold?.length) veins.cold = null;
    o.owner.fill(-1);
    w.vents.forEach((v, n) => {
      const known = Math.min(o.seen[n] ?? 0, v.patch.length);
      for (let k = 0; k < known; k++) {
        o.owner[v.patch[k]] = n;
        o.rank[v.patch[k]] = k;
      }
      o.seen[n] = known;
    });
    o.young = o.young.filter((i) => w.slime[i]);
  }
  // Tiles seen growing just now fill in slowly; not those already there on loading (or grown while the map wasn't shown).
  const live = w.time - o.lastSeen < 5;
  o.lastSeen = w.time;
  w.vents.forEach((v, n) => {
    let from = o.seen[n] ?? 0;
    for (; from < v.patch.length; from++) {
      const i = v.patch[from];
      if (o.owner[i] >= 0) continue;
      o.owner[i] = n;
      o.rank[i] = from;
      if (live && from > 0) {
        o.grown[i] = w.time;
        o.young.push(i);
      }
    }
    o.seen[n] = from;
  });
  if (o.vents.length !== w.vents.length) o.vents = [...w.vents];
  return o;
}

/** Forgets how the slime was drawn (all of it was cleared: a lost Command Center), so it's worked out again from the new vents. */
export function forgetSlime() {
  owners = null;
  veins = null;
  far = null;
  tubePaths.clear();
  forgetCells();
}

/** Whether a slime tile is still filling in (not painted into the pictures yet). */
function young(o: NonNullable<typeof owners>, w: World, i: number) {
  return w.time - o.grown[i] < CONFIG.slime.look.creepSeconds;
}

/**
 * Each frame (flat map): tiles that have finished filling in are painted into the pictures.
 * Call before drawing.
 */
export function slimeFront(w: World) {
  const o = ownersOf(w);
  if (!o.young.length) return;
  const still: number[] = [];
  for (const i of o.young) {
    if (young(o, w, i)) still.push(i);
    else {
      if (w.slime[i]) o.settling.push({ i, at: performance.now() });
      w.changed.push(i);
      w.version++;
    }
  }
  o.young = still;
}

// ---------- The tubes ----------

/** Each vent's tubes (and how many tiles its patch had then), the cold's, and all of them by block. */
let veins: { vents: { tiles: number; food: number; segs: Seg[] }[]; cold: Seg[] | null; byBlock: Map<number, Seg[]> } | null = null;

/** The tubes, worked out again for any vent whose patch has grown enough since. */
function veinsOf(w: World) {
  const o = ownersOf(w);
  veins ??= { vents: [], cold: null, byBlock: new Map() };
  const vs = veins;
  const every = Math.max(1, Math.round(CONFIG.slime.look.reshapeEvery));
  let changed = false;
  w.vents.forEach((v, n) => {
    const have = vs.vents[n];
    const tiles = o.seen[n];
    // (Straight away when it has reached food.)
    if (have && have.food === v.food.length && (have.tiles === tiles || (tiles - have.tiles < every && have.tiles >= every))) return;
    const segs = treeVeins(w, n, o);
    vs.vents[n] = { tiles, food: v.food.length, segs };
    changed = true;
    // Tubes on the way to where it grew may have thickened: only the close-up pictures those are
    // in need painting again (zoomed out, tubes are drawn as lines: forgetTubes).
    const different = have ? changedTubes(have.segs, segs) : segs;
    forgetTubes(different);
    if (have && different.length) {
      markSlimeChunks(tilesUnder(different), 0);
      w.version++;
    }
  });
  if (!vs.cold) {
    vs.cold = coldVeins(w, o.owner);
    changed = true;
  }
  if (changed) {
    vs.byBlock.clear();
    const add = (s: Seg) => {
      for (const [x, y] of [
        [s.x0, s.y0],
        [s.x1, s.y1],
      ]) {
        const key = Math.floor(Math.max(0, Math.min(MAP_H - 1, y)) / BLOCK) * BLOCKS_X + Math.floor(wrapX(Math.floor(x)) / BLOCK);
        let list = vs.byBlock.get(key);
        if (!list) vs.byBlock.set(key, (list = []));
        if (list[list.length - 1] !== s) list.push(s);
      }
    };
    for (const v of vs.vents) v?.segs.forEach(add);
    vs.cold.forEach(add);
  }
  return vs;
}

/** How finely tubes are compared: steps per tile (8 for each pixel of the close-up pictures). */
const TUBE_STEPS = 256;

/** A number standing for how a tube is painted: the same for tubes that look the same. */
function tubeKey(s: Seg): number {
  let a = s.thread ? 1 : 2;
  let b = 3;
  for (const n of [s.x0, s.y0, s.x1, s.y1, s.r]) {
    const v = Math.round(n * TUBE_STEPS);
    a = Math.imul(a ^ v, 0x9e3779b1);
    a ^= a >>> 15;
    b = Math.imul(b ^ v, 0x85ebca6b);
    b ^= b >>> 13;
  }
  // (52 bits of it: two different tubes never share one in practice.)
  return (a >>> 0) * 0x100000 + (b >>> 12);
}

/** The tubes that aren't in both lists: gone, new, or with another shape or thickness. */
function changedTubes(before: Seg[], after: Seg[]): Seg[] {
  const old = before.map(tubeKey);
  const now = after.map(tubeKey);
  const had = new Set(old);
  const has = new Set(now);
  return before.filter((_, k) => !has.has(old[k])).concat(after.filter((_, k) => !had.has(now[k])));
}

/** The tiles at the corners of the box round each tube (they're about a tile long, so that's every picture they're in). */
function tilesUnder(segs: Seg[]): Set<number> {
  const tiles = new Set<number>();
  for (const s of segs) {
    // (At least a pixel thick, as in paintSlime.)
    const r = Math.max(s.r, 1 / CONFIG.map.tileSize);
    for (const y of [Math.min(s.y0, s.y1) - r, Math.max(s.y0, s.y1) + r])
      for (const x of [Math.min(s.x0, s.x1) - r, Math.max(s.x0, s.x1) + r]) tiles.add(Math.max(0, Math.min(MAP_H - 1, Math.floor(y))) * MAP_W + wrapX(Math.floor(x)));
  }
  return tiles;
}

/** The tile next to tile i in a World.slimeFrom direction (-1: off the map). */
function stepFrom(i: number, dir: number) {
  const tx = i % MAP_W;
  const ty = Math.floor(i / MAP_W);
  if (dir === SLIME_FROM.north) return ty > 0 ? i - MAP_W : -1;
  if (dir === SLIME_FROM.south) return ty < MAP_H - 1 ? i + MAP_W : -1;
  if (dir === SLIME_FROM.east) return ty * MAP_W + wrapX(tx + 1);
  if (dir === SLIME_FROM.west) return ty * MAP_W + wrapX(tx - 1);
  return -1;
}

/**
 * A vent's tubes, along its patch's growth tree: each tile to the one it grew from. A tube is
 * as thick as what it carries (the tiles beyond it); thin ones in the older parts are starved
 * away. Drawn as smooth curves through the tiles' (shifted, smoothed) points.
 */
function treeVeins(w: World, n: number, o: NonNullable<typeof owners>): Seg[] {
  const look = CONFIG.slime.look;
  const v = w.vents[n];
  const L = o.seen[n];
  const patch = v.patch;
  const parent = new Int32Array(L).fill(-1);
  const kids = new Int32Array(L);
  for (let k = 1; k < L; k++) {
    const j = stepFrom(patch[k], w.slimeFrom[patch[k]]);
    if (j >= 0 && o.owner[j] === n && o.rank[j] < k) {
      parent[k] = o.rank[j];
      kids[parent[k]]++;
    }
  }
  // What each carries: itself and everything that grew out beyond it.
  const carries = new Float32Array(L).fill(1);
  for (let k = L - 1; k > 0; k--) if (parent[k] >= 0) carries[parent[k]] += carries[k];
  // The way to each geothermal vent it reached carries its food back: thicker all the way.
  for (const f of v.food) {
    if (o.owner[f] !== n) continue;
    for (let k = o.rank[f]; k >= 0 && k < L; k = parent[k]) carries[k] += CONFIG.slime.seek.feedFlow;
  }
  // Each tile's point: its middle, shifted a steady random amount, then smoothed toward its neighbours in the tree.
  let x = new Float32Array(L);
  let y = new Float32Array(L);
  for (let k = 0; k < L; k++) {
    const i = patch[k];
    const h = hash2(i, 77);
    const jx = k ? ((h & 1023) / 1023 - 0.5) * 2 * look.jitter : 0;
    const jy = k ? (((h >>> 10) & 1023) / 1023 - 0.5) * 2 * look.jitter : 0;
    x[k] = v.tx + deltaX(v.tx, i % MAP_W) + 0.5 + jx;
    y[k] = Math.floor(i / MAP_W) + 0.5 + jy;
  }
  for (let pass = 0; pass < look.smooth; pass++) {
    const sx = new Float32Array(L);
    const sy = new Float32Array(L);
    const sn = new Float32Array(L);
    for (let k = 1; k < L; k++) {
      const p = parent[k];
      if (p < 0) continue;
      sx[k] += x[p];
      sy[k] += y[p];
      sn[k]++;
      sx[p] += x[k];
      sy[p] += y[k];
      sn[p]++;
    }
    const nx = new Float32Array(L);
    const ny = new Float32Array(L);
    for (let k = 0; k < L; k++) {
      nx[k] = k && sn[k] ? (x[k] + sx[k] / sn[k]) / 2 : x[k];
      ny[k] = k && sn[k] ? (y[k] + sy[k] / sn[k]) / 2 : y[k];
    }
    x = nx;
    y = ny;
  }
  const rMin = look.minWidth / 2;
  const rMax = look.tubeWidth / 2;
  const full = Math.cbrt(Math.max(2, look.flowFull)) - 1;
  const width = (k: number) => rMin + (rMax - rMin) * Math.min(1, (Math.cbrt(carries[k]) - 1) / full);
  // How far along the tubes each tile's point is from the vent.
  const dist = new Float32Array(L);
  for (let k = 1; k < L; k++) {
    const p = parent[k];
    dist[k] = p < 0 ? 0 : dist[p] + Math.hypot(x[k] - x[p], y[k] - y[p]);
  }
  const out: Seg[] = [];
  const line = (ax: number, ay: number, bx: number, by: number, r: number, d: number) => out.push({ x0: ax, y0: ay, x1: bx, y1: by, r, owner: n, d });
  for (let k = 1; k < L; k++) {
    const p = parent[k];
    if (p < 0) continue;
    // Starved: carries little, and the slime there is old.
    if (carries[k] < look.starve && L - k > look.starveAge) continue;
    const rk = width(k);
    const mx = (x[k] + x[p]) / 2;
    const my = (y[k] + y[p]) / 2;
    const dm = (dist[k] + dist[p]) / 2;
    if (!kids[k]) line(x[k], y[k], mx, my, rk, dist[k]);
    const q = parent[p];
    if (q < 0) {
      line(mx, my, x[p], y[p], rk, dm);
      continue;
    }
    // A curve from this tube's middle, round the parent's point, to the middle of the parent's own tube.
    const ex = (x[p] + x[q]) / 2;
    const ey = (y[p] + y[q]) / 2;
    const rp = width(p);
    const de = (dist[p] + dist[q]) / 2;
    let px = mx;
    let py = my;
    const PIECES = 4;
    for (let s = 1; s <= PIECES; s++) {
      const t = s / PIECES;
      const a = (1 - t) * (1 - t);
      const b = 2 * (1 - t) * t;
      const c = t * t;
      const cx = a * mx + b * x[p] + c * ex;
      const cy = a * my + b * y[p] + c * ey;
      line(px, py, cx, cy, rk + (rp - rk) * (t - 0.5 / PIECES), dm + (de - dm) * (t - 0.5 / PIECES));
      px = cx;
      py = cy;
    }
  }
  branches(w, n, o, out, L, parent, x, y, dist, width, carries);
  threads(w, n, o, out, L);
  return out;
}

/**
 * Smaller tubes branching off a patch's tubes, forking again and again (CONFIG.slime.twigs):
 * each branch turns away from its tube, leans back the way the tube was heading, wanders a
 * little and stays in its patch's slime; partway along it may fork into a shorter, thinner one.
 */
function branches(
  w: World, n: number, o: NonNullable<typeof owners>, out: Seg[], L: number, parent: Int32Array,
  x: Float32Array, y: Float32Array, dist: Float32Array, width: (k: number) => number, carries: Float32Array,
) {
  const tw = CONFIG.slime.twigs;
  const look = CONFIG.slime.look;
  const rMin = look.minWidth / 2;
  const most = out.length + tw.most;
  const rad = Math.PI / 180;
  const STEP = 0.3;
  const inPatch = (px: number, py: number) => {
    if (py < 0 || py >= MAP_H) return false;
    const i = Math.floor(py) * MAP_W + wrapX(Math.floor(px));
    return o.owner[i] === n && !!w.slime[i];
  };
  const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
  const grow = (sx: number, sy: number, heading: number, lean: number, length: number, r: number, depth: number, d: number, rand: () => number) => {
    let px = sx;
    let py = sy;
    let h = heading;
    const forkAt = length * (0.35 + rand() * 0.35);
    let forked = depth <= 1;
    for (let walked = 0; walked < length && out.length < most; walked += STEP) {
      h += (rand() - 0.5) * tw.wobble + turnTo(h, lean) * tw.lean * 0.15;
      const nx = px + Math.cos(h) * STEP;
      const ny = py + Math.sin(h) * STEP;
      if (!inPatch(nx, ny)) return;
      // Thinning a little toward its tip.
      out.push({ x0: px, y0: py, x1: nx, y1: ny, r: Math.max(rMin * 0.6, r * (1 - 0.35 * (walked / length))), owner: n, d: d + walked });
      px = nx;
      py = ny;
      if (!forked && walked >= forkAt) {
        forked = true;
        const side = rand() < 0.5 ? -1 : 1;
        const a = (tw.angle[0] + rand() * (tw.angle[1] - tw.angle[0])) * rad;
        grow(px, py, h + side * a, h, length * tw.shrink, r * tw.thin, depth - 1, d + walked, rand);
        // The branch it forked from bends a little the other way.
        h -= side * a * 0.3;
      }
    }
  };
  for (let k = 1; k < L && out.length < most; k++) {
    const p = parent[k];
    if (p < 0) continue;
    if (carries[k] < CONFIG.slime.look.starve && L - k > CONFIG.slime.look.starveAge) continue;
    const chance = tw.chance * (L - k <= tw.frontAge ? 1 : tw.oldShare);
    // (Picked by the tile, so the same branches come back each time the tubes are worked out.)
    const i = w.vents[n].patch[k];
    if (hash2(i, 91) / 4294967296 >= chance) continue;
    const rand = rng(hash2(i, 92));
    const along = Math.atan2(y[k] - y[p], x[k] - x[p]);
    const side = rand() < 0.5 ? -1 : 1;
    const a = (tw.angle[0] + rand() * (tw.angle[1] - tw.angle[0])) * rad;
    const length = tw.length[0] + rand() * (tw.length[1] - tw.length[0]);
    grow(x[k], y[k], along + side * a, along, length, Math.max(rMin, width(k) * tw.width), tw.depth, dist[k], rand);
  }
}

/**
 * Fine see-through threads growing out of a patch's tubes and branches near its growing edge
 * (CONFIG.slime.threads): each starts on a tube, turns off to the side the edge is on, and
 * bends toward the edge as it goes. More of them the closer the edge is.
 */
function threads(w: World, n: number, o: NonNullable<typeof owners>, out: Seg[], L: number) {
  const cfg = CONFIG.slime.threads;
  const reach = Math.round(cfg.reach);
  if (reach <= 0 || cfg.perTile <= 0 || cfg.most <= 0) return;
  const patch = w.vents[n].patch;
  const mine = (i: number) => o.owner[i] === n && o.rank[i] < L;
  // How many tiles each is from the growing edge (1 = right at it, 0 = further than `reach`).
  const near = new Uint16Array(L);
  const queue: number[] = [];
  for (let k = 0; k < L; k++)
    for (let dir = 1; dir <= 4; dir++) {
      const j = stepFrom(patch[k], dir);
      if (j < 0 || w.slime[j] || w.tiles[j] || isObstacle(w.terrain[j])) continue;
      near[k] = 1;
      queue.push(k);
      break;
    }
  for (let q = 0; q < queue.length; q++) {
    const k = queue[q];
    if (near[k] >= reach) break;
    for (let dir = 1; dir <= 4; dir++) {
      const j = stepFrom(patch[k], dir);
      if (j < 0 || !mine(j) || near[o.rank[j]]) continue;
      near[o.rank[j]] = near[k] + 1;
      queue.push(o.rank[j]);
    }
  }
  // Which way the edge is from each of those tiles (an angle; NaN: no way in particular).
  const toEdge = new Float32Array(L).fill(NaN);
  for (const k of queue) {
    const tx = patch[k] % MAP_W;
    const ty = Math.floor(patch[k] / MAP_W);
    let ax = 0;
    let ay = 0;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if ((!dx && !dy) || ty + dy < 0 || ty + dy >= MAP_H) continue;
        const j = (ty + dy) * MAP_W + wrapX(tx + dx);
        let away = near[k];
        if (mine(j)) away = near[o.rank[j]] || reach + 1;
        else if (!w.slime[j] && !w.tiles[j] && !isObstacle(w.terrain[j])) away = 0;
        const pull = (near[k] - away) / Math.hypot(dx, dy);
        ax += dx * pull;
        ay += dy * pull;
      }
    if (Math.hypot(ax, ay) > 0.01) toEdge[k] = Math.atan2(ay, ax);
  }
  /** The tile at a spot, as its place in the patch (-1: not in it). */
  const placeAt = (px: number, py: number) => {
    if (py < 0 || py >= MAP_H) return -1;
    const i = Math.floor(py) * MAP_W + wrapX(Math.floor(px));
    return mine(i) && w.slime[i] ? o.rank[i] : -1;
  };
  // How many threads each piece of tube should have, on average.
  const tubes = out.length;
  const wanted = new Float32Array(tubes);
  let total = 0;
  for (let t = 0; t < tubes; t++) {
    const s = out[t];
    const k = placeAt((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2);
    if (k < 0 || !near[k]) continue;
    wanted[t] = Math.hypot(s.x1 - s.x0, s.y1 - s.y0) * cfg.perTile * (1 - (near[k] - 1) / reach);
    total += wanted[t];
  }
  // Too many for the limit: fewer everywhere, rather than none on some tubes.
  const STEP = 0.25;
  const pieces = Math.max(1, (cfg.length[0] + cfg.length[1]) / 2 / STEP);
  const share = Math.min(1, cfg.most / Math.max(1, total * pieces));
  const rad = Math.PI / 180;
  const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
  const r = CONFIG.slime.look.minWidth / 4;
  for (let t = 0; t < tubes; t++) {
    if (!wanted[t]) continue;
    const s = out[t];
    // (Picked by the spot, so the same threads come back each time the tubes are worked out.)
    const rand = rng(hash2(Math.round(s.x0 * 64), Math.round(s.y0 * 64)));
    for (let count = Math.floor(wanted[t] * share + rand()); count > 0; count--) {
      const at = rand();
      let px = s.x0 + (s.x1 - s.x0) * at;
      let py = s.y0 + (s.y1 - s.y0) * at;
      let k = placeAt(px, py);
      if (k < 0) continue;
      // Along the tube, whichever way is more toward the edge; then off to the edge's side of it.
      let h = Math.atan2(s.y1 - s.y0, s.x1 - s.x0);
      const edge = Number.isNaN(toEdge[k]) ? h : toEdge[k];
      if (Math.cos(edge - h) < 0) h += Math.PI;
      const across = Math.sin(edge - h);
      const side = Math.abs(across) < 0.5 ? (rand() < 0.5 ? -1 : 1) : Math.sign(across);
      h += side * (cfg.angle[0] + rand() * (cfg.angle[1] - cfg.angle[0])) * rad;
      const length = cfg.length[0] + rand() * (cfg.length[1] - cfg.length[0]);
      for (let walked = 0; walked < length; walked += STEP) {
        h += (rand() - 0.5) * cfg.wobble;
        if (!Number.isNaN(toEdge[k])) h += turnTo(h, toEdge[k]) * cfg.lean * 0.4;
        const nx = px + Math.cos(h) * STEP;
        const ny = py + Math.sin(h) * STEP;
        k = placeAt(nx, ny);
        if (k < 0) break;
        out.push({ x0: px, y0: py, x1: nx, y1: ny, r, owner: n, d: -1, thread: true });
        px = nx;
        py = ny;
      }
    }
  }
}

/** A steady random number generator from a seed. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash2(a: number, b: number) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 13), 0x27d4eb2f);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Whether veins stop here: off the map's top or bottom, or a mountain, lake or river. */
function blocked(w: World, x: number, y: number) {
  if (y < 0 || y >= MAP_H) return true;
  return isObstacle(w.terrain[Math.floor(y) * MAP_W + wrapX(Math.floor(x))]);
}

/** A short, thin side twig, curling a little as it goes. */
function twig(w: World, out: Seg[], x: number, y: number, heading: number, length: number, owner: number, rand: () => number) {
  const r = CONFIG.slime.look.minWidth / 2;
  const turn = (rand() - 0.5) * 0.6;
  for (let d = 0; d < length; d += 0.25) {
    heading += turn * 0.25;
    const nx = x + Math.cos(heading) * 0.25;
    const ny = y + Math.sin(heading) * 0.25;
    if (blocked(w, nx, ny)) return;
    out.push({ x0: x, y0: y, x1: nx, y1: ny, r, owner, d: -1 });
    x = nx;
    y = ny;
  }
}

/** The cold's slime: veins coming in straight-ish from the map's top and bottom edges, as deep as it reaches. */
function coldVeins(w: World, owner: Int16Array): Seg[] {
  const look = CONFIG.slime.look;
  let top = 0;
  let bottom = 0;
  for (let i = 0; i < w.slime.length; i++) {
    if (!w.slime[i] || owner[i] >= 0) continue;
    const ty = Math.floor(i / MAP_W);
    if (ty < MAP_H / 2) top = Math.max(top, ty + 1);
    else bottom = Math.max(bottom, MAP_H - ty);
  }
  const out: Seg[] = [];
  const step = 0.5;
  for (const [y0, dir, depth] of [
    [0, 1, top],
    [MAP_H, -1, bottom],
  ]) {
    if (depth <= 0) continue;
    const spacing = Math.max(1, look.coldSpacing);
    for (let k = 0; k * spacing < MAP_W; k++) {
      const rand = rng(hash2(k, y0 + 7));
      let x = k * spacing + rand() * spacing;
      let y = y0 + dir * 0.01;
      const target = (dir * Math.PI) / 2;
      let heading = target;
      let nextTwig = look.twigEvery * rand();
      const r = look.coldWidth / 2;
      for (let d = 0; d < depth + 2; d += step) {
        heading += (target - heading) * look.pull + (rand() - 0.5) * look.wobble;
        const nx = x + Math.cos(heading) * step;
        const ny = y + Math.sin(heading) * step;
        if (blocked(w, nx, ny)) break;
        out.push({ x0: x, y0: y, x1: nx, y1: ny, r, owner: -1, d: -1 });
        x = nx;
        y = ny;
        nextTwig -= step;
        if (nextTwig <= 0) {
          nextTwig = look.twigEvery * (0.5 + rand());
          twig(w, out, x, y, heading + (rand() < 0.5 ? -1 : 1) * (0.6 + rand() * 0.5), look.twigLength[0] + rand() * (look.twigLength[1] - look.twigLength[0]), -1, rand);
        }
      }
    }
  }
  return out;
}

// ---------- Painting it ----------

function rgbOf(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Smooth random values (0 to 1) on a grid every `cell` tiles, wrapping round the map. */
function noise(x: number, y: number, cell: number, seed: number) {
  const across = Math.round(MAP_W / cell);
  const gx = x / cell;
  const gy = y / cell;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const fx = gx - ix;
  const fy = gy - iy;
  const v = (a: number, b: number) => hash2((((a % across) + across) % across) + seed, b) / 4294967296;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const top = v(ix, iy) + (v(ix + 1, iy) - v(ix, iy)) * sx;
  const bot = v(ix, iy + 1) + (v(ix + 1, iy + 1) - v(ix, iy + 1)) * sx;
  return top + (bot - top) * sy;
}

/** How ragged the slime's outline is at a spot (added to how much slime is there). */
function edgeRoughness(x: number, y: number) {
  const { roughness } = CONFIG.slime.look;
  return (noise(x, y, 0.5, 11) - 0.5) * roughness + (noise(x, y, 0.125, 23) - 0.5) * roughness * 0.5;
}

/** A colour as one 32-bit pixel. */
const pack = (c: [number, number, number], a: number) => ((Math.round(a * 255) << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;

const scratch = document.createElement('canvas');
const scratchCtx = scratch.getContext('2d')!;

/**
 * Paints the slime on a block of tiles (tx0, ty0, BLOCK square) at p pixels per tile into ctx,
 * with its top-left corner at (ox, oy).
 */
export function paintSlime(ctx: CanvasRenderingContext2D, w: World, tx0: number, ty0: number, p: number, ox = 0, oy = 0) {
  const look = CONFIG.slime.look;
  const N = BLOCK * p;
  // The slime around the block (one tile more each side): 1 where there is slime (not under
  // a building, and done filling in); 1 in `open` where it could still grow (for the band
  // along its growing edge); and whose it is.
  const G = BLOCK + 2;
  const has = new Uint8Array(G * G);
  const open = new Uint8Array(G * G);
  const own = new Int16Array(G * G).fill(-1);
  const o = ownersOf(w);
  let any = false;
  for (let j = 0; j < G; j++)
    for (let i = 0; i < G; i++) {
      const ty = ty0 + j - 1;
      if (ty < 0 || ty >= MAP_H) continue;
      const t = ty * MAP_W + wrapX(tx0 + i - 1);
      const k = j * G + i;
      const growing = !!w.slime[t] && !w.tiles[t] && young(o, w, t);
      if (w.slime[t] && !w.tiles[t] && !growing) {
        has[k] = 1;
        any = true;
        // (Close up, the band along an edge that's moving is drawn with it: drawSlimeSpills.)
      } else if (growing) continue;
      else if (!w.tiles[t] && !isObstacle(w.terrain[t])) open[k] = 1;
      own[k] = o.owner[t];
    }
  if (!any) return;
  const vs = veinsOf(w);

  // The veins: 1 = a fine thread, 2 = vein, 3 = its bright middle (thick ones only).
  const vein = new Uint8Array(N * N);
  const bx = Math.floor(tx0 / BLOCK);
  const by = Math.floor(ty0 / BLOCK);
  for (let dby = -1; dby <= 1; dby++)
    for (let dbx = -1; dbx <= 1; dbx++) {
      const yb = by + dby;
      if (yb < 0 || yb >= BLOCKS_Y) continue;
      const list = vs.byBlock.get(yb * BLOCKS_X + wrapX(bx + dbx, BLOCKS_X));
      if (!list) continue;
      for (const s of list) {
        // In pixels from the block's corner (the map wraps: the nearest way round).
        const x0 = deltaX(tx0, s.x0) * p;
        const y0 = (s.y0 - ty0) * p;
        const x1 = x0 + (s.x1 - s.x0) * p;
        const y1 = (s.y1 - ty0) * p;
        const r = Math.max(0.5, s.r * p);
        const minX = Math.max(0, Math.floor(Math.min(x0, x1) - r));
        const maxX = Math.min(N - 1, Math.ceil(Math.max(x0, x1) + r));
        const minY = Math.max(0, Math.floor(Math.min(y0, y1) - r));
        const maxY = Math.min(N - 1, Math.ceil(Math.max(y0, y1) + r));
        if (minX > maxX || minY > maxY) continue;
        const dx = x1 - x0;
        const dy = y1 - y0;
        const len2 = dx * dx + dy * dy || 1;
        const core = r >= 1.5 ? r * 0.45 : -1;
        for (let y = minY; y <= maxY; y++)
          for (let x = minX; x <= maxX; x++) {
            const px = x + 0.5;
            const py = y + 0.5;
            const t = Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / len2));
            const d = Math.hypot(px - x0 - dx * t, py - y0 - dy * t);
            if (d > r) continue;
            // Not into another vent's slime (a vent's veins: its own slime, or no one's; the cold's: no one's).
            const who = own[(Math.floor(y / p) + 1) * G + Math.floor(x / p) + 1];
            if (who >= 0 && who !== s.owner) continue;
            const k = y * N + x;
            const v = s.thread ? 1 : d <= core ? 3 : 2;
            if (v > vein[k]) vein[k] = v;
          }
      }
    }

  if (scratch.width < N || scratch.height < N) {
    scratch.width = N;
    scratch.height = N;
  }
  const img = scratchCtx.createImageData(N, N);
  const out = new Uint32Array(img.data.buffer);
  const veinC = pack(rgbOf(look.vein), 1);
  const bandC = pack(rgbOf(look.band), 1);
  const coreC = pack(rgbOf(look.core), 1);
  const threadC = pack(rgbOf(CONFIG.slime.threads.color), CONFIG.slime.threads.alpha);
  const fillC = pack(rgbOf(look.fill), look.fillAlpha);
  for (let y = 0; y < N; y++) {
    const v = (y + 0.5) / p;
    const fy = v - 0.5;
    const j0 = Math.floor(fy);
    const wy = fy - j0;
    for (let x = 0; x < N; x++) {
      const u = (x + 0.5) / p;
      const fx = u - 0.5;
      const i0 = Math.floor(fx);
      const wx = fx - i0;
      // How much slime is here (from the tiles' middles), roughened, cut off at a half.
      const a = (j0 + 1) * G + i0 + 1;
      const top = has[a] + (has[a + 1] - has[a]) * wx;
      const bot = has[a + G] + (has[a + G + 1] - has[a + G]) * wx;
      let c = top + (bot - top) * wy;
      if (c <= 0) continue;
      if (c < 1) c += edgeRoughness(tx0 + u, ty0 + v);
      if (c < 0.5) continue;
      const k = y * N + x;
      // The band along the growing edge: near tiles it could still grow onto.
      const ot = open[a] + (open[a + 1] - open[a]) * wx;
      const ob = open[a + G] + (open[a + G + 1] - open[a + G]) * wx;
      if (ot + (ob - ot) * wy > 0.5 - look.bandDepth) {
        out[k] = bandC;
        continue;
      }
      out[k] = vein[k] === 3 ? coreC : vein[k] === 2 ? veinC : vein[k] === 1 ? threadC : fillC;
    }
  }
  scratchCtx.clearRect(0, 0, N, N);
  scratchCtx.putImageData(img, 0, 0);
  ctx.drawImage(scratch, 0, 0, N, N, ox, oy, N, N);
}

// ---------- Zoomed out: a stain in the ground, with the tubes drawn over it ----------
//
// Up to 16 screen pixels per tile. The slime colours the ground's own pixels (so it's as detailed as
// the ground), from a small picture with 1 pixel per tile, enlarged smoothly. The tubes are lines at
// the screen's own sharpness; the finer ones fade away toward the furthest zoom. After the night, a
// faint light along the growing edge, from a second small picture. Settings: CONFIG.slime.far.

type Picture = { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D };
/** The two small pictures, the blocks of 16 x 16 tiles that changed since they were painted, and the ones with slime. */
let far: { terrain: Uint8Array; stain: Picture; edge: Picture; dirty: Set<number>; slimy: Set<number>; area: Area } | null = null;
/** The part of the map that has slime, in tiles. */
type Area = { x: number; y: number; w: number; h: number };

/** How many thicknesses tubes are sorted into: each block has one path for each. */
const WIDTHS = 10;
/** Most blocks whose tubes are kept ready while they're off screen. */
const TUBES_KEPT = 300;
const tubePaths = new Map<number, { groups: (Path2D | undefined)[]; used: number }>();
let tubeFrame = 0;
const usedTubes = freeWhenIdle(() => tubePaths.clear());

/** Blocks of 16 x 16 tiles whose slime changed (terrainRender.ts's markChanged tells this). */
export function slimeBlocksChanged(blocks: Iterable<number>) {
  farChanged(blocks);
  for (const b of blocks) {
    far?.dirty.add(b);
    tubePaths.delete(b);
  }
}

/** The block a tube is in: where it starts. */
function blockOf(s: Seg) {
  return Math.floor(Math.max(0, Math.min(MAP_H - 1, s.y0)) / BLOCK) * BLOCKS_X + Math.floor(wrapX(Math.floor(s.x0)) / BLOCK);
}

/** A block's tubes have a new shape: they're made ready again when next seen. */
function forgetTubes(segs: Seg[]) {
  const blocks = new Set(segs.map(blockOf));
  farChanged(blocks);
  for (const b of blocks) tubePaths.delete(b);
}

function newPicture(): Picture {
  const canvas = document.createElement('canvas');
  canvas.width = MAP_W;
  canvas.height = MAP_H;
  return { canvas, ctx: canvas.getContext('2d')! };
}

/**
 * How much of the zoomed-out slime shows: all of it up to 16 pixels per tile. Past that the
 * detailed land has the slime painted in, so only as much as the simple land hides of it (on sharp screens
 * that land goes on to more than 16 pixels per tile).
 */
export function farSlimeShown(r: PixelRenderer): number {
  return CONFIG.map.tileSize * r.worldScale <= 16 ? 1 : farLandShown(r);
}

/** Works out what changed since the last frame, before any of it is drawn. */
export function prepareSlimeFar(w: World) {
  veinsOf(w);
  updateFar(w);
}

/** Brings the small pictures up to date: only the blocks that changed. */
function updateFar(w: World) {
  if (!far || far.terrain !== w.terrain) {
    const dirty = new Set<number>();
    for (let b = 0; b < BLOCKS_X * BLOCKS_Y; b++) dirty.add(b);
    far = { terrain: w.terrain, stain: newPicture(), edge: newPicture(), dirty, slimy: new Set(), area: { x: 0, y: 0, w: 0, h: 0 } };
    tubePaths.clear();
  }
  if (far.dirty.size) {
    const vs = veinsOf(w);
    for (const b of far.dirty) paintFarBlock(far, w, vs.byBlock, b);
    far.dirty.clear();
    far.area = areaOf(far.slimy);
  }
  return far;
}

/** The box round some blocks, in tiles. */
function areaOf(blocks: Set<number>): Area {
  if (!blocks.size) return { x: 0, y: 0, w: 0, h: 0 };
  const xs = [...blocks].map((b) => b % BLOCKS_X);
  const ys = [...blocks].map((b) => Math.floor(b / BLOCKS_X));
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x: x * BLOCK, y: y * BLOCK, w: (Math.max(...xs) - x + 1) * BLOCK, h: (Math.max(...ys) - y + 1) * BLOCK };
}

/** Tiles round a block that change how it looks: 2 on each side. */
const RIM = 2;
const SIDE = BLOCK + RIM * 2;

/** Each tile blended with the ones round it (the outermost ones are left out). */
function soften(a: Float32Array): Float32Array {
  const out = new Float32Array(a.length);
  for (let y = 1; y < SIDE - 1; y++)
    for (let x = 1; x < SIDE - 1; x++) {
      const i = y * SIDE + x;
      out[i] =
        (4 * a[i] + 2 * (a[i - 1] + a[i + 1] + a[i - SIDE] + a[i + SIDE]) + a[i - SIDE - 1] + a[i - SIDE + 1] + a[i + SIDE - 1] + a[i + SIDE + 1]) / 16;
    }
  return out;
}

function paintFarBlock(f: NonNullable<typeof far>, w: World, byBlock: Map<number, Seg[]>, b: number) {
  const cfg = CONFIG.slime.far;
  const tx0 = (b % BLOCKS_X) * BLOCK;
  const ty0 = Math.floor(b / BLOCKS_X) * BLOCK;
  const slime = new Float32Array(SIDE * SIDE);
  // Where it could still grow.
  const open = new Uint8Array(SIDE * SIDE);
  let any = false;
  for (let j = 0; j < SIDE; j++)
    for (let i = 0; i < SIDE; i++) {
      // (Past the top and bottom of the map: like the map's last row, so it doesn't fade out there.)
      const ty = Math.max(0, Math.min(MAP_H - 1, ty0 + j - RIM));
      const t = ty * MAP_W + wrapX(tx0 + i - RIM);
      const k = j * SIDE + i;
      if (w.tiles[t]) continue;
      if (w.slime[t]) {
        slime[k] = 1;
        any = true;
      } else if (!w.ice[t] && !w.pools[t] && !isObstacle(w.terrain[t])) open[k] = 1;
    }
  if (any) f.slimy.add(b);
  else {
    f.slimy.delete(b);
    f.stain.ctx.clearRect(tx0, ty0, BLOCK, BLOCK);
    f.edge.ctx.clearRect(tx0, ty0, BLOCK, BLOCK);
    return;
  }
  // The stain is a little stronger where more flows.
  const flow = new Float32Array(SIDE * SIDE);
  const bx = b % BLOCKS_X;
  const by = Math.floor(b / BLOCKS_X);
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (by + dy < 0 || by + dy >= BLOCKS_Y) continue;
      const near = (by + dy) * BLOCKS_X + wrapX(bx + dx, BLOCKS_X);
      for (const s of byBlock.get(near) ?? []) {
        if (s.thread || blockOf(s) !== near) continue;
        const i = Math.floor(deltaX(tx0, (s.x0 + s.x1) / 2)) + RIM;
        const j = Math.floor((s.y0 + s.y1) / 2) - ty0 + RIM;
        if (i >= 0 && j >= 0 && i < SIDE && j < SIDE) flow[j * SIDE + i] += Math.hypot(s.x1 - s.x0, s.y1 - s.y0) * s.r * 2;
      }
    }
  const front = new Float32Array(SIDE * SIDE);
  for (let j = 1; j < SIDE - 1; j++)
    for (let i = 1; i < SIDE - 1; i++) {
      const k = j * SIDE + i;
      if (slime[k] && (open[k - 1] || open[k + 1] || open[k - SIDE] || open[k + SIDE])) front[k] = 1;
    }
  const body = soften(slime);
  const rich = soften(flow);
  const glow = soften(front);
  const stainRgb = rgbOf(cfg.stainColor);
  const glowRgb = rgbOf(cfg.glowColor);
  const stain = f.stain.ctx.createImageData(BLOCK, BLOCK);
  const edge = f.edge.ctx.createImageData(BLOCK, BLOCK);
  for (let y = 0; y < BLOCK; y++)
    for (let x = 0; x < BLOCK; x++) {
      const k = (y + RIM) * SIDE + x + RIM;
      // (Tightened, so the outline is round but not blurry.)
      const here = Math.max(0, Math.min(1, (body[k] - 0.28) / 0.44));
      const o = (y * BLOCK + x) * 4;
      stain.data.set(stainRgb, o);
      stain.data[o + 3] = 255 * here * (0.62 + 0.38 * Math.min(1, rich[k] * 4));
      edge.data.set(glowRgb, o);
      edge.data[o + 3] = 255 * here * Math.min(1, glow[k] * 1.5);
    }
  f.stain.ctx.putImageData(stain, tx0, ty0);
  f.edge.ctx.putImageData(edge, tx0, ty0);
}

/** The box round the blocks with slime that are on screen, on the copy of the map at `off` (null: none are). */
function slimeOnScreen(r: GroundView, slimy: Set<number>, off: number): Area | null {
  const size = BLOCK * CONFIG.map.tileSize;
  const v = r.view;
  const bx0 = Math.max(0, Math.floor((v.x - off) / size));
  const bx1 = Math.min(BLOCKS_X - 1, Math.floor((v.x + v.w - off) / size));
  const by0 = Math.max(0, Math.floor(v.y / size));
  const by1 = Math.min(BLOCKS_Y - 1, Math.floor((v.y + v.h) / size));
  const blocks = new Set<number>();
  for (let by = by0; by <= by1; by++) for (let bx = bx0; bx <= bx1; bx++) if (slimy.has(by * BLOCKS_X + bx)) blocks.add(by * BLOCKS_X + bx);
  return blocks.size ? areaOf(blocks) : null;
}

/**
 * Lays a small picture over the map, smoothly enlarged: the part with slime, on each copy of the
 * map. Only touches the screen where there's slime: blending costs as much where there's nothing to see.
 */
function layOver(ctx: CanvasRenderingContext2D, r: GroundView, picture: Picture, { slimy, area }: NonNullable<typeof far>, copies: number[], mode: GlobalCompositeOperation, alpha: number) {
  if (alpha <= 0 || !area.w) return;
  const shown = copies.map((off) => ({ off, part: slimeOnScreen(r, slimy, off) }));
  if (shown.every((s) => !s.part)) return;
  ctx.save();
  ctx.globalCompositeOperation = mode;
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.imageSmoothingEnabled = true;
  // (The picture is soft already: 'high' looks the same and takes several times longer.)
  ctx.imageSmoothingQuality = 'low';
  const ts = CONFIG.map.tileSize;
  // (The whole picture is drawn, cut off outside a box, so it lines up the same however much of it shows.)
  const box = (off: number, a: Area) => {
    const from = r.toFrame(off + a.x * ts, a.y * ts);
    const to = r.toFrame(off + (a.x + a.w) * ts, (a.y + a.h) * ts);
    const x = Math.round(from.x);
    const y = Math.round(from.y);
    return [x, y, Math.round(to.x) - x, Math.round(to.y) - y] as const;
  };
  for (const { off, part } of shown) {
    if (!part) continue;
    ctx.save();
    ctx.beginPath();
    ctx.rect(...box(off, part));
    ctx.clip();
    // (Edges on whole pixels, so neighbouring copies meet with no gap.)
    ctx.drawImage(picture.canvas, area.x, area.y, area.w, area.h, ...box(off, area));
    ctx.restore();
  }
  ctx.restore();
}

/** A block's tubes, sorted by thickness (in tiles, from the block's corner). Only where there's slime. */
function tubesOf(w: World, segs: Seg[], b: number): (Path2D | undefined)[] {
  const groups: (Path2D | undefined)[] = new Array(WIDTHS).fill(undefined);
  const owner = ownersOf(w).owner;
  const tx0 = (b % BLOCKS_X) * BLOCK;
  const ty0 = Math.floor(b / BLOCKS_X) * BLOCK;
  const most = CONFIG.slime.look.tubeWidth;
  for (const s of segs) {
    if (s.thread || blockOf(s) !== b) continue;
    const t = Math.max(0, Math.min(MAP_H - 1, Math.floor((s.y0 + s.y1) / 2))) * MAP_W + wrapX(Math.floor((s.x0 + s.x1) / 2));
    if (!w.slime[t] || w.tiles[t] || (owner[t] >= 0 && owner[t] !== s.owner)) continue;
    const path = (groups[Math.max(0, Math.min(WIDTHS - 1, Math.floor(((s.r * 2) / most) * WIDTHS)))] ??= new Path2D());
    const x = deltaX(tx0, s.x0);
    path.moveTo(x, s.y0 - ty0);
    path.lineTo(x + s.x1 - s.x0, s.y1 - ty0);
  }
  return groups;
}

/** How much of the finer branches shows (0 = only the trunks, 1 = all): it changes with the zoom, so they fade as it glides. */
function branchesShown(r: GroundView): number {
  const [none, all] = CONFIG.slime.far.branches;
  // Pixels per tile the way the zoom list counts them, whatever the screen.
  const step = 1 / 8;
  const px = (r.worldScale / r.worldScaleForStep(step)) * step * CONFIG.map.tileSize;
  const t = Math.max(0, Math.min(1, (px - none) / Math.max(0.01, all - none)));
  return t * t * (3 - 2 * t);
}

/**
 * How the stain is laid over the ground: the ground keeps its light and dark and takes the slime's
 * colour ('color'), then a little of the slime's own. Each as a share of slime.far.stain.
 */
const STAIN = { color: 1.3, overlay: 0.4, over: 0.35 };
/** How solid the stain is on an average tile (updateBlock: 0.62 where little flows, up to 1). */
const STAIN_USUAL = 0.8;

/** The slime on the globe, where a tile is one pixel: works out what a ground colour (0-255 each) looks like with slime on it, the same as zoomed out. */
export function slimeStain(): (r: number, g: number, b: number) => [number, number, number] {
  const cfg = CONFIG.slime.far;
  const s = rgbOf(cfg.stainColor);
  const vein = rgbOf(CONFIG.slime.look.vein);
  const share = (k: number) => Math.min(1, cfg.stain * k) * STAIN_USUAL;
  const [color, overlay, over] = [share(STAIN.color), share(STAIN.overlay), share(STAIN.over)];
  const light = (r: number, g: number, b: number) => 0.3 * r + 0.59 * g + 0.11 * b;
  const own = light(...s);
  return (r, g, b) => {
    // The slime's colour made as light as the ground here (kept within 0-255), as the canvas's 'color' does.
    const l = light(r, g, b);
    const c = s.map((v) => v + l - own);
    const low = Math.min(...c);
    const high = Math.max(...c);
    const ground = [r, g, b];
    return [0, 1, 2].map((n) => {
      let v = c[n];
      if (low < 0) v = l + ((v - l) * l) / (l - low);
      if (high > 255) v = l + ((v - l) * (255 - l)) / (high - l);
      v = ground[n] + (v - ground[n]) * color;
      const o = v <= 127.5 ? (2 * v * s[n]) / 255 : 255 - (2 * (255 - v) * (255 - s[n])) / 255;
      v += (o - v) * overlay;
      v += (s[n] - v) * over;
      return v + (vein[n] - v) * cfg.globe;
    }) as [number, number, number];
  };
}

/** Zoomed out: the slime's stain in the ground, and its tubes. `shown`: how much of it (0 to 1). */
export function drawSlimeFar(r: GroundView, w: World, copies: number[], shown: number) {
  const cfg = CONFIG.slime.far;
  const pictures = updateFar(w);
  const vs = veinsOf(w);
  usedTubes();
  tubeFrame++;
  const ts = CONFIG.map.tileSize;
  const px = ts * r.worldScale;
  const v = r.view;
  const branches = branchesShown(r);
  const most = CONFIG.slime.look.tubeWidth;
  // Each thickness: how wide a line, and how solid. Thinner than a pixel: a pixel wide, but fainter.
  const lines = Array.from({ length: WIDTHS }, (_, g) => {
    const width = ((g + 0.5) / WIDTHS) * most;
    const trunk = width < cfg.trunk ? 0 : Math.min(1, 0.35 + (width - cfg.trunk) / 0.08);
    return { width: Math.max(1 / px, width), alpha: (trunk + (1 - trunk) * branches) * Math.min(1, width * px) * shown };
  });
  r.drawRaw((ctx) => {
    layOver(ctx, r, pictures.stain, pictures, copies, 'color', cfg.stain * STAIN.color * shown);
    layOver(ctx, r, pictures.stain, pictures, copies, 'overlay', cfg.stain * STAIN.overlay * shown);
    layOver(ctx, r, pictures.stain, pictures, copies, 'source-over', cfg.stain * STAIN.over * shown);
    ctx.strokeStyle = CONFIG.slime.look.vein;
    // The blocks on screen, and those a tile past it (block columns not wrapped: the map's copies next door too).
    const bx0 = Math.floor((v.x / ts - 1) / BLOCK);
    const bx1 = Math.floor(((v.x + v.w) / ts + 1) / BLOCK);
    const by0 = Math.max(0, Math.floor((v.y / ts - 1) / BLOCK));
    const by1 = Math.min(BLOCKS_Y - 1, Math.floor(((v.y + v.h) / ts + 1) / BLOCK));
    for (let by = by0; by <= by1; by++)
      for (let bx = bx0; bx <= bx1; bx++) {
        const b = by * BLOCKS_X + wrapX(bx, BLOCKS_X);
        const segs = vs.byBlock.get(b);
        if (!segs) continue;
        let tubes = tubePaths.get(b);
        if (!tubes) tubePaths.set(b, (tubes = { groups: tubesOf(w, segs, b), used: 0 }));
        tubes.used = tubeFrame;
        const at = r.toFrame(bx * BLOCK * ts, by * BLOCK * ts);
        ctx.setTransform(px, 0, 0, px, at.x, at.y);
        tubes.groups.forEach((path, g) => {
          // (Too faint to see: not worth drawing.)
          if (!path || lines[g].alpha < 0.04) return;
          ctx.globalAlpha = lines[g].alpha;
          ctx.lineWidth = lines[g].width;
          // (Round ends can't be seen on lines this thin, and take longer.)
          ctx.lineCap = lines[g].width * px > 1.5 ? 'round' : 'butt';
          ctx.stroke(path);
        });
      }
  });
  if (tubePaths.size > TUBES_KEPT) for (const [b, t] of tubePaths) if (t.used !== tubeFrame) tubePaths.delete(b);
}

/** Zoomed out: a faint light along the slime's growing edge. Call after the night is drawn, so it shows in the dark. */
export function drawSlimeGlow(r: PixelRenderer, w: World, copies: number[], shown: number) {
  const { glow } = CONFIG.slime.far;
  if (glow <= 0) return;
  const pictures = updateFar(w);
  r.drawRaw((ctx) => layOver(ctx, r, pictures.edge, pictures, copies, 'screen', glow * shown));
}

// ---------- The edge pushing forward onto new tiles ----------
//
// The slime's outline is where "how much slime is here", blended between the tiles' middles,
// passes a half (see paintSlime). So a new tile whose amount rises smoothly from 0 to 1 makes
// that outline swell forward onto it, the way a pool of liquid spreads, joining up with
// whatever is beside it. The pictures leave new tiles out (and the band along the edge there);
// this draws what's different, a cell at a time: a tile-sized square between four tiles' middles.

/** A cell being drawn: its picture, and the outline's roughness at each of its pixels (it doesn't change). */
interface Cell {
  sprite: Sprite;
  ctx: CanvasRenderingContext2D;
  img: ImageData;
  out: Uint32Array;
  rough: Float32Array;
  used: number;
}
const cells = new Map<number, Cell>();
let cellFrame = 0;

function cellOf(cx: number, cy: number): Cell {
  const key = (cy + 1) * MAP_W + cx;
  let cell = cells.get(key);
  if (!cell) {
    const ts = CONFIG.map.tileSize;
    const canvas = document.createElement('canvas');
    canvas.width = ts;
    canvas.height = ts;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(ts, ts);
    const rough = new Float32Array(ts * ts);
    for (let y = 0; y < ts; y++) for (let x = 0; x < ts; x++) rough[y * ts + x] = edgeRoughness(wrapX(cx + 0.5 + (x + 0.5) / ts), cy + 0.5 + (y + 0.5) / ts);
    cell = { sprite: { frames: [{ image: canvas, sx: 0, sy: 0, w: ts, h: ts }], fps: 0, loop: true, anchorX: 0, anchorY: 0 }, ctx, img, out: new Uint32Array(img.data.buffer), rough, used: 0 };
    cells.set(key, cell);
  }
  cell.used = cellFrame;
  return cell;
}

/** How much slime a new tile counts as having (0 to 1), so that the edge moves at the pace of CONFIG.slime.spill. */
function amountOn(o: NonNullable<typeof owners>, w: World, i: number): number {
  const t = Math.min(1, Math.max(0, (w.time - o.grown[i]) / Math.max(0.01, CONFIG.slime.look.creepSeconds)));
  // How far the edge has got: from halfway between the two tiles' middles (0) to one tile on (1).
  const far = 1 - Math.pow(1 - t, CONFIG.slime.spill.ease);
  // The amount that puts the half-way point there (blending in a straight line from middle to middle).
  return far <= 0.5 ? 1 - 0.5 / (0.5 + far) : 0.5 / (1.5 - far);
}

/** Whether the last frame had a moving edge on screen, and tubes that surges run along. */
let spillsShown = false;
let surgesShown = false;

/** Changes while an edge on screen is moving (so the frame is drawn again for each step). */
export function slimeSpillSignature(w: World): number {
  // (Keeps noting when tiles grow, however long it is until the next frame is drawn.)
  ownersOf(w);
  return spillsShown ? Math.floor(w.time * CONFIG.slime.spill.fps) : 0;
}

/** Close up: the slime's edge pushing forward onto the tiles it has just grown onto (each copy of the map on screen). */
export function drawSlimeSpills(r: PixelRenderer, w: World, copies: number[]) {
  const o = ownersOf(w);
  // Ones that are done stay up until the pictures show them (made again over the next frame or so).
  const now = performance.now();
  o.settling = o.settling.filter((s) => now - s.at < 3000 && w.slime[s.i] && chunkWaiting(s.i % MAP_W, Math.floor(s.i / MAP_W)));
  cellFrame++;
  spillsShown = false;
  if (o.young.length || o.settling.length) {
    const ts = CONFIG.map.tileSize;
    const v = r.view;
    const amounts = new Map<number, number>();
    for (const i of o.young) amounts.set(i, amountOn(o, w, i));
    for (const s of o.settling) amounts.set(s.i, 1);
    const seen = new Set<number>();
    for (const i of amounts.keys()) {
      const tx = i % MAP_W;
      const ty = Math.floor(i / MAP_W);
      // The four cells it's a corner of (each once, however many new tiles share it).
      for (let cy = ty - 1; cy <= ty; cy++)
        for (let cx = tx - 1; cx <= tx; cx++) {
          const x = wrapX(cx);
          const key = (cy + 1) * MAP_W + x;
          if (seen.has(key)) continue;
          seen.add(key);
          const at = copies.map((off) => (x + 0.5) * ts + off).concat(x === MAP_W - 1 ? copies.map((off) => off - ts / 2) : []);
          const y = (cy + 0.5) * ts;
          const shown = at.filter((px) => px + ts >= v.x && px <= v.x + v.w && y + ts >= v.y && y <= v.y + v.h);
          if (!shown.length) continue;
          spillsShown = true;
          const cell = cellOf(x, cy);
          paintCell(cell, w, x, cy, amounts);
          for (const px of shown) r.drawSprite(cell.sprite, px, y);
        }
    }
  }
  for (const [key, cell] of cells) if (cell.used !== cellFrame) cells.delete(key);
}

/** Paints what the moving edge changes in a cell: the band along it, and the slime behind it that the pictures don't have yet. */
function paintCell(cell: Cell, w: World, cx: number, cy: number, amounts: Map<number, number>) {
  const ts = CONFIG.map.tileSize;
  const look = CONFIG.slime.look;
  const band = pack(rgbOf(look.band), 1);
  const fill = pack(rgbOf(look.fill), look.fillAlpha);
  // Its four corners (the tiles' middles): slime now, slime in the pictures, and where it could still grow.
  const has = [0, 0, 0, 0];
  const had = [0, 0, 0, 0];
  const open = [0, 0, 0, 0];
  for (let k = 0; k < 4; k++) {
    const tx = wrapX(cx + (k & 1));
    const ty = cy + (k >> 1);
    if (ty < 0 || ty >= MAP_H) continue;
    const t = ty * MAP_W + tx;
    const amount = amounts.get(t);
    if (w.slime[t] && !w.tiles[t]) {
      has[k] = amount ?? 1;
      had[k] = amount === undefined ? 1 : 0;
      open[k] = 1 - has[k];
    } else if (!w.tiles[t] && !isObstacle(w.terrain[t])) open[k] = 1;
  }
  const at = (a: number[], u: number, v: number) => {
    const top = a[0] + (a[1] - a[0]) * u;
    const bottom = a[2] + (a[3] - a[2]) * u;
    return top + (bottom - top) * v;
  };
  const { out, rough } = cell;
  out.fill(0);
  for (let y = 0; y < ts; y++) {
    const v = (y + 0.5) / ts;
    for (let x = 0; x < ts; x++) {
      const u = (x + 0.5) / ts;
      const k = y * ts + x;
      const c = at(has, u, v);
      if (c <= 0 || (c < 1 && c + rough[k] < 0.5)) continue;
      if (at(open, u, v) > 0.5 - look.bandDepth) {
        out[k] = band;
        continue;
      }
      // Behind the band: only where the pictures have no slime yet.
      const before = at(had, u, v);
      if (before >= 1 || (before > 0 && before + rough[k] >= 0.5)) continue;
      out[k] = fill;
    }
  }
  cell.ctx.putImageData(cell.img, 0, 0);
}

// ---------- Surges along the tubes ----------

/** Real seconds, for the surges (they keep their own beat, whatever the game's speed). */
const surgeClock = () => performance.now() / 1000;

/** Changes when the surges have moved (close up only; 0 when no tubes they run along are on screen). */
export function slimeSurgeSignature(tilePx: number): number {
  const cfg = CONFIG.slime.surge;
  if (cfg.fps <= 0 || tilePx <= 16 || !surgesShown) return 0;
  return Math.floor(surgeClock() * cfg.fps);
}

/**
 * Close up: surges of fluid running out along the tubes from each vent (CONFIG.slime.surge),
 * a brighter, fatter bulge of tube, drawn over the pictures each frame.
 */
export function drawSlimeSurges(r: PixelRenderer, w: World) {
  const cfg = CONFIG.slime.surge;
  const vs = veins;
  surgesShown = false;
  if (cfg.fps <= 0 || !vs || cfg.every <= 0 || cfg.length <= 0) return;
  const ts = CONFIG.map.tileSize;
  const v = r.view;
  const now = Math.floor(surgeClock() * cfg.fps) / cfg.fps;
  const run = now * cfg.speed;
  const tilePx = ts * r.worldScale;
  // The blocks on screen (block columns not wrapped: the map's copies next door too).
  const bx0 = Math.floor(v.x / ts / BLOCK) - 1;
  const bx1 = Math.floor((v.x + v.w) / ts / BLOCK) + 1;
  const by0 = Math.max(0, Math.floor(v.y / ts / BLOCK) - 1);
  const by1 = Math.min(BLOCKS_Y - 1, Math.floor((v.y + v.h) / ts / BLOCK) + 1);
  const minR = cfg.minWidth / 2;
  r.drawRaw((ctx) => {
    ctx.strokeStyle = cfg.color;
    ctx.lineCap = 'round';
    for (let bx = bx0; bx <= bx1; bx++) {
      const wrapped = wrapX(bx, BLOCKS_X);
      // Tiles to add to a piece's x so it's drawn in this copy of the map.
      const copy = (bx - wrapped) * BLOCK;
      for (let by = by0; by <= by1; by++) {
        const list = vs.byBlock.get(by * BLOCKS_X + wrapped);
        if (!list) continue;
        for (const s of list) {
          if (s.owner < 0 || s.r < minR || s.d < 0) continue;
          // (Only from the block its start is in, so each piece is drawn once.)
          const sx = Math.floor(s.x0);
          if (Math.floor(wrapX(sx) / BLOCK) !== wrapped || Math.floor(Math.max(0, Math.min(MAP_H - 1, s.y0)) / BLOCK) !== by) continue;
          // (Not over a tile the laser has just cleared: the tubes catch up later.)
          if (!w.slime[Math.max(0, Math.min(MAP_H - 1, Math.floor(s.y0))) * MAP_W + wrapX(sx)]) continue;
          // (On screen, whether or not a surge is passing just now; the margin is for its thickness.)
          const tx = s.x0 + copy + wrapX(sx) - sx;
          if ((tx + 2) * ts >= v.x && (tx - 2) * ts <= v.x + v.w && (s.y0 + 2) * ts >= v.y && (s.y0 - 2) * ts <= v.y + v.h) surgesShown = true;
          else continue;
          const phase = ((((s.d - run) % cfg.every) + cfg.every) % cfg.every) / cfg.length;
          if (phase >= 1) continue;
          const bump = Math.sin(Math.PI * phase);
          if (bump < 0.05) continue;
          const shift = copy + wrapX(sx) - sx;
          const a = r.toFrame((s.x0 + shift) * ts, s.y0 * ts);
          const b = r.toFrame((s.x1 + shift) * ts, s.y1 * ts);
          ctx.globalAlpha = cfg.strength * bump;
          ctx.lineWidth = Math.max(1, 2 * s.r * (1 + cfg.bulge * bump) * tilePx);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }
  });
}

/** The branch or thread settings changed (Look settings → Slime): the tubes are worked out and painted again. */
export function slimeLookChanged(w: World) {
  veins = null;
  far = null;
  forgetCells();
  const tiles: number[] = [];
  for (let i = 0; i < w.slime.length; i++) if (w.slime[i]) tiles.push(i);
  markSlimeChunks(tiles);
  w.version++;
}
