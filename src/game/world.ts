// The game's rules. No drawing, sound or keyboard here, so they can be tested alone.

import {
  CHIP_TYPES, CONFIG, RESOURCES, type Amounts, type BuildingDef, type BuildingType, type ChipDef, type ChipKind,
  type Resource,
} from './config';
import { coldAt, toPoleAt } from './cold';
import { MAP_H, MAP_W, POLE_ROWS, START_TILE, deltaX, distance, neighbours, tileIndex, tileOf, wrapX } from './grid';
import { START_PHASE, daylight, daylightColumns } from './sun';
import { LEVEL, isMountain, isObstacle, isWater, makeTerrain, type PlanetTerrain } from './terrain';

export interface Building {
  type: BuildingType;
  /** Top-left grid tile. */
  tx: number;
  ty: number;
  tier: number;
  hp: number;
  /** 'ok' works normally. 'overgrown' (covered in slime) and 'consumed' make nothing; at the end of 'consumed' it's destroyed. */
  status: 'ok' | 'overgrown' | 'consumed';
  /** Seconds left in the current status (overgrown or consumed). */
  statusLeft: number;
  /** Seconds of building work left (0 = finished). It makes nothing and can't be upgraded until then. */
  buildLeft: number;
}

/** One resource's income cycle: what's been made so far this cycle is paid out at its end. */
export interface IncomeCycle {
  /** Seconds into the current cycle. */
  elapsed: number;
  /** Made so far this cycle, not paid out yet. */
  pending: number;
}

/** A source of slime: its patch grows one tile at a time. */
export interface Vent {
  tx: number;
  ty: number;
  /** Tiles in its patch (index: ty * size + tx). It grows from a random one of these. */
  patch: number[];
  /** Seconds until it grows again. */
  growIn: number;
}

/** A computer chip: in the colony's store, or in a building type's slot. */
export interface Chip {
  id: number;
  kind: ChipKind;
  /** See ChipDef.strength. */
  strength: number;
}

/** Numbers about a run, kept as it goes (shown in the run log when it ends). */
export interface RunStats {
  /** Buildings placed by the player. */
  built: number;
  /** Buildings destroyed by slime. */
  lost: number;
  /** Highest tier any building reached. */
  highestTier: number;
  /** Highest total output, all resources together, per second. */
  peakRate: number;
  /** All resources made so far, added together. */
  gathered: number;
}

export interface World {
  time: number;
  /** Time of day: 0 -> 1 over each day (see sun.ts). */
  dayPhase: number;
  resources: Record<Resource, number>;
  buildings: Building[];
  /** Which building covers each tile (index: ty * size + tx). */
  tiles: (Building | undefined)[];
  /** What the ground is on each tile: see TERRAIN in terrain.ts (same index as tiles). */
  terrain: Uint8Array;
  /** The polar regions beyond the map's top and bottom (only seen on the globe): see PlanetTerrain in terrain.ts. */
  poles: Uint8Array;
  /** Makes this planet's cold its own (see cold.ts). */
  coldSeed: number;
  /** Every tile's height level (see LEVEL in terrain.ts), for the whole planet: GLOBE_H rows, north pole first. */
  planetHeight: Uint8Array;
  /** The map's rows of planetHeight (same index as tiles; the same numbers, not a copy). */
  height: Uint8Array;
  /** 1 where a tile is covered in slime (same index as tiles). */
  slime: Uint8Array;
  /** How long each slime tile has been in sunlight, 0 -> 255 (it darkens; recovers at night). Not saved. */
  slimeSun: Uint8Array;
  /**
   * Which neighbour each slime tile grew from (see SLIME_FROM), so its strands connect
   * along the way it grew, like a tree out from its vent. 0 = not known (vents, the cold
   * tendrils, older saves): it connects to every slime tile next to it.
   */
  slimeFrom: Uint8Array;
  vents: Vent[];
  /** Seconds until the next new vent. */
  nextVentIn: number;
  /** Chips made but not in a slot. */
  chips: Chip[];
  /** Each building type's chip slots (null = empty). Chips affect every building of that type. */
  sockets: Partial<Record<BuildingType, (Chip | null)[]>>;
  /** The chip the lab is making, if any. */
  research: { kind: ChipKind; left: number } | null;
  /** How many of each kind the lab has made (each makes the next one pricier). */
  researched: Record<ChipKind, number>;
  nextChipId: number;
  /** Numbers about this run, for the run log. */
  stats: RunStats;
  /** Each resource's income cycle. */
  income: Record<Resource, IncomeCycle>;
  /**
   * Worked out from the rest and kept until something changes (not saved):
   * `rates` = what the colony makes per second (null = work it out again);
   * `constructing` = buildings still being built;
   * `light` = daylight on each tile column (see sun.ts), updated with the slow systems.
   */
  cache: { rates: Record<Resource, number> | null; constructing: Set<Building>; light: Float32Array };
  /** Tiles whose look changed (slime, or a building placed, upgraded, overgrown or lost) since the drawing code last looked. Not saved. */
  changed: number[];
  /** Goes up with every change to how the map looks (not saved). */
  version: number;
  /** Seconds toward the next slow update (slime, research): see SLOW_STEP. */
  slowTime: number;
  /** Sounds to play, by manifest name. Game.ts plays and clears them. */
  sounds: string[];
}

export const defOf = (type: BuildingType): BuildingDef => CONFIG.buildings[type];

/**
 * A new colony. `planet`: the surface, if it's already made (e.g. in the background by
 * jobs.ts); otherwise one is made now.
 */
/** The map's rows of the planet's heights (the same numbers, not a copy). */
export function mapHeight(planetHeight: Uint8Array): Uint8Array {
  return planetHeight.subarray(POLE_ROWS * MAP_W, (POLE_ROWS + MAP_H) * MAP_W);
}

export function createWorld(planet?: PlanetTerrain): World {
  const size = MAP_W * MAP_H;
  const surface = planet ?? makeTerrain();
  const w: World = {
    time: 0,
    dayPhase: START_PHASE,
    resources: { ...CONFIG.startResources },
    buildings: [],
    tiles: new Array(size),
    terrain: surface.map,
    poles: surface.poles,
    coldSeed: surface.coldSeed,
    planetHeight: surface.height,
    height: mapHeight(surface.height),
    slime: new Uint8Array(size),
    slimeSun: new Uint8Array(size),
    slimeFrom: new Uint8Array(size),
    vents: [],
    nextVentIn: CONFIG.slime.newVentEvery,
    chips: [],
    sockets: Object.fromEntries(CHIP_TYPES.map((t) => [t, new Array(CONFIG.startChipSlots).fill(null)])),
    research: null,
    researched: { yield: 0, cost: 0, durability: 0 },
    nextChipId: 1,
    stats: { built: 0, lost: 0, highestTier: 1, peakRate: 0, gathered: 0 },
    income: newIncome(),
    cache: { rates: null, constructing: new Set(), light: daylightColumns(START_PHASE) },
    changed: [],
    version: 0,
    slowTime: 0,
    sounds: [],
  };
  place(w, CONFIG.startBuilding, START_TILE.tx, START_TILE.ty);
  for (let i = 0; i < CONFIG.slime.startVents; i++) addVent(w);
  addColdSlime(w);
  return w;
}

export function newIncome(): Record<Resource, IncomeCycle> {
  return Object.fromEntries(RESOURCES.map((r) => [r, { elapsed: 0, pending: 0 }])) as Record<Resource, IncomeCycle>;
}

/**
 * Slow things (slime, research) only need updating a few times a second, not 60: this many seconds apart.
 * (Fast things, like enemies and projectiles later, belong in the every-step part of updateWorld.)
 */
export const SLOW_STEP = 0.25;

/** Runs the colony for `dt` seconds. */
export function updateWorld(w: World, dt: number) {
  w.time += dt;
  w.dayPhase = (w.dayPhase + dt / CONFIG.day.length) % 1;
  w.slowTime += dt;
  while (w.slowTime >= SLOW_STEP) {
    w.slowTime -= SLOW_STEP;
    // The sun has moved: daylight on each column, and what sun-powered buildings make.
    daylightColumns(w.dayPhase, w.cache.light);
    w.cache.rates = null;
    updateSlime(w, SLOW_STEP);
    updateResearch(w, SLOW_STEP);
  }
  // Building work (every step, so the construction timers move smoothly; only the few being built are looked at).
  for (const b of w.cache.constructing) {
    b.buildLeft = Math.max(0, b.buildLeft - dt);
    if (b.buildLeft === 0) {
      w.cache.constructing.delete(b);
      w.cache.rates = null;
    }
  }
  // Income builds up during each cycle and is paid out at its end.
  const rates = productionRates(w);
  let total = 0;
  for (const r of RESOURCES) {
    const c = w.income[r];
    c.pending += rates[r] * dt;
    c.elapsed += dt;
    total += rates[r];
    const length = cycleSeconds();
    if (c.elapsed >= length) {
      w.resources[r] += c.pending;
      w.stats.gathered += c.pending;
      c.pending = 0;
      c.elapsed = Math.min(c.elapsed - length, length);
    }
  }
  w.stats.peakRate = Math.max(w.stats.peakRate, total);
}

/**
 * Seconds per income cycle for a resource. This is where chips and unlocks that speed up
 * income will come in (none yet): they'll need the world and the resource as inputs then.
 */
export function cycleSeconds(): number {
  return CONFIG.income.cycleSeconds;
}

/** Whether a building is finished and working (not being built, not overgrown). */
export function working(b: Building) {
  return b.status === 'ok' && b.buildLeft <= 0;
}

/** What one building makes per second at its current tier, with its type's chips. */
export function outputOf(w: World, b: Building): Amounts {
  const def = defOf(b.type);
  let k = CONFIG.outputGrowth ** (b.tier - 1) * (1 + chipBonus(w, b.type, 'yield'));
  // Solar power: full in daylight, fading through dusk, nothing at night.
  if (def.needsSun) k *= daylight(w.dayPhase, b.tx + def.tilesWide / 2);
  k *= terrainEffect(w, b.type, b.tx, b.ty).factor;
  return scale(def.produces, k);
}

/**
 * How the ground at (tx, ty) changes what a building of this type makes there (see
 * BuildingDef.terrain): a multiplier (1 = no change), and why, in words for the panels.
 */
export function terrainEffect(w: World, type: BuildingType, tx: number, ty: number): { factor: number; notes: string[] } {
  const def = defOf(type);
  const t = def.terrain;
  const notes: string[] = [];
  if (!t) return { factor: 1, notes };
  // What's around it: the ring of tiles touching its sides and corners.
  let mountains = 0;
  let water = false;
  for (let dy = -1; dy <= def.tilesHigh; dy++)
    for (let dx = -1; dx <= def.tilesWide; dx++) {
      if (dx >= 0 && dx < def.tilesWide && dy >= 0 && dy < def.tilesHigh) continue;
      const i = tileIndex(tx + dx, ty + dy);
      if (i < 0) continue;
      if (isMountain(w.terrain[i])) mountains++;
      if (isWater(w.terrain[i])) water = true;
    }
  const pct = (share: number) => `${share > 0 ? '+' : '−'}${Math.round(Math.abs(share) * 100)}%`;
  let factor = 1;
  if (t.perMountain && mountains) {
    const n = Math.min(mountains, t.maxMountains ?? Infinity);
    factor += n * t.perMountain;
    notes.push(`${pct(n * t.perMountain)}: ${n} mountain tile${n === 1 ? '' : 's'} next to it`);
  }
  const i = tileIndex(tx, ty);
  const steps = i < 0 ? 0 : w.height[i] - LEVEL.land;
  if (t.perStepUp && steps > 0) {
    factor += steps * t.perStepUp;
    notes.push(`${pct(steps * t.perStepUp)}: ${steps} height step${steps === 1 ? '' : 's'} above the lowest land`);
  }
  if (t.nextToWater && water) {
    factor += t.nextToWater;
    notes.push(`${pct(t.nextToWater)}: next to water`);
  }
  return { factor: Math.max(0.1, factor), notes };
}

/** Most hit points this building can have (its type's durability chips add more). */
export function maxHp(w: World, b: Building) {
  return defOf(b.type).hitPoints * (1 + chipBonus(w, b.type, 'durability'));
}

/** What the whole colony makes per second (remembered until a building or chip changes). */
export function productionRates(w: World): Record<Resource, number> {
  if (w.cache.rates) return w.cache.rates;
  const total = { energy: 0, metal: 0, water: 0, food: 0 };
  for (const b of w.buildings) {
    if (!working(b)) continue;
    const out = outputOf(w, b);
    for (const r of RESOURCES) total[r] += out[r] ?? 0;
  }
  w.cache.rates = total;
  return total;
}

/** Notes that a tile looks different now (for the drawing code). */
function touch(w: World, i: number) {
  w.changed.push(i);
  w.version++;
}

/** Notes that a building looks different, and the colony's output needs working out again. */
function buildingChanged(w: World, b: Building) {
  forTiles(b, (i) => touch(w, i));
  w.cache.rates = null;
}

/** Fills in the remembered values for a world just made or loaded. */
export function rebuildCaches(w: World) {
  w.cache = { rates: null, constructing: new Set(w.buildings.filter((b) => b.buildLeft > 0)), light: daylightColumns(w.dayPhase) };
  w.changed = [];
  w.version++;
}

/** The price of the next building of this kind (more for each one already built). */
export function buildCost(w: World, type: BuildingType): Amounts {
  const owned = countOf(w, type);
  return scale(defOf(type).cost, CONFIG.buildCostGrowth ** owned * costFactor(w, type), true);
}

/** The price of this building's next upgrade, or null at the top tier. */
export function upgradeCost(w: World, b: Building): Amounts | null {
  const def = defOf(b.type);
  if (b.tier >= def.maxTier) return null;
  return scale(def.upgradeCost, CONFIG.upgradeCostGrowth ** (b.tier - 1) * costFactor(w, b.type), true);
}

export function countOf(w: World, type: BuildingType) {
  return w.buildings.filter((b) => b.type === type).length;
}

/** Whether the colony already has as many of this kind as it may. */
export function atLimit(w: World, type: BuildingType) {
  const max = defOf(type).maxCount;
  return max !== undefined && countOf(w, type) >= max;
}

export function canAfford(w: World, cost: Amounts) {
  return RESOURCES.every((r) => w.resources[r] >= (cost[r] ?? 0));
}

export function buildingAt(w: World, tx: number, ty: number): Building | undefined {
  const i = tileIndex(tx, ty);
  return i < 0 ? undefined : w.tiles[i];
}

/** Whether every tile a building of this kind would cover (from tx, ty) is on the map and empty. */
export function canPlace(w: World, type: BuildingType, tx: number, ty: number) {
  const def = defOf(type);
  for (let y = ty; y < ty + def.tilesHigh; y++)
    for (let x = tx; x < tx + def.tilesWide; x++) {
      const i = tileIndex(x, y);
      if (i < 0 || w.tiles[i] || w.slime[i] || isObstacle(w.terrain[i])) return false;
    }
  return true;
}

/** Pays for and places a building. Returns false (and changes nothing) if it can't. */
export function tryBuild(w: World, type: BuildingType, tx: number, ty: number) {
  const cost = buildCost(w, type);
  if (atLimit(w, type) || !canPlace(w, type, tx, ty) || !canAfford(w, cost)) return false;
  pay(w, cost);
  place(w, type, tx, ty, true);
  w.stats.built++;
  w.sounds.push('sfx.build');
  return true;
}

/** Pays for and does a building's next upgrade. Returns false if it can't. */
export function tryUpgrade(w: World, b: Building) {
  const cost = upgradeCost(w, b);
  if (!cost || !canAfford(w, cost) || !working(b)) return false;
  pay(w, cost);
  b.tier++;
  buildingChanged(w, b);
  w.stats.highestTier = Math.max(w.stats.highestTier, b.tier);
  w.sounds.push('sfx.build');
  return true;
}

/** Puts a building on the map: `construct`: it has to be built first (the starting building comes ready). */
function place(w: World, type: BuildingType, tx: number, ty: number, construct = false) {
  const def = defOf(type);
  const b: Building = { type, tx, ty, tier: 1, hp: def.hitPoints, status: 'ok', statusLeft: 0, buildLeft: construct ? def.buildTime : 0 };
  w.buildings.push(b);
  forTiles(b, (i) => (w.tiles[i] = b));
  if (b.buildLeft > 0) w.cache.constructing.add(b);
  buildingChanged(w, b);
}

function pay(w: World, cost: Amounts) {
  for (const r of RESOURCES) w.resources[r] -= cost[r] ?? 0;
}

/** Every amount times k (`whole`: rounded up to whole numbers, for prices). */
function scale(a: Amounts, k: number, whole = false): Amounts {
  const out: Amounts = {};
  for (const r of RESOURCES) if (a[r] !== undefined) out[r] = whole ? Math.ceil(a[r] * k) : a[r] * k;
  return out;
}

// ---------- Slime mould ----------

/** Grows the vents' patches, damages buildings next to slime, and moves overgrown buildings toward destruction. */
function updateSlime(w: World, dt: number) {
  const cfg = CONFIG.slime;
  w.nextVentIn -= dt;
  if (w.nextVentIn <= 0) {
    addVent(w);
    w.nextVentIn += cfg.newVentEvery;
  }
  // Sunlit slime slowly darkens; at night it recovers.
  const step = (255 / cfg.sunDarkenSeconds) * dt;
  const light = w.cache.light;
  for (let i = 0; i < w.slime.length; i++) {
    if (!w.slime[i] && !w.slimeSun[i]) continue;
    const before = w.slimeSun[i];
    const lit = w.slime[i] && light[i % MAP_W] > 0.5;
    const after = Math.max(0, Math.min(255, before + (lit ? step : -step)));
    w.slimeSun[i] = after;
    // (Drawn in a few shades, so only a change of shade needs redrawing.)
    if (slimeShade(before) !== slimeShade(after)) touch(w, i);
  }
  for (const v of w.vents) {
    v.growIn -= dt;
    // (Each move takes longer uphill, less downhill.)
    while (v.growIn <= 0) v.growIn += cfg.secondsPerTile * grow(w, v);
  }
  for (const b of [...w.buildings]) {
    if (b.status === 'ok') {
      const touching = slimeTouching(w, b);
      if (touching === 0) continue;
      b.hp -= touching * cfg.damagePerSecond * dt;
      if (b.hp <= 0) {
        b.hp = 0;
        b.status = 'overgrown';
        b.statusLeft = cfg.overgrownTime;
        forTiles(b, (i) => (w.slime[i] = 1));
        buildingChanged(w, b);
      }
      continue;
    }
    b.statusLeft -= dt;
    if (b.statusLeft > 0) continue;
    if (b.status === 'overgrown') {
      b.status = 'consumed';
      buildingChanged(w, b);
      b.statusLeft = cfg.consumeTime;
    } else {
      destroy(w, b);
    }
  }
}

/**
 * Slime tendrils reaching into the map from the cold poles (the same tendrils the globe
 * shows over the polar regions, see cold.ts). They don't grow: only vents do.
 */
function addColdSlime(w: World) {
  for (let ty = 0; ty < MAP_H; ty++)
    for (let tx = 0; tx < MAP_W; tx++) {
      const row = ty + POLE_ROWS;
      if (toPoleAt(tx, row, w.coldSeed) < -0.1) continue;
      const i = ty * MAP_W + tx;
      if (w.tiles[i] || isObstacle(w.terrain[i])) continue;
      if (distance(tx, ty, START_TILE.tx, START_TILE.ty) < CONFIG.terrain.clearRadius * 2) continue;
      if (coldAt(tx, row, w.coldSeed).slime > 0.35) w.slime[i] = 1;
    }
}

/** Puts a new vent on a random empty tile far enough from the Command Module. Gives up quietly if it can't find one. */
function addVent(w: World) {
  const min = CONFIG.slime.minTilesFromStart;
  for (let tries = 0; tries < 200; tries++) {
    const tx = Math.floor(Math.random() * MAP_W);
    const ty = Math.floor(Math.random() * MAP_H);
    const i = tileIndex(tx, ty);
    if (distance(tx, ty, START_TILE.tx, START_TILE.ty) < min || w.tiles[i] || w.slime[i] || isObstacle(w.terrain[i])) continue;
    w.slime[i] = 1;
    touch(w, i);
    w.vents.push({ tx, ty, patch: [i], growIn: CONFIG.slime.secondsPerTile });
    return;
  }
}

/**
 * How long a move takes for slime, compared with one across flat ground (1): quicker downhill,
 * much slower for each height step uphill.
 */
function slimeMoveCost(w: World, from: number, to: number): number {
  const cfg = CONFIG.slime;
  const up = w.height[to] - w.height[from];
  return up < 0 ? cfg.downhillCost : 1 + up * cfg.uphillCost;
}

/**
 * Spreads a vent's patch onto one empty tile next to it, and says how long that move takes
 * (see slimeMoveCost). It looks at a few possible moves and prefers the easiest (downhill).
 * A boxed-in patch just waits (as long as a move on flat ground).
 */
function grow(w: World, v: Vent): number {
  const moves: { from: { tx: number; ty: number }; to: { tx: number; ty: number }; i: number; cost: number }[] = [];
  for (let tries = 0; tries < 12 && moves.length < 4; tries++) {
    const fi = v.patch[Math.floor(Math.random() * v.patch.length)];
    const from = tileOf(fi);
    const next = neighbours(from.tx, from.ty);
    const to = next[Math.floor(Math.random() * next.length)];
    const i = tileIndex(to.tx, to.ty);
    if (w.slime[i] || w.tiles[i] || isObstacle(w.terrain[i])) continue;
    // Sunlight stops it spreading.
    if (w.cache.light[wrapX(to.tx)] > 0.5) continue;
    moves.push({ from, to, i, cost: slimeMoveCost(w, fi, i) });
  }
  if (!moves.length) return 1;
  // Picked at random, but easier moves much more often.
  const weight = (c: number) => 1 / (c * c);
  let pick = Math.random() * moves.reduce((sum, m) => sum + weight(m.cost), 0);
  const move = moves.find((m) => (pick -= weight(m.cost)) <= 0) ?? moves[moves.length - 1];
  const { from, to, i } = move;
  w.slime[i] = 1;
  // Remember the way back to the tile it grew from (for how its strands are drawn).
  const dx = deltaX(to.tx, from.tx);
  const dy = from.ty - to.ty;
  w.slimeFrom[i] = dy < 0 ? SLIME_FROM.north : dx > 0 ? SLIME_FROM.east : dy > 0 ? SLIME_FROM.south : SLIME_FROM.west;
  touch(w, i);
  v.patch.push(i);
  return move.cost;
}

/** Directions in World.slimeFrom: which neighbour a slime tile grew from. */
export const SLIME_FROM = { none: 0, north: 1, east: 2, south: 3, west: 4 } as const;
/** Each direction's step, and its bit in slimeLinks (north 1, east 2, south 4, west 8). */
const LINK_DIRS = [
  { dir: SLIME_FROM.north, back: SLIME_FROM.south, dx: 0, dy: -1, bit: 1 },
  { dir: SLIME_FROM.east, back: SLIME_FROM.west, dx: 1, dy: 0, bit: 2 },
  { dir: SLIME_FROM.south, back: SLIME_FROM.north, dx: 0, dy: 1, bit: 4 },
  { dir: SLIME_FROM.west, back: SLIME_FROM.east, dx: -1, dy: 0, bit: 8 },
];

/**
 * Which sides of a slime tile its strands cross into the next tile (bits: north 1, east 2,
 * south 4, west 8). Two slime tiles connect when one grew from the other, or when either
 * doesn't know where it grew from. It's the same seen from either tile, so strands always meet.
 */
export function slimeLinks(w: World, tx: number, ty: number): number {
  const i = tileIndex(tx, ty);
  if (i < 0 || !w.slime[i]) return 0;
  let links = 0;
  for (const d of LINK_DIRS) {
    const j = tileIndex(tx + d.dx, ty + d.dy);
    if (j < 0 || !w.slime[j]) continue;
    const a = w.slimeFrom[i];
    const b = w.slimeFrom[j];
    if (a === d.dir || b === d.back || a === SLIME_FROM.none || b === SLIME_FROM.none) links |= d.bit;
  }
  return links;
}

/** Shades sunlit slime is drawn in: 0 (normal) to SLIME_SHADES - 1 (darkest). */
export const SLIME_SHADES = 5;
export function slimeShade(sun: number) {
  return Math.round((sun / 255) * (SLIME_SHADES - 1));
}

/** How many slime tiles touch the building's sides. */
function slimeTouching(w: World, b: Building) {
  const def = defOf(b.type);
  let n = 0;
  const check = (x: number, y: number) => {
    const i = tileIndex(x, y);
    if (i >= 0 && w.slime[i]) n++;
  };
  for (let x = b.tx; x < b.tx + def.tilesWide; x++) {
    check(x, b.ty - 1);
    check(x, b.ty + def.tilesHigh);
  }
  for (let y = b.ty; y < b.ty + def.tilesHigh; y++) {
    check(b.tx - 1, y);
    check(b.tx + def.tilesWide, y);
  }
  return n;
}

/** Removes a building for good. Its tiles stay covered in slime. */
function destroy(w: World, b: Building) {
  forTiles(b, (i) => (w.tiles[i] = undefined));
  w.buildings.splice(w.buildings.indexOf(b), 1);
  w.cache.constructing.delete(b);
  buildingChanged(w, b);
  w.stats.lost++;
}

/** Calls fn with the index of every tile the building covers. */
function forTiles(b: Building, fn: (i: number) => void) {
  const def = defOf(b.type);
  for (let y = b.ty; y < b.ty + def.tilesHigh; y++)
    for (let x = b.tx; x < b.tx + def.tilesWide; x++) fn(tileIndex(x, y));
}

// ---------- Research lab and chips ----------

export const chipDef = (kind: ChipKind): ChipDef => CONFIG.chips[kind];

/** The colony's lab, if it has one. */
export function labOf(w: World) {
  return w.buildings.find((b) => b.type === 'lab');
}

/** Whether there's a lab that works (not overgrown by slime). */
export function labWorks(w: World) {
  const lab = labOf(w);
  return !!lab && working(lab);
}

/** The total strength of one kind of chip in a building type's slots. */
export function chipBonus(w: World, type: BuildingType, kind: ChipKind) {
  let total = 0;
  for (const c of w.sockets[type] ?? []) if (c?.kind === kind) total += c.strength;
  return total;
}

/** What a building type's prices are multiplied by, after its cost chips. */
function costFactor(w: World, type: BuildingType) {
  return Math.max(CONFIG.minCostFraction, 1 - chipBonus(w, type, 'cost'));
}

/** The price of researching the next chip of this kind. */
export function researchCost(w: World, kind: ChipKind): Amounts {
  return scale(chipDef(kind).researchCost, CONFIG.researchCostGrowth ** w.researched[kind], true);
}

/** Pays for and starts making a chip. Returns false if it can't (no working lab, already busy, or too expensive). */
export function tryResearch(w: World, kind: ChipKind) {
  const cost = researchCost(w, kind);
  if (!labWorks(w) || w.research || !canAfford(w, cost)) return false;
  pay(w, cost);
  w.research = { kind, left: chipDef(kind).researchTime };
  return true;
}

/** Research only moves on while the lab works. */
function updateResearch(w: World, dt: number) {
  const r = w.research;
  if (!r || !labWorks(w)) return;
  r.left -= dt;
  if (r.left > 0) return;
  w.chips.push({ id: w.nextChipId++, kind: r.kind, strength: chipDef(r.kind).strength });
  w.researched[r.kind]++;
  w.research = null;
  w.sounds.push('sfx.build');
}

/** Moves a chip from the store into a slot. A chip already in that slot goes back to the store. */
export function socketChip(w: World, chipId: number, type: BuildingType, slot: number) {
  const slots = w.sockets[type];
  const i = w.chips.findIndex((c) => c.id === chipId);
  if (!slots || slot < 0 || slot >= slots.length || i < 0) return false;
  changeChips(w, type, () => {
    const [chip] = w.chips.splice(i, 1);
    const old = slots[slot];
    if (old) w.chips.push(old);
    slots[slot] = chip;
  });
  return true;
}

/** Takes the chip out of a slot and puts it back in the store. */
export function unsocketChip(w: World, type: BuildingType, slot: number) {
  const slots = w.sockets[type];
  const chip = slots?.[slot];
  if (!slots || !chip) return false;
  changeChips(w, type, () => {
    slots[slot] = null;
    w.chips.push(chip);
  });
  return true;
}

/**
 * Makes a change to a type's chips, keeping each building's damage the same: when its
 * most hit points go up or down, its current hit points move by the same amount (never below 1).
 */
function changeChips(w: World, type: BuildingType, change: () => void) {
  const of = w.buildings.filter((b) => b.type === type && b.status === 'ok');
  const before = of.map((b) => maxHp(w, b));
  change();
  w.cache.rates = null;
  of.forEach((b, i) => {
    const after = maxHp(w, b);
    b.hp = Math.min(after, Math.max(1, b.hp + after - before[i]));
  });
}
