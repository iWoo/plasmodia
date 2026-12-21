// The game's rules. No drawing, sound or keyboard here, so they can be tested alone.

import { CONFIG, RESOURCES, type Amounts, type BuildingDef, type BuildingType, type Resource } from './config';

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

export interface World {
  time: number;
  resources: Record<Resource, number>;
  buildings: Building[];
  /** Which building covers each tile (index: ty * size + tx). */
  tiles: (Building | undefined)[];
  /** 1 where a tile is covered in slime (same index as tiles). */
  slime: Uint8Array;
  vents: Vent[];
  /** Seconds until the next new vent. */
  nextVentIn: number;
  /** Sounds to play, by manifest name. Game.ts plays and clears them. */
  sounds: string[];
}

export const defOf = (type: BuildingType): BuildingDef => CONFIG.buildings[type];

export function createWorld(): World {
  const size = CONFIG.map.size;
  const w: World = {
    time: 0,
    resources: { ...CONFIG.startResources },
    buildings: [],
    tiles: new Array(size * size),
    slime: new Uint8Array(size * size),
    vents: [],
    nextVentIn: CONFIG.slime.newVentEvery,
    sounds: [],
  };
  const mid = Math.floor(size / 2);
  place(w, CONFIG.startBuilding, mid, mid);
  for (let i = 0; i < CONFIG.slime.startVents; i++) addVent(w);
  return w;
}

/** Runs the colony for `dt` seconds. */
export function updateWorld(w: World, dt: number) {
  w.time += dt;
  updateSlime(w, dt);
  const rates = productionRates(w);
  for (const r of RESOURCES) w.resources[r] += rates[r] * dt;
}

/** What one building makes per second at its current tier. */
export function outputOf(b: Building): Amounts {
  const k = CONFIG.outputGrowth ** (b.tier - 1);
  return scale(defOf(b.type).produces, k);
}

/** What the whole colony makes per second. */
export function productionRates(w: World): Record<Resource, number> {
  const total = { energy: 0, metal: 0, water: 0, food: 0 };
  for (const b of w.buildings) {
    if (b.status !== 'ok') continue;
    const out = outputOf(b);
    for (const r of RESOURCES) total[r] += out[r] ?? 0;
  }
  return total;
}

/** The price of the next building of this kind (more for each one already built). */
export function buildCost(w: World, type: BuildingType): Amounts {
  const owned = w.buildings.filter((b) => b.type === type).length;
  return scale(defOf(type).cost, CONFIG.buildCostGrowth ** owned, true);
}

/** The price of this building's next upgrade, or null at the top tier. */
export function upgradeCost(b: Building): Amounts | null {
  const def = defOf(b.type);
  if (b.tier >= def.maxTier) return null;
  return scale(def.upgradeCost, CONFIG.upgradeCostGrowth ** (b.tier - 1), true);
}

export function canAfford(w: World, cost: Amounts) {
  return RESOURCES.every((r) => w.resources[r] >= (cost[r] ?? 0));
}

export function buildingAt(w: World, tx: number, ty: number): Building | undefined {
  const size = CONFIG.map.size;
  if (tx < 0 || ty < 0 || tx >= size || ty >= size) return undefined;
  return w.tiles[ty * size + tx];
}

/** Whether every tile a building of this kind would cover (from tx, ty) is on the map and empty. */
export function canPlace(w: World, type: BuildingType, tx: number, ty: number) {
  const def = defOf(type);
  const size = CONFIG.map.size;
  for (let y = ty; y < ty + def.tilesHigh; y++)
    for (let x = tx; x < tx + def.tilesWide; x++) {
      if (x < 0 || y < 0 || x >= size || y >= size) return false;
      if (w.tiles[y * size + x] || w.slime[y * size + x]) return false;
    }
  return true;
}

/** Pays for and places a building. Returns false (and changes nothing) if it can't. */
export function tryBuild(w: World, type: BuildingType, tx: number, ty: number) {
  const cost = buildCost(w, type);
  if (!canPlace(w, type, tx, ty) || !canAfford(w, cost)) return false;
  pay(w, cost);
  place(w, type, tx, ty);
  w.sounds.push('sfx.build');
  return true;
}

/** Pays for and does a building's next upgrade. Returns false if it can't. */
export function tryUpgrade(w: World, b: Building) {
  const cost = upgradeCost(b);
  if (!cost || !canAfford(w, cost) || b.status !== 'ok') return false;
  pay(w, cost);
  b.tier++;
  w.sounds.push('sfx.build');
  return true;
}

function place(w: World, type: BuildingType, tx: number, ty: number) {
  const b: Building = { type, tx, ty, tier: 1, hp: defOf(type).hitPoints, status: 'ok', statusLeft: 0 };
  w.buildings.push(b);
  forTiles(b, (i) => (w.tiles[i] = b));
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
  for (const v of w.vents) {
    v.growIn -= dt;
    while (v.growIn <= 0) {
      grow(w, v);
      v.growIn += cfg.secondsPerTile;
    }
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
      }
      continue;
    }
    b.statusLeft -= dt;
    if (b.statusLeft > 0) continue;
    if (b.status === 'overgrown') {
      b.status = 'consumed';
      b.statusLeft = cfg.consumeTime;
    } else {
      destroy(w, b);
    }
  }
}

/** Puts a new vent on a random empty tile far enough from the Command Module. Gives up quietly if it can't find one. */
function addVent(w: World) {
  const size = CONFIG.map.size;
  const mid = Math.floor(size / 2);
  const min = CONFIG.slime.minTilesFromStart;
  for (let tries = 0; tries < 200; tries++) {
    const tx = Math.floor(Math.random() * size);
    const ty = Math.floor(Math.random() * size);
    const i = ty * size + tx;
    if (Math.hypot(tx - mid, ty - mid) < min || w.tiles[i] || w.slime[i]) continue;
    w.slime[i] = 1;
    w.vents.push({ tx, ty, patch: [i], growIn: CONFIG.slime.secondsPerTile });
    return;
  }
}

/** Spreads a vent's patch onto one empty tile next to it (a few random tries; a boxed-in patch just waits). */
function grow(w: World, v: Vent) {
  const size = CONFIG.map.size;
  const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let tries = 0; tries < 12; tries++) {
    const from = v.patch[Math.floor(Math.random() * v.patch.length)];
    const [dx, dy] = sides[Math.floor(Math.random() * 4)];
    const x = (from % size) + dx;
    const y = Math.floor(from / size) + dy;
    if (x < 0 || y < 0 || x >= size || y >= size) continue;
    const i = y * size + x;
    if (w.slime[i] || w.tiles[i]) continue;
    w.slime[i] = 1;
    v.patch.push(i);
    return;
  }
}

/** How many slime tiles touch the building's sides. */
function slimeTouching(w: World, b: Building) {
  const def = defOf(b.type);
  const size = CONFIG.map.size;
  let n = 0;
  const check = (x: number, y: number) => {
    if (x >= 0 && y >= 0 && x < size && y < size && w.slime[y * size + x]) n++;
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
}

/** Calls fn with the index of every tile the building covers. */
function forTiles(b: Building, fn: (i: number) => void) {
  const def = defOf(b.type);
  for (let y = b.ty; y < b.ty + def.tilesHigh; y++)
    for (let x = b.tx; x < b.tx + def.tilesWide; x++) fn(y * CONFIG.map.size + x);
}
