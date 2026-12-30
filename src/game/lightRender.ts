// The lights painted in the Salvagers' and their drones' pictures: which are on, and keeping them bright at night, by
// drawing them again over the darkness (only ever brightening it: the dim pixels round a light would show as dark spots).
// Which pixels they are is found by comparing two pictures of the same thing (lights on and off), so new art needs
// nothing here. Each is found once and kept; none are drawn in daylight.

import type { Assets, Sprite } from '../engine/assets';
import type { PixelRenderer } from '../engine/renderer';
import { CONFIG } from './config';
import { MAP_W, wrapX } from './grid';
import { daylight } from './sun';
import { droneLights } from './droneRender';
import { defOf, defending, working, type Building, type World } from './world';

/** Each Salvager's mode, and when it last had something to do (World.time). */
const lastBusy = new WeakMap<Building, { defends: boolean; at: number }>();

/** Whether a Salvager has something to do: a drone out, a wreck to strip and room for the metal, or slime to burn. */
function busy(w: World, b: Building, defends: boolean): boolean {
  if (b.drones?.some((d) => d.phase !== 'home')) return true;
  // (Not known yet: it's looked for once a drone is home.)
  return defends ? w.cache.defending.get(b)?.any !== false : w.cache.salvaging.has(b);
}

/** The lights a Salvager shows: its mode's, or none while it doesn't work or has had nothing to do for a while (drones.lightsOffAfter). */
export function modeLights(w: World, b: Building): 'salvage' | 'defend' | null {
  if (!working(b)) return null;
  const defends = defending(w, b);
  const last = lastBusy.get(b);
  // (Just switched: they come on, to show the new mode. A time in the future: another game was loaded.)
  if (!last || last.defends !== defends || last.at > w.time || busy(w, b, defends)) lastBusy.set(b, { defends, at: w.time });
  else if (w.time - last.at >= CONFIG.drones.lightsOffAfter) return null;
  return defends ? 'defend' : 'salvage';
}

const kept = new WeakMap<Sprite, Sprite>();

/** Only the pixels of `lit` that differ from `other` by at least lights.painted.differs. */
function lightsIn(lit: Sprite, other: Sprite): Sprite {
  let lights = kept.get(lit);
  if (lights) return lights;
  const { w, h } = lit.frames[0];
  const read = (s: Sprite) => {
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    ctx.canvas.width = w;
    ctx.canvas.height = h;
    const f = s.frames[0];
    ctx.drawImage(f.image, f.sx, f.sy, w, h, 0, 0, w, h);
    return { ctx, img: ctx.getImageData(0, 0, w, h) };
  };
  const { ctx, img } = read(lit);
  const base = read(other).img.data;
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const change = Math.max(Math.abs(d[i] - base[i]), Math.abs(d[i + 1] - base[i + 1]), Math.abs(d[i + 2] - base[i + 2]));
    if (change < CONFIG.lights.painted.differs) d[i + 3] = 0;
  }
  ctx.putImageData(img, 0, 0);
  lights = { frames: [{ image: ctx.canvas, sx: 0, sy: 0, w, h }], fps: 0, loop: true, anchorX: lit.anchorX, anchorY: lit.anchorY };
  kept.set(lit, lights);
  return lights;
}

/** Draws them over the night, coming on as it gets dark. (After drawNight.) */
export function drawPaintedLights(r: PixelRenderer, assets: Assets, w: World, onScreen: { b: Building; off: number }[]) {
  const ts = CONFIG.map.tileSize;
  const { onFrom, fade } = CONFIG.lights.painted;
  /** How far on they are at a column of the map (0: daylight). */
  const onAt = (tx: number) => Math.min(1, Math.max(0, (onFrom - daylight(w.dayPhase, wrapX(tx))) / fade));
  r.brightening(() => {
    for (const { b, off } of onScreen) {
      const def = defOf(b.type);
      if (!def.modeSprites) continue;
      const on = onAt(b.tx + def.tilesWide / 2);
      const mode = on > 0 && modeLights(w, b);
      if (!mode) continue;
      const lights = lightsIn(assets.get(def.modeSprites[mode]), assets.get(def.sprite));
      r.drawSprite(lights, (b.tx + def.tilesWide / 2) * ts + off, (b.ty + def.tilesHigh / 2) * ts, 0, 0, on);
    }
    const salvage = assets.get('fx.drone');
    const defend = assets.get('fx.drone.defend');
    for (const d of droneLights()) {
      const on = onAt((d.x / ts) % MAP_W);
      if (on > 0) r.drawSprite(d.defends ? lightsIn(defend, salvage) : lightsIn(salvage, defend), d.x, d.y, 0, 0, on);
    }
  });
}
