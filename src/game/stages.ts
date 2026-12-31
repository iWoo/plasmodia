// Makes a game that's already partway through, for testing (see testGame.ts; tools/game-test.mjs
// uses it too). Only on the dev server: it isn't in the published game.
//
// It follows the game's own rules (tryBuild, tryUpgrade, chip slots, how slime grows) with the
// prices paid for it, and takes its lists of research, upgrades, chips and buildings from
// config.ts, so new ones are included by themselves. The numbers here aren't part of the
// game's balance: they only say how far along each stage is.

import { BUILDABLE, CHIP_KINDS, CHIP_TYPES, CONFIG, RESOURCES, RESTORING, STORAGE, TECH_KINDS, type BuildingType } from './config';
import { MAP_H, MAP_W, distance, tileIndex, wrapX } from './grid';
import { settleIce } from './ice';
import { newTerrain } from './jobs';
import { recordExpedition } from './expeditionLog';
import { FIRSTS, SPOKES, levelsOf, newOrbiter, payAward } from './orbiter';
import { markGoals } from './goals';
import { PROTOCOL_STEPS } from './protocol';
import { saves, toSaveText } from './save';
import { timeAt } from './sun';
import type { PlanetTerrain } from './terrain';
import type { Condition, StageName, TestGame } from './testGame';
import {
  SLOW_STEP, addVent, atLimit, bestSpotFor, capsOf, chipDef, chipNeeds, clearSlime, climateOf, commandOf, createWorld, defOf, grow, inBuildRange, maxHp, socketChip, startPatch, techDef, tryBuild, tryUpgrade, unlocked, updateWorld,
  type World,
} from './world';

/**
 * How far along a stage is. minutes: how long the expedition has gone on (the slime has grown as
 * long). research, orbiter: the share (0 to 1) of all research, and of each of the orbiter's
 * spokes. buildings: how many, besides the Command Center; tiers: from and to, as a share of each
 * type's top tier. slots: chip slots open and filled for each building type. telemetry: held. resonance: slime burned.
 */
interface Stage {
  minutes: number;
  research: number;
  orbiter: number;
  telemetry: number;
  resonance: number;
  buildings: number;
  tiers: [number, number];
  slots: number;
}

const STAGES: Record<StageName, Stage> = {
  early: { minutes: 5, research: 0, orbiter: 0, telemetry: 0, resonance: 0, buildings: 5, tiers: [0, 0], slots: 0 },
  middle: { minutes: 45, research: 0.5, orbiter: 0.35, telemetry: 50, resonance: 140, buildings: 12, tiers: [0.2, 0.3], slots: 1 },
  late: { minutes: 120, research: 1, orbiter: 1, telemetry: 5000, resonance: 900, buildings: 40, tiers: [1, 1], slots: 3 },
};

/** Tiles the slime keeps from the station, unless it's to be at its edge (then: this near). */
const CLEAR = 10;
const EDGE = 2;
/** The planet's temperature when frozen and when warmed (degrees more than the usual). */
const FROZEN = -40;
const WARM = 25;

/** Makes the test game and puts it where the game looks for the latest save (only in memory). */
export async function openStage(test: TestGame) {
  const w = makeStage(test, await newTerrain());
  const at = commandOf(w) ?? w.home;
  const ts = CONFIG.map.tileSize;
  saves.write(toSaveText(w, { camX: (at.tx + 0.5) * ts, camY: (at.ty + 0.5) * ts, zoomIndex: 0, zoomStep: CONFIG.camera.zoomSteps[0], tileSize: ts }, Date.now(), Date.now()), false);
}

export function makeStage({ stage, conditions }: TestGame, terrain: PlanetTerrain): World {
  const s = STAGES[stage];
  const has = (c: Condition) => conditions.includes(c);
  const orbiter = newOrbiter();
  for (const spoke of SPOKES) orbiter.levels[spoke] = Math.round(levelsOf(spoke).length * s.orbiter);
  orbiter.telemetry = s.telemetry;
  orbiter.resonance.slime = s.resonance;
  orbiter.expeditions = s.slots > 2 ? 8 : s.slots;
  if (s.research >= 1) orbiter.firsts = [...FIRSTS];
  const w = createWorld(terrain, orbiter);
  w.rack.fill(1);
  w.time = s.minutes * 60;
  w.scanned = w.time;
  if (stage !== 'early') w.orbiter.protocol = [...PROTOCOL_STEPS];

  // Research, in the lab's order (what one needs comes first).
  const offered = TECH_KINDS.filter((t) => !techDef(t).later);
  const known = Math.round(offered.length * s.research);
  while (w.techs.length < known) {
    const next = offered.find((t) => !w.techs.includes(t) && (!techDef(t).needs || w.techs.includes(techDef(t).needs!)));
    if (!next) break;
    w.techs.push(next);
  }

  // (The air as far along as the stage's research.)
  const p = w.pollution;
  if (w.techs.includes('airChemistry')) p.air = 1 - s.research * 0.5;
  if (w.techs.includes('soilEcology')) p.soil = 1 - s.research * 0.4;
  if (w.techs.includes('waterTreatment')) p.water = p.water.map((_, k) => (k % 3 ? 1 : 1 - s.research));
  if (w.techs.includes('planetaryClimate')) p.heat = 1 - s.research * 0.3;
  build(w, s);
  fitChips(w, s);
  growSlime(w, s, has('slime') ? EDGE : CLEAR, has('slime'));

  if (has('frozen') || has('warm')) {
    w.temperature = has('frozen') ? FROZEN : WARM;
    settleIce(w, climateOf(w));
  }
  addWeather(w, has);
  setTime(w, has('night'));
  // Everything whole, and what one slow step works out (rates, chip slots) up to date.
  updateWorld(w, SLOW_STEP);
  for (const b of w.buildings) b.hp = maxHp(w, b);
  const caps = capsOf(w);
  for (const r of RESOURCES) {
    w.resources[r] = Math.floor(caps[r] * (has('full') ? 1 : has('empty') ? 0 : 0.6));
    w.stats.gathered += caps[r] * s.minutes * 0.2;
  }
  if (has('between')) endExpedition(w);
  markGoals(w);
  w.notices = [];
  w.sounds = [];
  w.shutdowns = [];
  return w;
}

/** Does something with everything paid for. */
function paid<T>(w: World, what: () => T): T {
  const had = { ...w.resources };
  for (const r of RESOURCES) w.resources[r] = 1e15;
  const out = what();
  Object.assign(w.resources, had);
  return out;
}

/** A station round the Command Center: solar panels first, then every type in turn, as near as each one fits. */
function build(w: World, s: Stage) {
  // (Twice as many solar panels as anything else: most of the others use energy.)
  const others = [...BUILDABLE, ...RESTORING, ...STORAGE].filter((t) => t !== 'solar');
  const turns = others.flatMap((t, i): BuildingType[] => (i % 2 ? [t] : ['solar', t]));
  let misses = 0;
  for (let n = 0; w.buildings.length <= s.buildings && misses < turns.length; n++) {
    const type = turns[n % turns.length];
    if (paid(w, () => unlocked(w, type) && !atLimit(w, type) && (defOf(type).onVent ? ventFor(w, type) : true) && placeNear(w, type))) misses = 0;
    else misses++;
  }
  w.buildings.forEach((b, i) => {
    const top = defOf(b.type).maxTier;
    const share = s.tiers[0] + (s.tiers[1] - s.tiers[0]) * ((i % 5) / 4);
    paid(w, () => {
      while (b.tier < Math.round(top * share) && tryUpgrade(w, b));
    });
  });
}

/** Builds one on the nearest spot to the Command Center it may go, finished at once. */
function placeNear(w: World, type: BuildingType): boolean {
  const at = bestSpotFor(w, type, 40);
  if (!at || !tryBuild(w, type, at.tx, at.ty)) return false;
  const b = w.buildings[w.buildings.length - 1];
  b.buildLeft = 0;
  w.cache.constructing.delete(b);
  return true;
}

/** Makes sure there's a steaming vent in reach for a building that needs one: this planet's nearest vent is where the station grew to. */
function ventFor(w: World, type: BuildingType): boolean {
  const free = (i: number) => !w.tiles[i];
  if (w.heatVents.some((h) => h.awake && free(tileIndex(h.tx, h.ty)) && inBuildRange(w, type, h.tx, h.ty))) return true;
  // The spot in reach that's furthest from the Command Center, on open ground.
  let best: { tx: number; ty: number } | null = null;
  let far = 0;
  for (let dy = -30; dy <= 30; dy++)
    for (let dx = -30; dx <= 30; dx++) {
      const at = { tx: wrapX(w.home.tx + dx), ty: w.home.ty + dy };
      const i = tileIndex(at.tx, at.ty);
      const d = Math.hypot(dx, dy);
      if (i < 0 || d <= far || !free(i) || w.cache.heatAt.has(i) || !inBuildRange(w, type, at.tx, at.ty)) continue;
      if (!bestSpotFor(w, 'mine', 0, at)) continue;
      best = at;
      far = d;
    }
  if (!best) return false;
  const vent = { ...best, awake: true, startAwake: true };
  w.heatVents.push(vent);
  w.cache.heatAt.set(tileIndex(best.tx, best.ty), vent);
  w.cache.heatKey = '';
  return true;
}

/** Opens chip slots the way they're earned (a high tier, much made), and fills them. */
function fitChips(w: World, s: Stage) {
  if (!s.slots) return;
  CHIP_TYPES.forEach((type, t) => {
    const slots = w.sockets[type]!;
    if (s.slots > 1) w.madeBy[type] = CONFIG.chipSlots.resourcesFor2nd * 2;
    while (slots.length < s.slots) slots.push(null);
    for (let n = 0; n < s.slots; n++) {
      // (A type's own chips first, once they can be made; then every kind in turn.)
      const own = CHIP_KINDS.filter((k) => chipDef(k).only?.includes(type) && !chipNeeds(w, k)).reverse();
      const turns = CHIP_KINDS.filter((k) => !chipDef(k).only);
      const kind = own[n] ?? turns[(t + n) % turns.length];
      const id = w.nextChipId++;
      w.chips.push({ id, kind, strength: chipDef(kind).strength });
      w.researched[kind]++;
      socketChip(w, id, type, n);
      // (Learning chips have learned as much as the stage is long.)
      if (kind === 'learning') slots[n]!.learned = Math.min(chipDef(kind).strength, (chipDef(kind).perMinute ?? 0) * s.minutes);
    }
  });
}

/** The slime as it would have grown in this time (half of each day is night), but kept off the station by `away` tiles. */
function growSlime(w: World, s: Stage, away: number, near: boolean) {
  const every = CONFIG.slime.newVentEvery;
  const seconds = s.minutes * 60;
  // (The planet's first patches are as old as the expedition; then a new one comes every so often.)
  const first = w.vents.length;
  for (let t = every; t < seconds; t += every) addVent(w);
  // (Growing doesn't happen in daylight: the time below only counts the nights.)
  const light = w.cache.light;
  w.cache.light = new Float32Array(light.length);
  const growFor = (v: World['vents'][number], left: number) => {
    while (left > 0) left -= Math.max(0.05, CONFIG.slime.secondsPerTile * grow(w, v));
  };
  w.vents.forEach((v, n) => growFor(v, (seconds - Math.max(0, n - first + 1) * every) / 2));
  if (near) {
    // One patch right by the station, grown up against it.
    const at = w.buildings.reduce((a, b) => (distance(b.tx, b.ty, w.home.tx, w.home.ty) > distance(a.tx, a.ty, w.home.tx, w.home.ty) ? b : a));
    const spot = bestSpotFor(w, 'mine', EDGE + 8, at, EDGE + 2);
    if (spot) {
      startPatch(w, tileIndex(spot.tx, spot.ty));
      growFor(w.vents[w.vents.length - 1], 300);
    }
  }
  w.cache.light = light;
  // What's too near the station goes.
  const gone = new Set<number>();
  for (const b of w.buildings)
    for (let dy = -away; dy <= away; dy++)
      for (let dx = -away; dx <= away; dx++) {
        const i = tileIndex(b.tx + dx, b.ty + dy);
        if (i >= 0 && w.slime[i] && Math.hypot(dx, dy) < away) gone.add(i);
      }
  clearSlime(w, gone);
  // (A patch with nothing left has no ground to grow back from.)
  w.vents = w.vents.filter((v) => v.patch.length);
}

function addWeather(w: World, has: (c: Condition) => boolean) {
  const c = CONFIG.weather;
  const { tx, ty } = w.home;
  // (On their way: there's time to see the warning.)
  if (has('heat')) w.weather.events.push({ kind: 'heat', tx, ty, size: c.size[1], degrees: c.heat[1], startedAt: w.time + 30, hold: c.hold[1] });
  if (has('cold')) w.weather.events.push({ kind: 'cold', tx, ty, size: c.size[1], degrees: c.cold[0], startedAt: w.time + 30, hold: c.hold[1] });
  if (has('rain')) {
    const life = c.rain.seconds[1];
    const vx = c.rain.speed[0];
    w.weather.storms.push({ tx: wrapX(tx - (vx * life) / 2), ty, vx, vy: 0, radius: c.rain.radius[1], startedAt: w.time - c.rain.gatherSeconds, life });
  }
}

/** Midday at the Command Center, or deep in the night. */
function setTime(w: World, night: boolean) {
  const want = night ? 0.4 : 0;
  let best = 0;
  const off = (p: number) => Math.abs(timeAt(p, w.home.tx) - want);
  for (let p = 0; p < 1; p += 0.005) if (off(p) < off(best)) best = p;
  w.dayPhase = best;
}

/** The Command Center has just been lost: the ship waits for the player to deploy the next one. */
function endExpedition(w: World) {
  const command = commandOf(w)!;
  recordExpedition(w, 'lost');
  payAward(w);
  w.buildings = w.buildings.filter((b) => b !== command);
  for (let i = 0; i < MAP_W * MAP_H; i++) if (w.tiles[i] === command) w.tiles[i] = undefined;
  w.landing = { ...w.home };
}
