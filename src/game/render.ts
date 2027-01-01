// Draws the world. Art is asked for by manifest name, never by file.

import type { Assets, Sprite } from '../engine/assets';
import type { PixelRenderer } from '../engine/renderer';
import { CONFIG, type BuildingType } from './config';
import { MAP_H, MAP_W, copiesInView, deltaX, tileIndex, wrapX } from './grid';
import { noonX } from './sun';
import { isWater } from './terrain';
import type { ShipView } from './shipRender';
import { drawGlobe, drawMorph, noteFrame, type MorphView, type SkyAngles } from './globeRender';
import { drawNight } from './nightRender';
import { shadowsOnGround, shadowsOnBuildings, sunOnBuildings, sunlightShows, type Placed } from './buildingLight';
import { CHUNK, drawTerrain, markChanged, planetPixels } from './terrainRender';
import { drawFadingWires, drawWires, paintWires, updateWires } from './wireRender';
import { thermalPicture } from './thermal';
import { mostTiers } from './recovery';
import { drawPaintedLights, modeLights } from './lightRender';
import { canPlace, climateNow, climateRadius, climateWorks, commandOf, defOf, buildRadius, droneRange, maxHp, projectProgress, salvageInRange, salvageSize, tilesApart, working, type Building, type Salvage, type World } from './world';
import { drawSlimeFar, drawSlimeGlow, farSlimeShown, prepareSlimeFar, drawSlimeSpills, drawSlimeSurges, paintSlime, slimeFront } from './slimeRender';
import { overgrowthSprite } from './overgrowth';
import { drawSteam, type SteamSource } from './steamRender';
import { drawRain } from './rainRender';
import { drawFlatHaze } from './haze';
import { drawLaser } from './laserRender';
import { drawSiphonBeams, drawSiphonSteam } from './siphonRender';
import { drawDrones } from './droneRender';
import { drawWreck, drawWreckShadows, drawWrecksFar } from './wreckRender';

/** How far past the map's seam things still reach onto the screen: the longest shadow (game pixels). */
const SEAM = Math.max(CONFIG.map.tileSize * 2, ...Object.values(CONFIG.buildings).map((d) => (('light' in d && d.light?.height) || 0) * CONFIG.sunlight.maxLength));

/** What the player is pointing at or has chosen (Game.ts works this out). */
export interface Pointer {
  /** The tile under the mouse, or null when it's off the map or over a menu. */
  hover: { tx: number; ty: number } | null;
  /** The building kind being placed, if any. */
  placing: BuildingType | null;
  /** Whether it can go on the hovered tile now. */
  placeOk: boolean;
  selected: Building | null;
  /** A wreck or ruin chosen (to see how much metal it has left). */
  selectedSalvage: Salvage | null;
}

const COLORS = {
  placeOk: '#7dff8a',
  placeBad: '#ff6060',
  hover: '#ffffff',
  selected: '#ffd24a',
  tierPip: '#40e8ff',
  topTierPip: '#ffa030',
  hpBack: '#202030',
  hpGood: '#7dff8a',
  hpLow: '#ff6060',
  /** The construction timer drawn over a building being built. */
  building: '#40e8ff',
  /** The bar over a wreck or ruin showing the metal left. */
  metal: '#c8d0dc',
  /** Wrecks and ruins a Salvager being placed would reach. */
  inRange: '#c8d0dc',
};
/** How solid the construction timer is (0.25 = mostly see-through). */
const BUILDING_ALPHA = 0.25;
/** The construction timer's look, for the same clock elsewhere (the orbiter's window). */
export const BUILD_CLOCK = { color: COLORS.building, alpha: BUILDING_ALPHA };

/** What drawWorld did. */
export interface WorldDrawn {
  /** Something is still being made (map pictures): draw again next frame even if nothing changed. */
  unfinished: boolean;
}

/** Art with more than one frame that changes over time: drawn every frame, never kept in a picture. */
export const isAnimated = (s: Sprite) => s.frames.length > 1 && s.fps > 0;

/**
 * Draws a frame. `globe`: the furthest zoom, the planet seen from space (globeRender.ts),
 * turned so the column at `camX` faces you and tipped toward you by `tilt` (radians).
 */
/** `morph`: partway between the flat map and the globe (see drawMorph), drawn over the flat map. */
export function drawWorld(r: PixelRenderer, assets: Assets, w: World, p: Pointer, frameDt: number, globe: { camX: number; tilt: number; sky: SkyAngles; ship: ShipView | null } | null, morph?: MorphView): WorldDrawn {
  const ts = CONFIG.map.tileSize;
  noteFrame();
  r.begin(frameDt);
  // (When it covers the flat map, the map isn't drawn under it.)
  if (morph && morph.alpha >= 1) {
    markChanged(w);
    drawMorph(r, assets, w, morph);
    r.end();
    return { unfinished: true };
  }
  if (globe) {
    // (The map pictures aren't drawn, but they still need to hear what changed.)
    markChanged(w);
    drawGlobe(r, assets, w, globe.camX, globe.tilt, globe.sky, globe.ship);
    r.end();
    return { unfinished: !planetPixels(assets, w) };
  }
  // Slime tiles that have finished filling in go into the pictures (slimeRender.ts), and so do changes to the wires.
  slimeFront(w);
  updateWires(w);
  // Close up, the terrain pictures already have the buildings and slime painted in
  // (terrainRender.ts); only things that move or count down are drawn here each frame.
  const tilePx = ts * r.worldScale;
  /** Too small, zoomed far out, for wires and lights to be seen. */
  const small = tilePx <= 4;
  // Zoomed out, the slime is a stain in the ground with its tubes as lines (slimeRender.ts).
  const slimeFar = farSlimeShown(r);
  if (slimeFar > 0) prepareSlimeFar(w);
  const drawn = drawTerrain(
    r,
    assets,
    w,
    (ctx, tx0, ty0, px) => paintObjects(ctx, w, tx0, ty0, px),
    (to, at) => {
      if (!small) drawWires(to, at, 1);
      drawSlimeFar(to, w, at, 1);
    },
  );

  // Only draw what is on screen (the map is big). The map wraps left-right, so near the seam
  // things are drawn again on the copy of the map next door (each copy is an x offset).
  const v = r.view;
  const copies = copiesInView(v.x, v.w, SEAM);
  // (When only the simple land shows, they're on it already.)
  if (drawn.far < 1) {
    if (!small) drawWires(r, copies, drawn.far);
    if (slimeFar > 0) drawSlimeFar(r, w, copies, slimeFar);
  }
  if (slimeFar === 0) {
    // Close up: tiles the slime has just grown onto, spilling in; surges along its tubes.
    drawSlimeSpills(r, w, copies);
    drawSlimeSurges(r, w);
  }
  drawWater(r, assets, w, copies);
  if (!small) drawFadingWires(r, copies);
  const vent = assets.get('slime.vent');
  for (const off of copies) for (const vt of w.vents) if (!vt.sealed) r.drawSprite(vent, vt.tx * ts + ts / 2 + off, vt.ty * ts + ts / 2, 0, w.time);
  // One being sealed: how far along it is.
  if (!small)
    for (const vt of w.vents) {
      if (!vt.hits || vt.sealed) continue;
      const long = Math.round(ts * 0.75);
      const done = Math.max(1, Math.round((long * vt.hits) / CONFIG.resonance.sealShots));
      for (const off of copies) {
        const x = Math.round(vt.tx * ts + (ts - long) / 2 + off);
        r.fillRect(x - 1, vt.ty * ts + ts, long + 2, 4, '#10141c', 0.8);
        r.fillRect(x, vt.ty * ts + ts + 1, done, 2, CONFIG.orbiter.laser.colors[1]);
      }
    }
  // Geothermal vents (a building on one covers it; slime over one shows it faintly), and what steams.
  const geoAwake = assets.get('geo.vent');
  const geoDormant = assets.get('geo.vent.dormant');
  const steaming: SteamSource[] = [];
  for (const h of w.heatVents) {
    const i = h.ty * MAP_W + h.tx;
    const on = w.tiles[i];
    if (!on) for (const off of copies) r.drawSprite(h.awake ? geoAwake : geoDormant, h.tx * ts + ts / 2 + off, h.ty * ts + ts / 2, 0, w.time, w.slime[i] ? 0.4 : 1);
    if (h.awake) steaming.push({ tx: h.tx, ty: h.ty, rate: on?.type === 'geo' && on.buildLeft <= 0 ? 1.5 : on ? 0 : w.slime[i] ? 0.5 : 1 });
  }
  // Wrecks and ruins (turned as they lie, with short shadows: wreckRender.ts), with a bar for
  // the metal left once Salvagers have started on them.
  const wrecksShown: { s: Salvage; off: number }[] = [];
  for (const s of w.salvage) {
    const size = salvageSize(s);
    const sw = size.w * ts;
    const sh = size.h * ts;
    const y = s.ty * ts;
    // (Turned, a wreck can stick out of its tiles a little: a tile's margin.)
    for (const off of copies) {
      const x = s.tx * ts + off;
      if (x + sw + ts < v.x || y + sh + ts < v.y || x - ts > v.x + v.w || y - ts > v.y + v.h) continue;
      wrecksShown.push({ s, off });
    }
  }
  if (drawn.far < 1) {
    if (sunlightShows(r)) drawWreckShadows(r, assets, w, wrecksShown);
    for (const { s, off } of wrecksShown) drawWreck(r, assets, w, s, off);
  }
  // Zoomed out they're simpler, like the land.
  if (drawn.far > 0) drawWrecksFar(r, assets, wrecksShown, drawn.far);
  for (const { s, off } of wrecksShown) {
    const size = salvageSize(s);
    const sw = size.w * ts;
    const y = s.ty * ts;
    const x = s.tx * ts + off;
    if (s.metal < s.full) {
      r.fillRect(x + 1, y + 1, sw - 2, 2, COLORS.hpBack);
      r.fillRect(x + 1, y + 1, (sw - 2) * (s.metal / s.full), 2, COLORS.metal);
    }
  }
  // Placing a building: the tiles round the pointer tinted green where it can go, red where it can't.
  if (p.placing && p.hover) drawPlacingHint(r, w, p.placing, p.hover, copies);
  // Buildings: their shadows on the ground first, then the buildings, then shadows falling on
  // buildings, and the sun's highlights and glints on them (buildingLight.ts).
  const onScreen = buildingsOnScreen(r, w, copies);
  const lit = sunlightShows(r);
  const casts = lit ? shadowsOnGround(r, assets, w, onScreen) : [];
  for (const { b, off } of onScreen) {
    const def = defOf(b.type);
    const bw = def.tilesWide * ts;
    const bh = def.tilesHigh * ts;
    const x = b.tx * ts + off;
    const y = b.ty * ts;
    if (x + bw < v.x || y + bh < v.y || x > v.x + v.w || y > v.y + v.h) continue;
    // (Switched off for want of upkeep or a route to the Command Center: dimmed. For upkeep, a red dot in its top-right corner; cut off has a mark of its own, drawn over the night below.)
    const doing = climateNow(b);
    // (A Salvager's lights: its mode, while it has something to do.)
    const mode = def.modeSprites && modeLights(w, b);
    const usual = mode ? def.modeSprites![mode] : def.sprite;
    const picture = doing === 'off' ? def.climate!.offSprite : doing === 'cool' ? def.climate!.coolSprite : usual;
    const dark = b.unpaid || b.cutOff === 0;
    r.drawSprite(assets.get(picture), x + bw / 2, y + bh / 2, 0, w.time, dark ? 0.55 : 1);
    if (dark && b.cutOff === undefined) r.fillRect(x + bw - 6, y + 3, 3, 3, COLORS.hpLow);
    // The labs' projects: each has a line of its own in the picture, the same in every lab.
    if (def.progressBars && w.research.length && b.type === 'lab' && working(b)) {
      const sprite = assets.get(def.sprite);
      const left = x + bw / 2 - sprite.anchorX;
      const top = y + bh / 2 - sprite.anchorY;
      for (const p of w.research) {
        const bar = def.progressBars[p.line];
        if (!bar) continue;
        const [bx, by, pw, ph] = bar;
        const fill = Math.round(projectProgress(p) * pw);
        if (fill > 0) r.fillRect(left + bx, top + by, fill, ph, def.progressColor ?? '#5aff6a');
      }
    }
  }
  if (lit) {
    shadowsOnBuildings(r, assets, w, casts);
    sunOnBuildings(r, assets, w, onScreen);
  }
  // Overgrown buildings: slime creeping over them (and over any shadow on them): overgrowth.ts.
  for (const { b, off } of onScreen) {
    if (b.status === 'ok') continue;
    const def = defOf(b.type);
    r.drawSprite(overgrowthSprite(w, b), b.tx * ts + off + (def.tilesWide * ts) / 2, b.ty * ts + (def.tilesHigh * ts) / 2, 0, w.time);
  }

  // Salvage drones and their sparks, over the buildings (too small to see when zoomed far out).
  drawDrones(r, assets, w, copies, tilePx >= CONFIG.drones.minTilePx);

  // Steam, over the buildings (too small to see when zoomed far out).
  drawSteam(r, w, copies, tilePx >= 4 ? steaming : []);
  drawSiphonSteam(r, w, onScreen, small);

  // Rainstorms, over everything on the ground.
  drawRain(r, w, copies);

  // The haze of polluted air (not over Thermal View, which has to be read).
  if (!thermalPicture()) drawFlatHaze(r, w, copies);

  // Night on the dark side, with the field station's lights (too small to see when zoomed far out).
  drawNight(r, w, !small);
  if (!small) drawPaintedLights(r, assets, w, onScreen);
  // (After the night, so it glows in the dark.)
  if (slimeFar > 0) drawSlimeGlow(r, w, copies, slimeFar);
  // (After the night, so the beam glows in the dark.)
  if (!small) drawLaser(r, w, copies);
  drawSiphonBeams(r, w, copies);

  // Thermal View: each tile tinted by its temperature (thermal.ts), over the night so it can be read.
  const thermal = thermalPicture();
  if (thermal) for (const off of copies) r.drawSprite(thermal, off, 0, 0, 0, CONFIG.thermal.opacity, false, ts);

  for (const { b, off } of onScreen) {
    const def = defOf(b.type);
    const fullHp = maxHp(w, b);
    const damaged = b.status === 'ok' && b.hp < fullHp;
    const bw = def.tilesWide * ts;
    const bh = def.tilesHigh * ts;
    const y = b.ty * ts;
    const x = b.tx * ts + off;
    // Its tier, in a row on the bottom edge of its tile (over the night, so it can be read): one
    // small dot per tier, every five joined into a bar as long as they were. Tier 1 shows nothing.
    if (b.status === 'ok' && b.tier > 1) {
      const left = x + Math.round((bw - (b.tier * 3 - 1)) / 2);
      const color = b.tier >= mostTiers(b.type) ? COLORS.topTierPip : COLORS.tierPip;
      const bars = Math.floor(b.tier / 5);
      for (let i = 0; i < bars; i++) r.fillRect(left + i * 15, y + bh - 3, 14, 2, color);
      for (let i = bars * 5; i < b.tier; i++) r.fillRect(left + i * 3, y + bh - 3, 2, 2, color);
    }
    // Being built: a pie timer over it. The slice that's left starts at the top and shrinks
    // back counterclockwise, revealing the building as the work gets done.
    if (b.buildLeft > 0) {
      const left = b.buildLeft / def.buildTime;
      const top = -Math.PI / 2;
      r.fillPie(x + bw / 2, y + bh / 2, Math.min(bw, bh) / 2, top, top + left * Math.PI * 2, COLORS.building, BUILDING_ALPHA);
    }
    // No route to the Command Center: a mark in its top-right corner, under the health bar.
    if (b.cutOff !== undefined && !small) {
      const mark = assets.get('icon.cut-off');
      const size = CONFIG.wires.cutMark.size * (tilePx <= CONFIG.wires.cutMark.doubleBelow ? 2 : 1);
      r.drawSprite(mark, x + bw - 1 - mark.anchorX * size, y + 4 + mark.anchorY * size, 0, 0, 1, false, size);
    }
    // A health bar along the top once it's damaged.
    if (damaged) {
      // (1 pixel down, so the selection frame doesn't cover it.)
      r.fillRect(x + 1, y + 1, bw - 2, 2, COLORS.hpBack);
      r.fillRect(x + 1, y + 1, (bw - 2) * (b.hp / fullHp), 2, b.hp / fullHp > 0.35 ? COLORS.hpGood : COLORS.hpLow);
    }
  }

  if (p.selected) drawClimateCircle(r, p.selected, climateWorks(p.selected));
  if (p.placing || p.selected) drawOrbiterCircle(r, w, p.placing ?? p.selected!.type);
  if (p.placing && p.hover) drawClimateCircle(r, { type: p.placing, tier: 1, tx: p.hover.tx, ty: p.hover.ty }, true);

  for (const off of copies) {
    if (p.selected) {
      const def = defOf(p.selected.type);
      outline(r, p.selected.tx, p.selected.ty, def.tilesWide, def.tilesHigh, COLORS.selected, off);
    }
    if (p.selectedSalvage) {
      const size = salvageSize(p.selectedSalvage);
      outline(r, p.selectedSalvage.tx, p.selectedSalvage.ty, size.w, size.h, COLORS.selected, off);
    }
    // Placing a Salvager: frame the wreck or ruin it would strip from there.
    const range = p.placing && defOf(p.placing).salvageRange ? droneRange(w, p.placing) : 0;
    if (range && p.hover) {
      const s = salvageInRange(w, p.hover.tx, p.hover.ty, range);
      if (s) {
        const size = salvageSize(s);
        outline(r, s.tx, s.ty, size.w, size.h, COLORS.inRange, off);
      }
    }
    if (p.hover) {
      if (p.placing) {
        const def = defOf(p.placing);
        const x = p.hover.tx * ts + (def.tilesWide * ts) / 2 + off;
        const y = p.hover.ty * ts + (def.tilesHigh * ts) / 2;
        r.drawSprite(assets.get(def.sprite), x, y, 0, w.time, 0.6);
        outline(r, p.hover.tx, p.hover.ty, def.tilesWide, def.tilesHigh, p.placeOk ? COLORS.placeOk : COLORS.placeBad, off);
      } else {
        outline(r, p.hover.tx, p.hover.ty, 1, 1, COLORS.hover, off);
      }
    }
  }
  if (morph) drawMorph(r, assets, w, morph);
  r.end();
  return { unfinished: drawn.unfinished };
}

/**
 * Paints the slime on a chunk of tiles into its picture (terrainRender.ts calls this when
 * making a chunk), at p pixels per tile. Buildings aren't kept in the pictures: drawWorld
 * draws them each frame, over the shadows that move with the sun.
 */
function paintObjects(ctx: CanvasRenderingContext2D, w: World, tx0: number, ty0: number, p: number) {
  const ts = CONFIG.map.tileSize;
  // Slime: a network of veins (slimeRender.ts), only close up: at 8 and 16 pixels per tile
  // it's a separate picture instead, so these pictures don't need making again when it grows.
  // Overgrown buildings draw their own slime on top of themselves.
  // The wires between buildings go under the slime.
  // (The ice and snow are under them already: terrainRender.ts.)
  paintWires(ctx, tx0, ty0, CHUNK, p);
  if (p >= ts) paintSlime(ctx, w, tx0, ty0, p);
}

/**
 * While placing: each tile within buildRange.hintTiles of the pointer, tinted green if the building
 * could go there and red if not (too far from a working building, or ground it can't go on).
 * Tiles with a building on them are left alone. Only near the field station.
 */
function drawPlacingHint(r: PixelRenderer, w: World, type: BuildingType, hover: { tx: number; ty: number }, copies: number[]) {
  const cfg = CONFIG.buildRange;
  const ts = CONFIG.map.tileSize;
  const reach = cfg.hintTiles;
  const near = w.buildings.some((b) => {
    if (!working(b)) return false;
    const def = defOf(b.type);
    return tilesApart(hover.tx, hover.ty, 1, 1, b.tx, b.ty, def.tilesWide, def.tilesHigh) <= reach + buildRadius(w, b);
  });
  if (!near) return;
  for (let dy = -reach; dy <= reach; dy++)
    for (let dx = -reach; dx <= reach; dx++) {
      const tx = wrapX(hover.tx + dx);
      const ty = hover.ty + dy;
      const i = tileIndex(tx, ty);
      if (i < 0 || w.tiles[i]) continue;
      const color = canPlace(w, type, tx, ty) ? cfg.okColor : cfg.badColor;
      for (const off of copies) r.fillRect((hover.tx + dx) * ts + off, ty * ts, ts, ts, color, cfg.hintAlpha);
    }
}

/**
 * The buildings on screen, or near enough to it that their shadows might be (each copy of
 * the map on screen: see copiesInView).
 */
export function buildingsOnScreen(r: PixelRenderer, w: World, copies = copiesInView(r.view.x, r.view.w, SEAM)): Placed[] {
  const ts = CONFIG.map.tileSize;
  const v = r.view;
  const out: Placed[] = [];
  for (const b of w.buildings) {
    const def = defOf(b.type);
    // (Its shadow reaches out at most this far.)
    const reach = Math.max(ts * 2, (def.light?.height ?? 0) * CONFIG.sunlight.maxLength);
    const y = b.ty * ts;
    for (const off of copies) {
      const x = b.tx * ts + off;
      if (x + def.tilesWide * ts + reach < v.x || y + def.tilesHigh * ts + reach < v.y || x - reach > v.x + v.w || y - reach > v.y + v.h) continue;
      out.push({ b, off });
    }
  }
  return out;
}

/** A circle round a tile (radius: tiles). */
function drawCircle(r: PixelRenderer, at: { tx: number; ty: number }, tiles: number, color: string, look: { fillAlpha: number; lineAlpha: number }) {
  const ts = CONFIG.map.tileSize;
  const radius = tiles * ts;
  if (!radius) return;
  r.drawRaw((ctx) => {
    ctx.fillStyle = ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, Math.round(r.worldScale));
    // (It reaches further than the building: on every copy of the map it could be seen on.)
    for (const off of copiesInView(r.view.x, r.view.w, radius)) {
      const c = r.toFrame((at.tx + 0.5) * ts + off, (at.ty + 0.5) * ts);
      ctx.beginPath();
      ctx.arc(c.x, c.y, radius * r.worldScale, 0, Math.PI * 2);
      ctx.globalAlpha = look.fillAlpha;
      ctx.fill();
      ctx.globalAlpha = look.lineAlpha;
      ctx.stroke();
    }
  });
}

/** A circle round a Climate Regulator (or a spot for one), as wide as the land it protects. */
function drawClimateCircle(r: PixelRenderer, at: { type: BuildingType; tier: number; tx: number; ty: number }, on: boolean) {
  const cfg = CONFIG.climateCircle;
  drawCircle(r, at, climateRadius(at), on ? cfg.on : cfg.off, cfg);
}

/** Round the Command Center: where this kind of building can't go, because it could hit the orbiter above. */
function drawOrbiterCircle(r: PixelRenderer, w: World, type: BuildingType) {
  const radius = defOf(type).orbiterRadius;
  const command = radius && commandOf(w);
  if (command) drawCircle(r, command, radius, CONFIG.orbiterCircle.color, CONFIG.orbiterCircle);
}

/** A 1-pixel frame around some tiles. */
function outline(r: PixelRenderer, tx: number, ty: number, tw: number, th: number, color: string, offsetX = 0) {
  const ts = CONFIG.map.tileSize;
  const x = tx * ts + offsetX;
  const y = ty * ts;
  const w = tw * ts;
  const h = th * ts;
  r.fillRect(x, y, w, 1, color);
  r.fillRect(x, y + h - 1, w, 1, color);
  r.fillRect(x, y, 1, h, color);
  r.fillRect(x + w - 1, y, 1, h, color);
}

// ---------- Water moving on lakes ----------

/** How often the water's look changes (0 = none on screen last frame), for Game.ts's frameSignature. */
let waterFps = 0;
export function waterSignature(w: World): number {
  return waterFps ? Math.floor(w.time * waterFps) : 0;
}

/** Lake tiles with lake all round them (open water, away from any shore). Worked out once per map. */
const openWaters = new WeakMap<Uint8Array, Uint8Array>();
function openWater(terrain: Uint8Array): Uint8Array {
  let open = openWaters.get(terrain);
  if (open) return open;
  open = new Uint8Array(terrain.length);
  for (let ty = 1; ty < MAP_H - 1; ty++)
    for (let tx = 0; tx < MAP_W; tx++) {
      let all = true;
      for (let dy = -1; dy <= 1 && all; dy++) for (let dx = -1; dx <= 1 && all; dx++) all = isWater(terrain[tileIndex(tx + dx, ty + dy)]);
      if (all) open[ty * MAP_W + tx] = 1;
    }
  openWaters.set(terrain, open);
  return open;
}

/**
 * Slow ripples over open water when zoomed in, and sparkles where the sun is high. A few
 * frames a second at most (low-fi, and the screen only needs drawing again that often).
 */
function drawWater(r: PixelRenderer, assets: Assets, w: World, copies: number[]) {
  const cfg = CONFIG.water;
  const ts = CONFIG.map.tileSize;
  waterFps = 0;
  if (r.worldScale * ts < cfg.minTilePx) return;
  const ripples = assets.get('terrain.water');
  const sparkle = assets.get('terrain.sparkle');
  const looks = Math.floor(ripples.frames.length / 4);
  const open = openWater(w.terrain);
  const v = r.view;
  const noon = noonX(w.dayPhase);
  const step = Math.floor(w.time * cfg.rippleFps);
  let sparkled = false;
  let drew = false;
  for (const off of copies) {
    const x0 = Math.max(Math.floor((v.x - off) / ts), Math.floor(-off / ts));
    const x1 = Math.min(Math.floor((v.x + v.w - off) / ts), Math.floor(-off / ts) + MAP_W - 1);
    const y0 = Math.max(1, Math.floor(v.y / ts));
    const y1 = Math.min(MAP_H - 2, Math.floor((v.y + v.h) / ts));
    for (let ty = y0; ty <= y1; ty++)
      for (let tx = x0; tx <= x1; tx++) {
        const wx = wrapX(tx);
        if (!open[ty * MAP_W + wx]) continue;
        const h = tileHash(wx, ty);
        const cx = tx * ts + ts / 2 + off;
        const cy = ty * ts + ts / 2;
        if (looks) {
          drew = true;
          r.drawSprite(onePiece(ripples, (h % looks) * 4 + ((step + (h >>> 8)) % 4)), cx, cy);
        }
        // Sunlight glinting off the water, near noon only.
        if (Math.abs(deltaX(noon, wx)) < cfg.sparkleTiles && (h >>> 16) / 65536 < cfg.sparkleShare) {
          sparkled = true;
          r.drawSprite(sparkle, cx + ((h >>> 4) % 20) - 10, cy + ((h >>> 12) % 20) - 10, 0, w.time + (h % 97) / 12);
        }
      }
  }
  waterFps = sparkled ? sparkle.fps : drew ? cfg.rippleFps : 0;
}

/** One frame of a sheet as a sprite of its own (made once, then kept). */
const pieces = new Map<Sprite, Sprite[]>();
function onePiece(sheet: Sprite, frame: number): Sprite {
  let list = pieces.get(sheet);
  if (!list) pieces.set(sheet, (list = []));
  return (list[frame] ??= { ...sheet, frames: [sheet.frames[frame]] });
}
/** A steady "random" number for a tile, so its look doesn't change each time it's drawn. */
function tileHash(tx: number, ty: number): number {
  let h = Math.imul(tx, 374761393) + Math.imul(ty, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}
