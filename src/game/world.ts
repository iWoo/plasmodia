// The game's rules. No drawing, sound or keyboard here, so they can be tested alone.

import {
  CHIP_TYPES, CONFIG, RESOURCES, type Amounts, type BuildingDef, type BuildingType, type ChipDef, type ChipKind,
  type Resource,
} from './config';
import { isObstacle, makeTerrain } from './terrain';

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
  resources: Record<Resource, number>;
  buildings: Building[];
  /** Which building covers each tile (index: ty * size + tx). */
  tiles: (Building | undefined)[];
  /** What the ground is on each tile: see TERRAIN in terrain.ts (same index as tiles). */
  terrain: Uint8Array;
  /** 1 where a tile is covered in slime (same index as tiles). */
  slime: Uint8Array;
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
    terrain: makeTerrain(),
    slime: new Uint8Array(size * size),
    vents: [],
    nextVentIn: CONFIG.slime.newVentEvery,
    chips: [],
    sockets: Object.fromEntries(CHIP_TYPES.map((t) => [t, new Array(CONFIG.startChipSlots).fill(null)])),
    research: null,
    researched: { yield: 0, cost: 0, durability: 0 },
    nextChipId: 1,
    stats: { built: 0, lost: 0, highestTier: 1, peakRate: 0, gathered: 0 },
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
  updateResearch(w, dt);
  const rates = productionRates(w);
  let total = 0;
  for (const r of RESOURCES) {
    w.resources[r] += rates[r] * dt;
    total += rates[r];
  }
  w.stats.gathered += total * dt;
  w.stats.peakRate = Math.max(w.stats.peakRate, total);
}

/** What one building makes per second at its current tier, with its type's chips. */
export function outputOf(w: World, b: Building): Amounts {
  const k = CONFIG.outputGrowth ** (b.tier - 1) * (1 + chipBonus(w, b.type, 'yield'));
  return scale(defOf(b.type).produces, k);
}

/** Most hit points this building can have (its type's durability chips add more). */
export function maxHp(w: World, b: Building) {
  return defOf(b.type).hitPoints * (1 + chipBonus(w, b.type, 'durability'));
}

/** What the whole colony makes per second. */
export function productionRates(w: World): Record<Resource, number> {
  const total = { energy: 0, metal: 0, water: 0, food: 0 };
  for (const b of w.buildings) {
    if (b.status !== 'ok') continue;
    const out = outputOf(w, b);
    for (const r of RESOURCES) total[r] += out[r] ?? 0;
  }
  return total;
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
      const i = y * size + x;
      if (w.tiles[i] || w.slime[i] || isObstacle(w.terrain[i])) return false;
    }
  return true;
}

/** Pays for and places a building. Returns false (and changes nothing) if it can't. */
export function tryBuild(w: World, type: BuildingType, tx: number, ty: number) {
  const cost = buildCost(w, type);
  if (atLimit(w, type) || !canPlace(w, type, tx, ty) || !canAfford(w, cost)) return false;
  pay(w, cost);
  place(w, type, tx, ty);
  w.stats.built++;
  w.sounds.push('sfx.build');
  return true;
}

/** Pays for and does a building's next upgrade. Returns false if it can't. */
export function tryUpgrade(w: World, b: Building) {
  const cost = upgradeCost(w, b);
  if (!cost || !canAfford(w, cost) || b.status !== 'ok') return false;
  pay(w, cost);
  b.tier++;
  w.stats.highestTier = Math.max(w.stats.highestTier, b.tier);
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
    if (Math.hypot(tx - mid, ty - mid) < min || w.tiles[i] || w.slime[i] || isObstacle(w.terrain[i])) continue;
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
    if (w.slime[i] || w.tiles[i] || isObstacle(w.terrain[i])) continue;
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
  w.stats.lost++;
}

/** Calls fn with the index of every tile the building covers. */
function forTiles(b: Building, fn: (i: number) => void) {
  const def = defOf(b.type);
  for (let y = b.ty; y < b.ty + def.tilesHigh; y++)
    for (let x = b.tx; x < b.tx + def.tilesWide; x++) fn(y * CONFIG.map.size + x);
}

// ---------- Research lab and chips ----------

export const chipDef = (kind: ChipKind): ChipDef => CONFIG.chips[kind];

/** The colony's lab, if it has one. */
export function labOf(w: World) {
  return w.buildings.find((b) => b.type === 'lab');
}

/** Whether there's a lab that works (not overgrown by slime). */
export function labWorks(w: World) {
  return labOf(w)?.status === 'ok';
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
  of.forEach((b, i) => {
    const after = maxHp(w, b);
    b.hp = Math.min(after, Math.max(1, b.hp + after - before[i]));
  });
}
