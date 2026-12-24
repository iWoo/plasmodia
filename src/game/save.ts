// Saving and loading, in this browser's storage (localStorage).
//
// Storage holds:
//   save       the latest save (written every few minutes, and when the tab is hidden or closed)
//   backup.1   the newest backup ... backup.N the oldest (copies of earlier saves, made every 30 minutes)
//   land.<id>  a planet's land: its terrain, heights and cold pattern. They never change, so they're
//              written once, and the saves and backups on that planet only name it (landId)
//   land.<id>.copy  a second copy of it, in case the first is ever lost or damaged
// Each is text (JSON); saves have a version number, so older saves can still be read after the game changes.

import { START_PHASE } from './sun';
import { GAME_ID } from '../engine/settings';
import { CHIP_KINDS, CHIP_TYPES, CONFIG, RESOURCES, TECH_KINDS, type BuildingType, type ChipKind, type TechKind } from './config';
import { addHeatVents, addWrecks, climateOf, createWorld, defOf, mapHeight, maxHp, rebuildCaches, type Building, type Chip, type Drone, type Salvage, type Vent, type World } from './world';
import { readOrbiter } from './orbiter';
import { readWeather } from './weather';
import { prepareIce, settleIce } from './ice';
import { TERRAIN, isObstacle, makeTerrain, mountainAt } from './terrain';
import { GLOBE_H, MAP_H, MAP_W, POLE_ROWS, START_TILE, tileIndex } from './grid';
import { isPackedPatch, packPatches, toBase64, unpackPatch } from './slimePack';

/** Whether something read from a save looks like a drone (see world.ts Drone). */
function isDrone(d: unknown): d is Drone {
  const x = d as Drone;
  return !!x && typeof x === 'object' && ['home', 'out', 'work', 'back'].includes(x.phase) &&
    [x.start, x.dur, x.toX, x.toY, x.bend, x.load].every((v) => typeof v === 'number' && Number.isFinite(v));
}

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
  /** The planet's land, stored apart (see Land). Older saves, or if it couldn't be stored: none, and it's in `world` instead. (Kept before `world`, near the start: see landIdIn.) */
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

const key = (name: string) => `${GAME_ID}.${name}`;
const backupKey = (n: number) => key(`backup.${n}`);

function read(name: string): string | null {
  try {
    return localStorage.getItem(name);
  } catch {
    return null;
  }
}

/** Returns false if storage is blocked or full. */
function write(name: string, text: string): boolean {
  try {
    localStorage.setItem(name, text);
    return true;
  } catch {
    return false;
  }
}

// ---------- Writing ----------

/**
 * Resource amounts were scaled up 20 times so prices, caps and rates are whole numbers. Saves
 * note the unit, so older ones (unit 1) are scaled up on loading.
 */
const RESOURCE_UNITS = 20;

/** What never changes on a planet, packed (see SaveData.world for each). */
type Land = Required<Pick<SaveData['world'], 'terrain' | 'poles' | 'height' | 'coldSeed'>>;

const landKey = (id: string) => key(`land.${id}`);
const landCopyKey = (id: string) => `${landKey(id)}.copy`;
/** The lands already packed this session, by their terrain: which id each has. */
const landIds = new WeakMap<Uint8Array, string>();

const packLand = (w: World): Land => ({ terrain: packRuns(w.terrain), poles: packRuns(w.poles), height: packRuns(w.planetHeight), coldSeed: w.coldSeed });

/** A short id worked out from a text (a land's, or an exported file's): the same text always has the same one, and a damaged one doesn't match. */
export function textId(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x1234567;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x5bd1e995) ^ (b >>> 15);
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

/** Makes sure the planet's land is stored, and a second copy of it (if there's room). Returns its id, or null if it couldn't be. */
function storeLand(w: World): string | null {
  const known = landIds.get(w.terrain);
  if (known && read(landKey(known)) !== null && read(landCopyKey(known)) !== null) return known;
  const text = JSON.stringify(packLand(w));
  const id = textId(text);
  if (read(landKey(id)) !== text && !write(landKey(id), text)) return null;
  if (read(landCopyKey(id)) !== text) write(landCopyKey(id), text);
  landIds.set(w.terrain, id);
  return id;
}

/** A stored land, from whichever copy is good (the other is put right from it). Null if both are missing or damaged. */
function readLand(id: string): Land | null {
  const names = [landKey(id), landCopyKey(id)];
  const texts = names.map(read);
  const good = texts.find((t) => t !== null && textId(t) === id);
  if (!good) return null;
  names.forEach((name, i) => {
    if (texts[i] !== good) write(name, good);
  });
  return JSON.parse(good) as Land;
}

/** Which land some save text names, without reading all of it. */
const landIdIn = (text: string | null) => text?.slice(0, 400).match(/"landId":"(\w+)"/)?.[1];

/** Every place a save can be: the latest, the backups, and copies of damaged ones. */
const saveNames = () => [key('save'), ...Array.from({ length: CONFIG.save.backupsKept }, (_, i) => backupKey(i + 1))].flatMap((n) => [n, `${n}.damaged`]);

/** Removes the lands that no save names any more (`text`: save text about to be stored, which counts too). */
function dropOldLands(text = '') {
  try {
    const start = landKey('');
    const lands = Object.keys(localStorage).filter((k) => k.startsWith(start));
    if (lands.length < 2) return;
    const idOf = (k: string) => k.slice(start.length).replace(/\.copy$/, '');
    const used = new Set([text, ...saveNames().map(read)].map(landIdIn));
    for (const k of lands) if (!used.has(idOf(k))) localStorage.removeItem(k);
  } catch {
    // Storage blocked: nothing to tidy.
  }
}

/** Turns the world into save text. Its land is stored apart, if it isn't yet (`landInside`: it goes in the text instead, for a file). */
export function toSaveText(w: World, view: View, savedAt: number, lastBackupAt: number, landInside = false): string {
  const landId = landInside ? null : storeLand(w);
  const slime = packPatches(w.vents.map((v) => v.patch), w.slime, w.slimeFrom, MAP_W, MAP_H);
  const data: SaveData = {
    version: SAVE_VERSION,
    planetVersion: PLANET_VERSION,
    savedAt,
    lastBackupAt,
    ...(landId && { landId }),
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
      units: RESOURCE_UNITS,
      income: w.income,
    },
  };
  return JSON.stringify(data);
}

/**
 * Writes the save. If a backup is due, the save being replaced is first copied into
 * backup.1 (the others move down one, and the oldest is dropped).
 * If storage is full, room is made for it (see below). Returns false if storage still refused (blocked).
 */
export function writeSave(text: string, backupDue: boolean): boolean {
  if (backupDue) {
    const previous = read(key('save'));
    if (previous) pushBackup(previous);
  }
  if (write(key('save'), text)) {
    dropOldLands();
    return true;
  }
  // Storage is full: the save matters most, so copies of damaged saves go first, then the oldest backups, and last the second copy of the land.
  dropOldLands(text);
  const names = [key('save'), ...Array.from({ length: CONFIG.save.backupsKept }, (_, i) => backupKey(i + 1))];
  const spare = [...names.map((n) => `${n}.damaged`), ...names.slice(1).reverse(), ...[landIdIn(text)].flatMap((id) => (id ? [landCopyKey(id)] : []))];
  for (const name of spare) {
    if (read(name) === null) continue;
    localStorage.removeItem(name);
    dropOldLands(text);
    if (write(key('save'), text)) return true;
  }
  return false;
}

/** Keeps a stored save (e.g. 'loadLatest().from') as the newest backup, as it is. */
export function backupStored(name: string) {
  const text = read(name);
  if (text) pushBackup(text);
}

/** Erases the save, every backup, any copies of damaged ones, and the planets' lands. Returns false if storage is blocked. */
export function eraseSaves(): boolean {
  try {
    for (const name of saveNames()) localStorage.removeItem(name);
    for (const k of Object.keys(localStorage)) if (k.startsWith(landKey(''))) localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

/** Puts save text into backup.1, moving the others down one and dropping the oldest. Returns false if it couldn't be stored. */
export function pushBackup(text: string): boolean {
  const kept = CONFIG.save.backupsKept;
  for (let n = kept; n > 1; n--) {
    const older = read(backupKey(n - 1));
    if (older) write(backupKey(n), older);
  }
  return write(backupKey(1), text);
}

// ---------- Reading ----------

/** The latest save, or if that's missing or damaged, the newest backup that works. Null if there's nothing usable. */
export function loadLatest(): (Loaded & { from: string; damaged: string[] }) | null {
  const damaged: string[] = [];
  const names = [key('save'), ...Array.from({ length: CONFIG.save.backupsKept }, (_, i) => backupKey(i + 1))];
  for (const name of names) {
    const text = read(name);
    if (!text) continue;
    const loaded = fromSaveText(text);
    if (loaded) return { ...loaded, from: name, damaged };
    damaged.push(name);
    // Keep a copy of a damaged save, so it isn't lost when the game saves over it.
    write(`${name}.damaged`, text);
  }
  return null;
}

/** The backups that exist, newest first: which one (1 = newest) and when it was saved. */
export function listBackups(): { n: number; savedAt: number }[] {
  const list: { n: number; savedAt: number }[] = [];
  for (let n = 1; n <= CONFIG.save.backupsKept; n++) {
    const text = read(backupKey(n));
    if (!text) continue;
    try {
      list.push({ n, savedAt: Number(JSON.parse(text).savedAt) || 0 });
    } catch {
      // Damaged: not offered.
    }
  }
  return list;
}

/** One backup's text, if it exists. */
export function readBackup(n: number) {
  return read(backupKey(n));
}

/** Rebuilds a world from save text. Returns null if the text isn't a save this game can read. */
export function fromSaveText(text: string): Loaded | null {
  try {
    const data = JSON.parse(text) as SaveData;
    if (typeof data !== 'object' || !data || typeof data.version !== 'number' || data.version > SAVE_VERSION) return null;
    // (Its land comes from its own place. If that's gone, the field station and progress are kept on a new surface, as for the oldest saves.)
    const s: SaveData['world'] = data.landId ? { ...data.world, ...readLand(data.landId) } : data.world;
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
        // (Older saves didn't count the metal spent: at least what the first one costs.)
        spent: b.spent === undefined ? def.cost.metal ?? 0 : Math.max(0, num(b.spent, 0) * units),
        // A Salvager's drones mid-trip (older saves: none, so they start at home).
        drones: (def.salvageRange || b.type === CONFIG.startBuilding) && Array.isArray(b.drones) ? b.drones.filter(isDrone).map((d) => ({ ...d, target: d.target ? { tx: num(d.target.tx, 0), ty: num(d.target.ty, 0) } : null })) : undefined,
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
      if (patch.length && tileIndex(tx, ty) >= 0) w.vents.push({ tx: tx % MAP_W, ty, patch, growIn: num(v.growIn, CONFIG.slime.secondsPerTile), food });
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
    }
    if (s.research) s.research.kind = kindNow(s.research.kind) as ChipKind | TechKind;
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
    w.research = s.research && known(s.research.kind) ? { kind: s.research.kind, left: num(s.research.left, 0) } : null;
    w.techs = (Array.isArray(s.techs) ? s.techs : []).filter((k): k is TechKind => TECH_KINDS.includes(k as TechKind));
    // (Research under way on one of the kinds that moved to the orbiter counts as done: it was paid for.)
    w.orbiter = readOrbiter(s.orbiter, [...(Array.isArray(s.techs) ? s.techs : []), s.research?.kind]);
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
      startedAt: Math.min(w.time, num(st?.startedAt, 0)),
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
    w.weather = readWeather(s.weather);
    w.ice = new Uint8Array(count);
    w.pools = new Uint8Array(count);
    if (terrain && height && poles && sameMap && typeof s.ice === 'string') {
      w.ice = unpackBits(s.ice, count);
      w.pools = unpackBits(String(s.pools ?? ''), count);
      prepareIce(w, climateOf(w));
    } else settleIce(w, climateOf(w));
    return { world: w, view, savedAt: num(data.savedAt, 0), lastBackupAt: num(data.lastBackupAt, Date.now()), planetVersion: num(data.planetVersion ?? data.run, 1) };
  } catch {
    return null;
  }
}

/** A finite number, or the fallback. */
function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

/** What packed runs start with (never found in base64), to tell them from older saves. */
const RUNS = 'R:';
/** The same, for saves from before long runs were packed as one (each run was at most 16). */
const SHORT_RUNS = 'r:';
/**
 * One small number (0 to 15) per tile -> text: neighbouring tiles are mostly the same, so each
 * run alike is one byte: the number, and how many (1 to 15). For 16 or more, that part is 15, and
 * the rest of the count follows, 7 bits a byte (lowest first; the top bit: there's more).
 */
function packRuns(tiles: Uint8Array): string {
  const out: number[] = [];
  for (let i = 0; i < tiles.length; ) {
    let n = 1;
    while (i + n < tiles.length && tiles[i + n] === tiles[i]) n++;
    out.push((tiles[i] << 4) | (Math.min(n, 16) - 1));
    if (n >= 16) {
      let rest = n - 16;
      for (; rest > 127; rest >>= 7) out.push((rest & 127) | 128);
      out.push(rest);
    }
    i += n;
  }
  return RUNS + toBase64(out);
}

const isRuns = (text: string) => text.startsWith(RUNS) || text.startsWith(SHORT_RUNS);

/** Back from packRuns. Null if it's damaged. */
function unpackRuns(text: string, count: number): Uint8Array | null {
  const long = text.startsWith(RUNS);
  const runs = atob(text.slice(RUNS.length));
  const tiles = new Uint8Array(count);
  let at = 0;
  for (let k = 0; k < runs.length; k++) {
    const b = runs.charCodeAt(k);
    let n = (b & 15) + 1;
    if (long && n === 16) {
      let more = 128;
      for (let shift = 0; more & 128; shift += 7) {
        if (++k >= runs.length || shift > 21) return null;
        more = runs.charCodeAt(k);
        n += (more & 127) << shift;
      }
    }
    if (at + n > count) return null;
    tiles.fill(b >> 4, at, at + n);
    at += n;
  }
  return at === count ? tiles : null;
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
