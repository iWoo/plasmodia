// What a save of this game holds: turns the world into text and back. Where the text is kept
// (the latest save, backups, making room) is engine/saves.ts.
//
// Text (JSON) with a version number, so older saves can still be read after the game changes.
// A planet's land (its terrain, heights and cold pattern) never changes, so it's stored once, apart
// (in two copies), and the saves and backups on that planet only name it (landId).

import { markGoals } from './goals';
import { PROTOCOL_STEPS } from './protocol';
import { START_PHASE } from './sun';
import { GAME_ID } from '../engine/settings';
import { isRuns, packRuns, unpackRuns } from '../engine/pack';
import { SaveStore } from '../engine/saves';
import { CHIP_KINDS, CHIP_TYPES, CONFIG, RESOURCES, TECH_KINDS, type BuildingType, type ChipKind, type TechKind } from './config';
import { addHeatVents, addWrecks, climateOf, createWorld, defOf, mapHeight, maxHp, rebuildCaches, spinNow, type Building, type Chip, type Drone, type Salvage, type Vent, type World } from './world';
import { readLog } from './messages';
import { readOrbiter } from './orbiter';
import { readCounts, readHistory } from './history';
import { newPollution, recoveryIndex } from './recovery';
import { readWeather } from './weather';
import { prepareIce, settleIce } from './ice';
import { TERRAIN, isObstacle, makeTerrain, mountainAt } from './terrain';
import { GLOBE_H, MAP_H, MAP_W, POLE_ROWS, START_TILE, tileIndex } from './grid';
import { isPackedPatch, packPatches, unpackPatch } from './slimePack';

/** Whether something read from a save looks like a drone (see world.ts Drone). */
function isDrone(d: unknown): d is Drone {
  const x = d as Drone;
  return !!x && typeof x === 'object' && ['home', 'out', 'work', 'back'].includes(x.phase) &&
    [x.start, x.dur, x.toX, x.toY, x.bend, x.load].every((v) => typeof v === 'number' && Number.isFinite(v));
}

/** The two buildings the Climate Regulator used to be. */
const OLD_CLIMATE = new Set<string | undefined>(['heater', 'cooler']);

/** Kinds of chip there used to be, and the kind each is now. */
const OLD_CHIPS: Record<string, ChipKind> = { yield: 'learning', cost: 'efficient', durability: 'armoured' };

/** Raise this when the save format changes in a way old saves need converting for (see fromSave). */
const SAVE_VERSION = 2;
/**
 * Which kind of planet saves have. Raised when a change needs a fresh planet (e.g. a new kind of
 * terrain): an older save's expedition is then ended (it goes in the expedition log) and a new one starts.
 * Raised so far: 2 = terrain with heights; 3 = the whole planet as the map (poles included).
 */
export const PLANET_VERSION = 3;

/** Where the camera was, so the game reopens looking at the same spot. */
export interface View {
  camX: number;
  camY: number;
  zoomIndex: number;
  /** The zoom step itself (zoomIndex can point somewhere else once steps are added). Older saves didn't have it. */
  zoomStep?: number;
  /** Game pixels per tile when it was saved (camX/camY are in game pixels). Older saves didn't have it: they used 16. */
  tileSize?: number;
}

/** What the list of backups says about a save: the build that made it, and the expedition's spin and time of day (none between expeditions). */
export interface SaveAbout {
  build: number;
  spin: { day: number; time: number } | null;
}

export const aboutNow = (w: World): SaveAbout => ({ build: Number(__BUILD__), spin: w.landing ? null : spinNow(w) });

/** That, as read from a stored save, or null if it isn't there. */
export function readAbout(about: unknown): SaveAbout | null {
  const { build, spin } = (about ?? {}) as Partial<SaveAbout>;
  if (!Number.isFinite(build)) return null;
  return { build: build!, spin: spin && Number.isFinite(spin.day) && Number.isFinite(spin.time) ? spin : null };
}

/** What goes into storage. */
interface SaveData {
  version: number;
  /** See PLANET_VERSION (older saves: 1). */
  planetVersion?: number;
  /** The same, as older saves call it. */
  run?: number;
  /** When it was saved (milliseconds since 1970, as Date.now()). */
  savedAt: number;
  /** When the last backup was made. */
  lastBackupAt: number;
  /** For the list of backups. Saves up to v419: none. */
  about?: SaveAbout;
  /** The planet's land, stored apart (see Land). Older saves, or if it couldn't be stored: none, and it's in `world` instead. (Kept before `world`, near the start: SaveStore looks for it there.) */
  landId?: string;
  view: View;
  world: {
    time: number;
    /** Time of day, 0 -> 1 (older saves: mid-morning at the start). */
    dayPhase?: number;
    resources: Record<string, number>;
    buildings: Building[];
    // (One value per tile is saved as packed runs: see packRuns. Older saves: one bit or byte per tile, as base64 text.)
    /** Slime tiles (only those in no vent's patch, when the patches are packed with slimePack.ts; the same for slimeFrom). */
    slime: string;
    /** Which neighbour each slime tile grew from (older saves: a list of tile index * 5 + direction, or none). */
    slimeFrom?: string | number[];
    /** Ice and meltwater pools, one bit per tile, as base64 text, and the planet's temperature (older saves: none, so the ice settles where it wants to be). */
    ice?: string;
    pools?: string;
    temperature?: number;
    /** What still pollutes the planet (older saves: all of it). */
    pollution?: Partial<World['pollution']>;
    /** Heatwaves and cold snaps (older saves: none yet). */
    weather?: World['weather'];
    /** The surface (TERRAIN numbers), one byte per tile, as base64 text. Older saves don't have it. */
    terrain?: string;
    /** The polar regions beyond the map (older saves: made from the map's edges). */
    poles?: string;
    /** Every tile's height level, whole planet (older saves don't have it: they get a new planet). */
    height?: string;
    /** This planet's cold pattern (older saves: 0). */
    coldSeed?: number;
    /** The map's size in tiles when saved. Older saves didn't have it: their map was 255 x 255. */
    mapWidth?: number;
    mapHeight?: number;
    /** The patch: tile indexes, in the order they grew, and where each grew from (slimePack.ts; older saves: 3 bytes each, or a list). */
    vents: (Omit<Vent, 'patch'> & { patch: string | number[] })[];
    nextVentIn: number;
    chips: Chip[];
    sockets: Partial<Record<string, (Chip | null)[]>>;
    research: World['research'];
    researched: Partial<Record<string, number>>;
    /** Resources each building type has made (older saves: none). */
    madeBy?: Partial<Record<string, number>>;
    /** Technologies researched (older saves: none). */
    techs?: string[];
    /** Geothermal vents (older saves: none, so they get new ones). */
    heatVents?: World['heatVents'];
    wakeDay?: number;
    wakesToday?: number;
    nextChipId: number;
    stats: World['stats'];
    /** Wrecks and ruins (older saves: none, so they get new wrecks). */
    salvage?: Salvage[];
    /** Where the current Command Center was set down (older saves: where it stands). */
    home?: { tx: number; ty: number };
    /** Command Centers this planet has had (older saves: 1). */
    expeditionCount?: number;
    /** The same, as older saves call it. */
    lives?: number;
    /** The ship's Command Centers, and where it waits between expeditions (older saves: one is under way, one missing from the rack). */
    rack?: number[];
    landing?: { tx: number; ty: number } | null;
    /** The landing sites to choose from between expeditions (older saves: found again). */
    sites?: { tx: number; ty: number }[];
    /** The orbiter's upgrades (older saves: none, but for the ones that used to be research). */
    orbiter?: World['orbiter'];
    /** Seconds this planet has been scanned for (older saves: none, so the scans start). */
    scanned?: number;
    /** The Command Center's messages (older saves: none). */
    log?: World['log'];
    /** How the recovery went, spin by spin (older saves: none, so it begins now). */
    history?: World['history'];
    /** How big a unit of resource is (older saves: 1; since amounts were made whole numbers, RESOURCE_UNITS). */
    units?: number;
    /** Each resource's income cycle. Older saves don't have it. */
    income?: Partial<Record<string, { elapsed: number; pending: number }>>;
  };
}

/** A save that was read back: the world, the view, and save bookkeeping. */
export interface Loaded {
  world: World;
  view: View | null;
  savedAt: number;
  lastBackupAt: number;
  /** Which kind of planet it has (see PLANET_VERSION). */
  planetVersion: number;
}

// ---------- Writing ----------

/**
 * Resource amounts were scaled up 20 times so prices, caps and rates are whole numbers. Saves
 * note the unit, so older ones (unit 1) are scaled up on loading.
 */
const RESOURCE_UNITS = 20;

/** What never changes on a planet, packed (see SaveData.world for each). */
type Land = Required<Pick<SaveData['world'], 'terrain' | 'poles' | 'height' | 'coldSeed'>>;

/** Where saves are kept: the latest, its backups, and each planet's land once (engine/saves.ts). */
export const saves = new SaveStore<Loaded>({ id: GAME_ID, backupsKept: () => CONFIG.save.backupsKept, read: fromSaveText, shared: 'land' });

const packLand = (w: World): Land => ({ terrain: packRuns(w.terrain), poles: packRuns(w.poles), height: packRuns(w.planetHeight), coldSeed: w.coldSeed });

/** Turns the world into save text. Its land is stored apart, if it isn't yet (`landInside`: it goes in the text instead, for a file). */
export function toSaveText(w: World, view: View, savedAt: number, lastBackupAt: number, landInside = false): string {
  const landId = landInside ? null : saves.storeShared(w.terrain, () => JSON.stringify(packLand(w)));
  const slime = packPatches(w.vents.map((v) => v.patch), w.slime, w.slimeFrom, MAP_W, MAP_H);
  const data: SaveData = {
    version: SAVE_VERSION,
    planetVersion: PLANET_VERSION,
    savedAt,
    lastBackupAt,
    ...(landId && { landId }),
    about: aboutNow(w),
    view: { ...view, tileSize: CONFIG.map.tileSize },
    world: {
      time: w.time,
      dayPhase: w.dayPhase,
      resources: { ...w.resources },
      buildings: w.buildings.map((b) => ({ ...b })),
      slime: packRuns(slime.loose),
      slimeFrom: packRuns(slime.looseFrom),
      ice: packRuns(w.ice),
      pools: packRuns(w.pools),
      temperature: w.temperature,
      pollution: { ...w.pollution, water: w.pollution.water.map((p) => Math.ceil(p * 1e6) / 1e6) },
      weather: w.weather,
      ...(landId ? null : packLand(w)),
      mapWidth: MAP_W,
      mapHeight: MAP_H,
      vents: w.vents.map((v, n) => ({ ...v, patch: slime.patches[n] })),
      nextVentIn: w.nextVentIn,
      chips: w.chips,
      sockets: w.sockets,
      research: w.research,
      researched: w.researched,
      madeBy: w.madeBy,
      techs: w.techs,
      heatVents: w.heatVents,
      wakeDay: w.wakeDay,
      wakesToday: w.wakesToday,
      nextChipId: w.nextChipId,
      stats: w.stats,
      salvage: w.salvage,
      home: w.home,
      expeditionCount: w.expeditionCount,
      rack: w.rack,
      landing: w.landing,
      sites: w.sites,
      orbiter: w.orbiter,
      scanned: w.scanned,
      log: w.log,
      history: w.history,
      units: RESOURCE_UNITS,
      income: w.income,
    },
  };
  return JSON.stringify(data);
}

// ---------- Reading ----------

/** Rebuilds a world from save text. Returns null if the text isn't a save this game can read. */
export function fromSaveText(text: string): Loaded | null {
  try {
    const data = JSON.parse(text) as SaveData;
    if (typeof data !== 'object' || !data || typeof data.version !== 'number' || data.version > SAVE_VERSION) return null;
    // (Its land comes from its own place. If that's gone, the field station and progress are kept on a new surface, as for the oldest saves.)
    const land = data.landId ? saves.readShared(data.landId) : null;
    const s: SaveData['world'] = land ? { ...data.world, ...(JSON.parse(land) as Land) } : data.world;
    const count = MAP_W * MAP_H;
    // Saves from before resource amounts were made whole numbers: everything held is scaled up to match.
    const units = RESOURCE_UNITS / num(s.units, 1);
    // A save from a map of another size: everything moves so the middle of its map lands on the
    // middle of this one (where the Command Center starts), and anything that falls off is dropped.
    const oldW = num(s.mapWidth, 255);
    const oldH = num(s.mapHeight, 255);
    const sameMap = oldW === MAP_W && oldH === MAP_H;
    const moveX = START_TILE.tx - Math.floor(oldW / 2);
    const moveY = START_TILE.ty - Math.floor(oldH / 2);
    /** An old tile index -> this map's, or -1 if it's off this map. */
    const moved = (i: number) => (sameMap ? i : tileIndex((i % oldW) + moveX, Math.floor(i / oldW) + moveY));
    // Start from a fresh world for anything the save doesn't have (e.g. things added to the game since),
    // but without the fresh world's random vents and starting building.
    // (An empty surface for now: it's filled in below, from the save or made new.)
    const w = createWorld({
      map: new Uint8Array(count),
      poles: new Uint8Array(MAP_W * POLE_ROWS * 2),
      height: new Uint8Array(MAP_W * GLOBE_H),
      coldSeed: 0,
    });
    w.buildings = [];
    w.tiles = new Array(count);
    w.vents = [];
    w.salvage = [];

    w.time = num(s.time, 0);
    w.dayPhase = Math.min(1, Math.max(0, num(s.dayPhase, START_PHASE))) % 1;
    for (const r of RESOURCES) w.resources[r] = s.resources?.[r] === undefined ? w.resources[r] : num(s.resources[r], 0) * units;

    for (const b of s.buildings ?? []) {
      if (OLD_CLIMATE.has(b.type)) b.type = 'climate';
      if (!(b.type in CONFIG.buildings)) continue; // A building type that no longer exists.
      const def = defOf(b.type);
      const tx = num(b.tx, -1) + (sameMap ? 0 : moveX);
      const ty = num(b.ty, -1) + (sameMap ? 0 : moveY);
      if (tx < 0 || ty < 0 || tx >= MAP_W || ty + def.tilesHigh > MAP_H) continue;
      const building: Building = {
        type: b.type,
        tx,
        ty,
        tier: Math.min(def.maxTier, Math.max(1, num(b.tier, 1))),
        hp: num(b.hp, def.hitPoints),
        status: b.status === 'overgrown' || b.status === 'consumed' ? b.status : 'ok',
        statusLeft: num(b.statusLeft, 0),
        // (Older saves didn't have building work: their buildings are finished.)
        buildLeft: Math.max(0, num(b.buildLeft, 0)),
        unpaid: !!b.unpaid,
        cutOff: b.cutOff === undefined ? undefined : Math.max(0, num(b.cutOff, 0)),
        // (Older saves didn't count the metal spent: at least what the first one costs.)
        spent: b.spent === undefined ? def.cost.metal ?? 0 : Math.max(0, num(b.spent, 0) * units),
        // (In older saves it could warm or cool: both are on.)
        mode: def.climate ? (b.mode === 'off' || b.mode === 'auto' ? b.mode : 'on') : undefined,
        runLeft: def.climate && b.mode === 'auto' ? Math.max(0, num(b.runLeft, 0)) : undefined,
        defend: def.salvageRange && b.defend ? true : undefined,
        laserOff: b.type === CONFIG.startBuilding && b.laserOff ? true : undefined,
        idle: def.salvageRange ? Math.max(0, num(b.idle, 0)) : undefined,
        paused: def.shot && b.paused ? true : undefined,
        wait: def.shot && b.wait !== undefined ? Math.min(def.shot.every, Math.max(0, num(b.wait, def.shot.every))) : undefined,
        // A Salvager's drones mid-trip (older saves: none, so they start at home).
        drones: (def.salvageRange || b.type === CONFIG.startBuilding) && Array.isArray(b.drones) ? b.drones.filter(isDrone).map((d) => ({ ...d, target: d.target ? { tx: num(d.target.tx, 0), ty: num(d.target.ty, 0) } : null, shots: d.shots === undefined ? undefined : Math.max(0, num(d.shots, 0)), beam: undefined })) : undefined,
      };
      w.buildings.push(building);
      for (let y = ty; y < ty + def.tilesHigh; y++) for (let x = tx; x < tx + def.tilesWide; x++) w.tiles[tileIndex(x, y)] = building;
    }

    const oldSlime = unpackBits(String(s.slime ?? ''), oldW * oldH);
    w.slime = new Uint8Array(count);
    oldSlime.forEach((on, i) => {
      const j = moved(i);
      if (on && j >= 0) w.slime[j] = 1;
    });
    w.slimeFrom = new Uint8Array(count);
    if (typeof s.slimeFrom === 'string') {
      const from = unpackRuns(s.slimeFrom, oldW * oldH);
      from?.forEach((dir, i) => {
        const j = dir && dir < 5 ? moved(i) : -1;
        if (j >= 0 && w.slime[j]) w.slimeFrom[j] = dir;
      });
    }
    for (const n of Array.isArray(s.slimeFrom) ? s.slimeFrom : []) {
      if (!Number.isInteger(n) || n < 0) continue;
      const i = Math.floor(n / 5);
      const j = i < oldW * oldH ? moved(i) : -1;
      if (j >= 0 && w.slime[j]) w.slimeFrom[j] = n % 5;
    }
    for (const v of s.vents ?? []) {
      let tiles: number[];
      if (isPackedPatch(v.patch)) {
        // (Damaged: this throws, and a backup is loaded instead.)
        const p = unpackPatch(v.patch, oldW, oldH);
        tiles = p.tiles;
        p.tiles.forEach((i, k) => {
          const j = moved(i);
          if (j < 0) return;
          w.slime[j] = 1;
          w.slimeFrom[j] = p.from[k];
        });
      } else tiles = typeof v.patch === 'string' ? unpackIndexes(v.patch) : v.patch ?? [];
      const patch = tiles.filter((i) => Number.isInteger(i) && i >= 0 && i < oldW * oldH).map(moved).filter((i) => i >= 0);
      const tx = num(v.tx, 0) + (sameMap ? 0 : moveX);
      const ty = num(v.ty, 0) + (sameMap ? 0 : moveY);
      // (Older saves: no geothermal vents reached yet.)
      const food = (Array.isArray(v.food) ? v.food : []).filter((i) => Number.isInteger(i) && i >= 0 && i < oldW * oldH).map(moved).filter((i) => i >= 0);
      if (patch.length && tileIndex(tx, ty) >= 0) w.vents.push({ tx: tx % MAP_W, ty, patch, growIn: num(v.growIn, CONFIG.slime.secondsPerTile), food, hits: Math.max(0, num(v.hits, 0)), sealed: v.sealed ? true : undefined });
    }
    w.nextVentIn = num(s.nextVentIn, CONFIG.slime.newVentEvery);

    // Saves from before mountains and lakes keep the fresh world's new surface, cleared
    // wherever the field station or the slime already is.
    // A save from a map of another size also gets the new surface (the old one doesn't fit, or join up across the seam).
    // (Saves from before heights also get a new surface: there's no way to tell their heights.)
    const terrain = sameMap && typeof s.terrain === 'string' ? unpackBytes(s.terrain, count) : null;
    const height = typeof s.height === 'string' ? unpackRaw(s.height, MAP_W * GLOBE_H) : null;
    const poles = typeof s.poles === 'string' ? unpackBytes(s.poles, MAP_W * POLE_ROWS * 2) : null;
    if (terrain && height && poles) {
      w.terrain = terrain;
      w.poles = poles;
      w.planetHeight = height;
      w.height = mapHeight(height);
      w.coldSeed = num(s.coldSeed, 0);
    } else {
      const planet = makeTerrain();
      w.terrain = planet.map;
      w.poles = planet.poles;
      w.planetHeight = planet.height;
      w.height = mapHeight(planet.height);
      w.coldSeed = planet.coldSeed;
      for (let i = 0; i < count; i++)
        if (isObstacle(w.terrain[i]) && (w.tiles[i] || w.slime[i])) w.terrain[i] = TERRAIN.ground;
    }
    // Geothermal vents: the saved ones on the saved surface; otherwise (older saves, or a new surface) new ones.
    const heat = terrain && height && poles && Array.isArray(s.heatVents) ? s.heatVents : null;
    if (heat) {
      w.heatVents = heat
        // (Older saves didn't keep how each one started: as it is now.)
        .map((h) => ({ tx: num(h.tx, -1), ty: num(h.ty, -1), awake: !!h.awake, startAwake: typeof h.startAwake === 'boolean' ? h.startAwake : !!h.awake }))
        .filter((h) => tileIndex(h.tx, h.ty) >= 0 && h.tx < MAP_W && !isObstacle(w.terrain[h.ty * MAP_W + h.tx]));
    } else addHeatVents(w);
    w.wakeDay = num(s.wakeDay, 0);
    w.wakesToday = num(s.wakesToday, 0);

    const command = w.buildings.find((b) => b.type === CONFIG.startBuilding);
    w.home = s.home && tileIndex(num(s.home.tx, -1), num(s.home.ty, -1)) >= 0 ? { tx: s.home.tx, ty: s.home.ty } : command ? { tx: command.tx, ty: command.ty } : { ...START_TILE };
    w.expeditionCount = Math.max(1, num(s.expeditionCount ?? s.lives, 1));
    if (Array.isArray(s.rack)) w.rack = w.rack.map((_, i) => Math.min(1, Math.max(0, num(s.rack![i], 0))));
    w.landing = s.landing && tileIndex(num(s.landing.tx, -1), num(s.landing.ty, -1)) >= 0 ? { tx: s.landing.tx, ty: s.landing.ty } : null;
    // Wrecks and ruins: the saved ones on the saved surface; otherwise (older saves, or a new surface) new wrecks.
    if (terrain && height && poles && Array.isArray(s.salvage)) {
      const kinds = ['ruin', ...Object.keys(CONFIG.salvage.wrecks)];
      w.salvage = s.salvage
        .map((x) => (OLD_CLIMATE.has(x.ruinOf) ? { ...x, ruinOf: 'climate' as const } : x))
        .filter((x) => kinds.includes(x.kind) && (x.kind !== 'ruin' || (x.ruinOf ?? '') in CONFIG.buildings))
        // (Older saves' wrecks lie straight: no angle.)
        .map((x) => ({ ...x, tx: num(x.tx, -1), ty: num(x.ty, -1), metal: num(x.metal, 0) * units, full: num(x.full, 1) * units, angle: x.angle === undefined ? undefined : num(x.angle, 0) }))
        .filter((x) => x.metal > 0 && tileIndex(x.tx, x.ty) >= 0);
    } else {
      rebuildCaches(w);
      addWrecks(w);
    }

    // (Chips of a kind there used to be: the closest one now.)
    const kindNow = (k: unknown) => OLD_CHIPS[String(k)] ?? k;
    for (const c of [...(s.chips ?? []), ...Object.values(s.sockets ?? {}).flat()] as (Chip | null)[]) {
      const kind = c && OLD_CHIPS[c.kind];
      if (kind) Object.assign(c, { kind, strength: CONFIG.chips[kind].strength });
      // (The weather chips used to protect, and save a tenth of the upkeep: their strength means something else now.)
      if ((c?.kind === 'heatshield' || c?.kind === 'insulated') && c.strength === 0.1) c.strength = CONFIG.chips[c.kind].strength;
    }
    // (Older saves: the one project of the only lab, or null.)
    const projects = (Array.isArray(s.research) ? s.research : [s.research]).filter((p) => p && typeof p === 'object').map((p) => ({ ...p, kind: kindNow(p.kind) as ChipKind | TechKind }));
    const isChip = (c: unknown): c is Chip =>
      !!c && typeof c === 'object' && CHIP_KINDS.includes((c as Chip).kind) && typeof (c as Chip).id === 'number';
    w.chips = (s.chips ?? []).filter(isChip);
    for (const type of CHIP_TYPES) {
      const saved = s.sockets?.[type] ?? [];
      // The slots it had open (at least the starting number; at most the most there can be); a
      // chip whose slot no longer exists goes back to the store.
      const slots = w.sockets[type] as (Chip | null)[];
      while (slots.length < Math.min(saved.length, CONFIG.chipSlots.shown)) slots.push(null);
      saved.forEach((c, i) => {
        if (!isChip(c)) return;
        if (i < slots.length) slots[i] = c;
        else w.chips.push(c);
      });
    }
    for (const type of CHIP_TYPES) {
      const made = num(s.madeBy?.[type], 0) * units;
      if (made > 0) w.madeBy[type] = made;
    }
    const known = (k: unknown): k is ChipKind | TechKind => CHIP_KINDS.includes(k as ChipKind) || TECH_KINDS.includes(k as TechKind);
    w.research = projects.filter((p) => known(p.kind)).map((p, i) => ({ kind: p.kind, left: num(p.left, 0), line: num(p.line, i) }));
    w.techs = (Array.isArray(s.techs) ? s.techs : []).filter((k): k is TechKind => TECH_KINDS.includes(k as TechKind));
    // (Research under way on one of the kinds that moved to the orbiter counts as done: it was paid for.)
    w.orbiter = readOrbiter(s.orbiter, [...(Array.isArray(s.techs) ? s.techs : []), ...projects.map((p) => p.kind)], w.expeditionCount - 1);
    // (Older saves: a player past the first ten minutes doesn't need the protocol's first steps.)
    if (!Array.isArray(s.orbiter?.protocol) && (w.time > 600 || w.expeditionCount > 1)) w.orbiter.protocol = [...PROTOCOL_STEPS];
    w.scanned = Math.max(0, num(s.scanned, 0));
    w.log = readLog(s.log);
    w.history = readHistory(s.history, w.expeditionCount);
    w.sites = w.landing && Array.isArray(s.sites) ? s.sites.map((p) => ({ tx: num(p?.tx, -1), ty: num(p?.ty, -1) })).filter((p) => tileIndex(p.tx, p.ty) >= 0) : [];
    // (A building may have had more hit points when it was saved than its type has now.)
    for (const b of w.buildings) b.hp = Math.min(b.hp, maxHp(w, b));
    for (const k of CHIP_KINDS) w.researched[k] = num(s.researched?.[k], 0) + Object.keys(OLD_CHIPS).reduce((n, old) => n + (OLD_CHIPS[old] === k ? num((s.researched as Record<string, number> | undefined)?.[old], 0) : 0), 0);
    const highestId = Math.max(0, ...w.chips.map((c) => c.id), ...CHIP_TYPES.flatMap((t) => (w.sockets[t as BuildingType] ?? []).map((c) => c?.id ?? 0)));
    w.nextChipId = Math.max(num(s.nextChipId, 1), highestId + 1);
    // (Saves from before the expedition log have no stats: they start from zero.)
    const st = s.stats;
    w.stats = {
      built: num(st?.built, 0),
      lost: num(st?.lost, 0),
      highestTier: num(st?.highestTier, Math.max(1, ...w.buildings.map((b) => b.tier))),
      peakRate: num(st?.peakRate, 0) * units,
      gathered: num(st?.gathered, 0) * units,
      cleared: num(st?.cleared, 0),
      // (Older saves only counted all of them.)
      chips: num(st?.chips, CHIP_KINDS.reduce((n, k) => n + w.researched[k], 0)),
      taught: num(st?.taught, 0),
      startedAt: Math.min(w.time, num(st?.startedAt, 0)),
      advice: num(st?.advice, 0),
      advisedAt: Math.min(w.time, num(st?.advisedAt, 0)),
      counts: readCounts(st?.counts),
      // (Older saves: counted from now on.)
      countedFrom: Math.min(w.time, num(st?.countedFrom, w.time)),
      recoveredFrom: num(st?.recoveredFrom, -1),
    };

    for (const r of RESOURCES) {
      const c = s.income?.[r];
      w.income[r] = { elapsed: Math.max(0, num(c?.elapsed, 0)), pending: num(c?.pending, 0) * units };
    }

    const v = data.view;
    // (Moved to the same spot if the tile size has changed since.)
    const ts = CONFIG.map.tileSize;
    const k = v ? ts / num(v.tileSize, 16) : 1;
    const shiftX = sameMap ? 0 : moveX * ts;
    const shiftY = sameMap ? 0 : moveY * ts;
    // The saved zoom step, or for older saves their place in the old list (which had one fewer step at the far end).
    const steps = CONFIG.camera.zoomSteps;
    const zoomIndex = v && typeof v.zoomStep === 'number'
      ? steps.reduce((best, s, i) => (Math.abs(s - v.zoomStep!) < Math.abs(steps[best] - v.zoomStep!) ? i : best), 0)
      : num(v?.zoomIndex, CONFIG.camera.startZoom - 1) + 1;
    const view = v && { camX: num(v.camX, 0) * k + shiftX, camY: num(v.camY, 0) * k + shiftY, zoomIndex };
    // Snow and frozen ground used to be kinds of ground; now they're ice that comes and goes (ice.ts).
    for (let i = 0; i < count; i++) {
      if (w.terrain[i] === TERRAIN.snow) w.terrain[i] = TERRAIN.mountain;
      else if (w.terrain[i] === TERRAIN.ice) w.terrain[i] = TERRAIN.ground;
      // (Which mountain steps can be built on may have changed since it was saved. Never under a building or slime.)
      if ((w.terrain[i] === TERRAIN.mountain || w.terrain[i] === TERRAIN.highland) && !w.tiles[i] && !w.slime[i]) w.terrain[i] = mountainAt(w.height[i]);
    }
    rebuildCaches(w);
    // The ice and pools as saved (on the same surface), or (older saves, a new surface) where it wants to be.
    w.temperature = num(s.temperature, CONFIG.ice.temperature);
    const dirt = (v: unknown) => Math.min(1, Math.max(0, num(v, 1)));
    // (One number for each body of water: older saves, and other land, start with all of them dirty.)
    const fresh = newPollution(w.terrain).water;
    const lakes: unknown = s.pollution?.water;
    w.pollution = { air: dirt(s.pollution?.air), soil: dirt(s.pollution?.soil), water: Array.isArray(lakes) && lakes.length === fresh.length ? lakes.map(dirt) : fresh, heat: dirt(s.pollution?.heat) };
    // (Older saves didn't note where the recovery was when the expedition began: as it is now.)
    if (w.stats.recoveredFrom < 0) w.stats.recoveredFrom = recoveryIndex(w);
    w.weather = readWeather(s.weather);
    w.ice = new Uint8Array(count);
    w.pools = new Uint8Array(count);
    if (terrain && height && poles && sameMap && typeof s.ice === 'string') {
      w.ice = unpackBits(s.ice, count);
      w.pools = unpackBits(String(s.pools ?? ''), count);
      prepareIce(w, climateOf(w));
    } else settleIce(w, climateOf(w));
    // (Older saves: the goals reached long ago aren't news.)
    if (!Array.isArray(s.orbiter?.goals)) markGoals(w);
    return { world: w, view, savedAt: num(data.savedAt, 0), lastBackupAt: num(data.lastBackupAt, Date.now()), planetVersion: num(data.planetVersion ?? data.run, 1) };
  } catch {
    return null;
  }
}

/** A finite number, or the fallback. */
function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

/** Older saves' patches: tile indexes, in order, 3 bytes each. */
function unpackIndexes(base64: string): number[] {
  const text = atob(base64);
  return Array.from({ length: Math.floor(text.length / 3) }, (_, k) => (text.charCodeAt(k * 3) << 16) | (text.charCodeAt(k * 3 + 1) << 8) | text.charCodeAt(k * 3 + 2));
}

/** Back from packRuns (or, older saves, one byte per tile). Anything that isn't a known surface becomes plain ground. Null if it's damaged. */
function unpackBytes(base64: string, count: number): Uint8Array | null {
  const known = new Set<number>(Object.values(TERRAIN));
  return unpackRaw(base64, count)?.map((t) => (known.has(t) ? t : TERRAIN.ground)) ?? null;
}

/** Back from packRuns (or, older saves, one byte per tile), as they were. Null if it's damaged. */
function unpackRaw(base64: string, count: number): Uint8Array | null {
  if (isRuns(base64)) return unpackRuns(base64, count);
  const text = atob(base64);
  return text.length === count ? Uint8Array.from(text, (c) => c.charCodeAt(0)) : null;
}

/** A 0 or 1 per tile, back from packRuns (or, older saves, one bit per tile). */
function unpackBits(base64: string, count: number): Uint8Array {
  if (isRuns(base64)) return unpackRuns(base64, count) ?? new Uint8Array(count);
  const tiles = new Uint8Array(count);
  const text = atob(base64);
  for (let i = 0; i < count; i++) if ((text.charCodeAt(i >> 3) >> (i & 7)) & 1) tiles[i] = 1;
  return tiles;
}
