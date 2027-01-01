// Wires along the ground joining the field station's buildings into one network: each building is
// joined to its nearest neighbour within build range (the larger of the two buildings' ranges), the shortest way that joins them all
// (a "minimum spanning tree"), in gentle S curves from centre to centre.
//
// Close up, wires that stay put are painted into the map pictures under the buildings (terrainRender.ts
// keeps those), so they cost nothing per frame. Zoomed out, they're drawn over the simple land. A wire
// fading out (a building lost) is drawn every frame, until it's gone. Between buildings with no route to the Command
// Center (connection.ts) they're red.

import type { PixelRenderer } from '../engine/renderer';
import { CONFIG } from './config';
import { linked } from './connection';
import { blockAt, farChanged, type GroundView } from './farCells';
import { MAP_W, deltaX, tileIndex } from './grid';
import { defOf, buildRadius, type Building, type World } from './world';

interface Wire {
  /** The two ends: tile positions of the buildings' middles (b's x is moved the short way round, so it can be past the map's edge). */
  ax: number;
  ay: number;
  bx: number;
  by: number;
  /** Which way, and how much, the S bends (from the two buildings, so it's the same every time). */
  bend: number;
  /** No route to the Command Center. */
  cut: boolean;
  key: string;
}

let net: { signature: string; wires: Wire[] } | null = null;
/** Wires fading out, and when they started to (performance.now()). */
let fading: { wire: Wire; since: number }[] = [];

/** The middle of a building, in tiles. */
function middle(b: Building) {
  const def = defOf(b.type);
  return { x: b.tx + def.tilesWide / 2, y: b.ty + def.tilesHigh / 2 };
}

/** A repeatable number from -1 to 1 for a pair of tiles. */
function hash(a: number, b: number) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b ^ 0xc2b2ae35, 0x27d4eb2f);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return ((h >>> 0) / 4294967295) * 2 - 1;
}

/** Joins the buildings: always the shortest wire from what's joined so far to a building not yet joined, within range. */
function connect(w: World): Wire[] {
  const bs = w.buildings;
  const n = bs.length;
  const range = bs.map((b) => buildRadius(w, b));
  const joined = new Uint8Array(n);
  const best = new Float64Array(n).fill(Infinity);
  const from = new Int32Array(n).fill(-1);
  const wires: Wire[] = [];
  const near = (i: number, j: number) => linked(bs[i], range[i], bs[j], range[j]);
  const length = (i: number, j: number) => {
    const a = middle(bs[i]);
    const b = middle(bs[j]);
    return Math.hypot(deltaX(a.x, b.x), b.y - a.y);
  };
  // Each group of buildings in reach of each other gets its own network (a lost building can split one).
  for (let start = 0; start < n; start++) {
    if (joined[start]) continue;
    best[start] = 0;
    for (;;) {
      let i = -1;
      for (let k = 0; k < n; k++) if (!joined[k] && best[k] < Infinity && (i < 0 || best[k] < best[i])) i = k;
      if (i < 0) break;
      joined[i] = 1;
      if (from[i] >= 0) {
        const a = middle(bs[from[i]]);
        const b = middle(bs[i]);
        const ia = tileIndex(bs[from[i]].tx, bs[from[i]].ty);
        const ib = tileIndex(bs[i].tx, bs[i].ty);
        const cut = [bs[from[i]], bs[i]].some((x) => x.cutOff !== undefined);
        wires.push({ cut, ax: a.x, ay: a.y, bx: a.x + deltaX(a.x, b.x), by: b.y, bend: hash(Math.min(ia, ib), Math.max(ia, ib)), key: `${Math.min(ia, ib)}-${Math.max(ia, ib)}${cut ? ' cut' : ''}` });
      }
      for (let k = 0; k < n; k++) {
        if (joined[k] || !near(i, k)) continue;
        const d = length(i, k);
        if (d < best[k]) {
          best[k] = d;
          from[k] = i;
        }
      }
    }
  }
  return wires;
}

/** Marks the map pictures under a wire as needing painting again. */
function touchWire(w: World, wire: Wire) {
  for (const t of [0, 0.5, 1]) {
    const i = tileIndex(Math.floor(wire.ax + (wire.bx - wire.ax) * t), Math.floor(wire.ay + (wire.by - wire.ay) * t));
    if (i >= 0) w.changed.push(i);
  }
  // (Zoomed out: every block along it.)
  const steps = Math.ceil(Math.hypot(wire.bx - wire.ax, wire.by - wire.ay)) + 1;
  farChanged(Array.from({ length: steps + 1 }, (_, k) => blockAt(wire.ax + ((wire.bx - wire.ax) * k) / steps, wire.ay + ((wire.by - wire.ay) * k) / steps)));
  w.version++;
}

/**
 * The network, worked out again when a building is added, lost or moved. Wires that are gone
 * start fading out. Call once a frame, before the map is drawn.
 */
export function updateWires(w: World) {
  const signature = w.buildings.map((b) => `${b.tx},${b.ty},${buildRadius(w, b)}${b.cutOff === undefined ? '' : ' cut'}`).join(';');
  if (net?.signature === signature) return;
  const wires = connect(w);
  const before = new Map((net?.wires ?? []).map((x) => [x.key, x]));
  const now = new Set(wires.map((x) => x.key));
  for (const [key, old] of before)
    if (!now.has(key)) {
      fading.push({ wire: old, since: performance.now() });
      touchWire(w, old);
    }
  for (const x of wires) if (!before.has(x.key)) touchWire(w, x);
  net = { signature, wires };
}

/** Traces a wire's S curve, in pixels: (x, y) of tile (0, 0) is at (ox, oy), p pixels per tile. */
function trace(ctx: CanvasRenderingContext2D, wire: Wire, ox: number, oy: number, p: number) {
  const ax = ox + wire.ax * p;
  const ay = oy + wire.ay * p;
  const bx = ox + wire.bx * p;
  const by = oy + wire.by * p;
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  // Bent one way for the first third and the other way for the last: an S.
  const side = CONFIG.wires.curve * len * (0.5 + Math.abs(wire.bend) / 2) * Math.sign(wire.bend || 1);
  const nx = (-dy / len) * side;
  const ny = (dx / len) * side;
  ctx.moveTo(ax, ay);
  ctx.bezierCurveTo(ax + dx / 3 + nx, ay + dy / 3 + ny, ax + (dx * 2) / 3 - nx, ay + (dy * 2) / 3 - ny, bx, by);
}

/** Draws the traced wires. `shown`: 1 = as solid as the settings say, 0 = gone. */
function stroke(ctx: CanvasRenderingContext2D, p: number, shown: number, cut: boolean) {
  const cfg = CONFIG.wires;
  ctx.globalAlpha = (cut ? cfg.cutAlpha : cfg.alpha) * shown;
  ctx.strokeStyle = cut ? cfg.cutColor : cfg.color;
  ctx.lineWidth = Math.max(1, ((cut ? cfg.cutWidth : cfg.width) * p) / CONFIG.map.tileSize);
  ctx.lineCap = 'round';
  ctx.stroke();
}

/**
 * Paints the wires on a chunk of tiles (tx0, ty0) to +size into its picture, at p pixels per
 * tile (render.ts calls this when terrainRender.ts makes a chunk).
 */
export function paintWires(ctx: CanvasRenderingContext2D, tx0: number, ty0: number, size: number, p: number) {
  if (!net?.wires.length) return;
  const { wires } = net;
  ctx.save();
  for (const cut of [false, true]) paintSome(ctx, wires.filter((x) => x.cut === cut), cut, tx0, ty0, size, p);
  ctx.restore();
}

function paintSome(ctx: CanvasRenderingContext2D, wires: Wire[], cut: boolean, tx0: number, ty0: number, size: number, p: number) {
  ctx.beginPath();
  let any = false;
  for (const wire of wires) {
    const x0 = Math.min(wire.ax, wire.bx) - 1;
    const x1 = Math.max(wire.ax, wire.bx) + 1;
    const y0 = Math.min(wire.ay, wire.by) - 1;
    const y1 = Math.max(wire.ay, wire.by) + 1;
    if (y1 < ty0 || y0 > ty0 + size) continue;
    // (Near the seam a wire can show on this chunk from the other side of the map.)
    for (const off of [0, MAP_W, -MAP_W]) {
      if (x1 + off < tx0 || x0 + off > tx0 + size) continue;
      trace(ctx, wire, (off - tx0) * p, -ty0 * p, p);
      any = true;
    }
  }
  if (any) stroke(ctx, p, 1, cut);
}

/** Zoomed out: the wires over the simple land. `shown`: how much of that land shows (0 to 1). */
export function drawWires(r: GroundView, copies: number[], shown: number) {
  if (!net?.wires.length || shown <= 0) return;
  const { wires } = net;
  const p = CONFIG.map.tileSize * r.worldScale;
  r.drawRaw((ctx) => {
    for (const cut of [false, true]) {
      if (!wires.some((x) => x.cut === cut)) continue;
      ctx.beginPath();
      for (const off of copies) {
        const o = r.toFrame(off, 0);
        for (const wire of wires) if (wire.cut === cut) trace(ctx, wire, o.x, o.y, p);
      }
      stroke(ctx, p, shown, cut);
    }
  });
}

/** Wires fading out: drawn every frame over the map, until they're gone. */
export function drawFadingWires(r: PixelRenderer, copies: number[]) {
  if (!fading.length) return;
  const now = performance.now();
  const seconds = Math.max(0.01, CONFIG.wires.fadeSeconds) * 1000;
  fading = fading.filter((f) => now - f.since < seconds);
  if (!fading.length) return;
  const ts = CONFIG.map.tileSize;
  const ws = r.worldScale;
  const p = ts * ws;
  r.drawRaw((ctx) => {
    for (const f of fading) {
      ctx.beginPath();
      for (const off of copies) {
        const o = r.toFrame(off, 0);
        trace(ctx, f.wire, o.x, o.y, p);
      }
      stroke(ctx, p, 1 - (now - f.since) / seconds, f.wire.cut);
    }
  });
}

/** Changes while wires are fading (so the frame is drawn again). */
export function wireSignature(): string {
  return fading.length ? String(Math.floor(performance.now() / 33)) : '';
}

/** Forgets the network (a new planet or a loaded game): worked out again from the buildings. */
export function forgetWires() {
  net = null;
  fading = [];
}
