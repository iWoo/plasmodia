// The game's rules. No drawing, sound or keyboard here, so they can be tested alone.

import type { LogEntry } from './messages';
import { besideCut, findCutOff, maySplit } from './wither';
import { countBurned, learnFromLoss, shotAt } from './resonance';
import { progressed, updateStalemate } from './stalemate';
import { canSeal, fitted, laserReach, leftToPay, levelsOf, newOrbiter, reservePower, waitsFor, type Orbiter, type Spoke } from './orbiter';
import { pressureDistance, pressureSpot } from './pressure';
import {
  CHIP_TYPES, CONFIG, RESOURCES, TECH_KINDS, WRECK_KINDS, type Amounts, type BuildingDef, type BuildingType, type ChipDef, type ChipKind, type ClimateMode, type Lifeform,
  type Resource, type TechDef, type TechKind, type WreckKind,
} from './config';
import { coldSlimeAt, toPoleAt } from './cold';
import { cloudAt, forClouds } from './rain';
import { newWeather, updateWeather, type Weather } from './weather';
import { outsideTemperature, readyWeather, settleIce, stepIce, tileTemperature, type ClimateSource } from './ice';
import { MAP_H, MAP_PX_W, MAP_W, POLE_ROWS, START_TILE, deltaX, distance, neighbours, tileIndex, tileOf, wrapX } from './grid';
import { updateProtocol } from './protocol';
import { hunger, lakeBeside, newPollution, recoveryBonus, recoveryIndex, recoveryOf, resting, tierLimit, updateRecovery, type Pollution } from './recovery';
import { carryHistory, countMadeOf, countUsed, keepHistory, newCounts, newHistory, nextInHistory, none, settle, type Counts, type History, type Use } from './history';
import { connected } from './connection';
import { START_PHASE, daylight, daylightColumns, noonX, spinAt, timeAt } from './sun';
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
  /** Switched off: the field station couldn't pay its upkeep. It makes nothing and slowly decays until it can be paid again. */
  unpaid: boolean;
  /** No route to the Command Center (connection.ts): seconds of reserve power left. At 0 it's off and decays. none: it's connected. */
  cutOff?: number;
  /** A Climate Regulator: whether it's switched on (none: on). */
  mode?: ClimateMode;
  /** A Climate Regulator set to automatic: seconds it goes on running (none: it's standing by). */
  runLeft?: number;
  /** A Salvager: whether it's switched to defending (only counts with a Sentinel chip: see defending). */
  defend?: boolean;
  /** The Command Center: whether the player has paused its laser. */
  laserOff?: boolean;
  /** Metal spent building and upgrading it (its ruin holds a share of this). */
  spent: number;
  /** A Salvager's drones (made when first needed; see updateDrones). */
  drones?: Drone[];
  /** A Salvager: seconds with nothing to do (see isIdle). */
  idle?: number;
  /** A Thermal Siphon: seconds until its next shot (0: ready, and waiting for what it takes). none: it has just been built. */
  wait?: number;
  /** Whether the player has paused it: it doesn't fire, and its countdown stands still. */
  paused?: boolean;
  /** Its last shot (World.time), for drawing. */
  firedAt?: number;
}

/**
 * A Salvager's drone. phase: resting at home, flying out, cutting at the wreck, flying back.
 * start/dur: when this phase began (w.time) and how long it lasts. toX/toY: where it lands on
 * the wreck, in game pixels from the Salvager's middle (the short way round the map). target:
 * the wreck's top-left tile. bend: how its path bows. load: metal it's carrying. A defending one flies to
 * slime instead, hovers there (`work`) and fires: see shots.
 */
export interface Drone {
  phase: 'home' | 'out' | 'work' | 'back';
  start: number;
  dur: number;
  toX: number;
  toY: number;
  target: { tx: number; ty: number } | null;
  bend: number;
  load: number;
  /** On a defending sortie: shots left (none: it's salvaging). `target` is then the slime it aims at. */
  shots?: number;
  /** Its last shot (the tiles it hit, and World.time), for drawing. */
  beam?: { spots: { tx: number; ty: number }[]; at: number };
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
  /** Geothermal vents its patch has covered (each makes it grow faster), by tile index, in the order reached. */
  food: number[];
  /** Shots that have hit the vent itself, toward sealing it (CONFIG.resonance.sealShots). */
  hits: number;
  /** Closed for good: it's only kept until the last of its slime has withered. */
  sealed?: boolean;
}

/** A geothermal vent: a hot spring. Awake ones steam (and draw the slime); dormant ones may wake. */
export interface HeatVent {
  tx: number;
  ty: number;
  awake: boolean;
  /** Whether it was awake when the planet was made (it goes back to that when the Command Center is lost). */
  startAwake: boolean;
}

/**
 * Something Salvagers can strip metal from: a wreck from the planet's past (crashed ships,
 * battle mechs, old factories), or the ruin of a building from a lost Command Center's field station.
 * It covers tiles like a building (nothing can be built there) until its metal runs out.
 */
export interface Salvage {
  kind: WreckKind | 'ruin';
  /** A ruin: what building it was, and its tier. */
  ruinOf?: BuildingType;
  tier?: number;
  /** Top-left tile. */
  tx: number;
  ty: number;
  /** Metal left, and what it started with. */
  metal: number;
  full: number;
  /** A past expedition's ruin: the part of a new Command Center stripping all of it makes (rack.recycled). */
  recycles?: number;
  /** How it lies, in degrees clockwise (a wreck: a quarter turn plus a little; ruins and older saves: 0). Odd quarter turns swap its width and height. */
  angle?: number;
}

/** A computer chip: in the field station's store, or in a building type's slot. */
export interface Chip {
  id: number;
  kind: ChipKind;
  /** See ChipDef.strength. */
  strength: number;
  /** A Learning chip: the extra output it has learned since it was fitted (0.1 = 10%). */
  learned?: number;
}

/** Numbers about an expedition, kept as it goes (shown in the expedition log when it ends). */
export interface ExpeditionTally {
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
  /** Slime tiles burned away by the Command Center's laser. */
  cleared: number;
  /** Chips the lab made. */
  chips: number;
  /** What the slime taking the Command Center taught (resonance.ts). */
  taught: number;
  /** World.time when this expedition began. */
  startedAt: number;
  /** What the Command Center has said about a stalemate (ADVICE in stalemate.ts), and when (World.time). */
  advice: number;
  advisedAt: number;
  /** What it made, and what it used that for (history.ts), and World.time when that began to be counted (later than startedAt: an older save). */
  counts: Counts;
  countedFrom: number;
  /** The Recovery Index (0 to 1) when it began. */
  recoveredFrom: number;
}

/** A chip or technology a lab is making. left: seconds. line: which line of the labs' pictures shows it (0: the top one). */
export interface Project {
  kind: ChipKind | TechKind;
  left: number;
  line: number;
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
  /** 1 where a tile is covered in ice or snow (same index as tiles; ice.ts). */
  ice: Uint8Array;
  /** 1 where a meltwater pool is, left by melting ice (same index as tiles). */
  pools: Uint8Array;
  /** The planet's temperature (degrees; ice.ts). Terraforming will raise it. */
  temperature: number;
  /** What still pollutes the planet (recovery.ts). Kept however an expedition ends. */
  pollution: Pollution;
  /** Heatwaves and cold snaps going on, and when the next comes (weather.ts). */
  weather: Weather;
  vents: Vent[];
  /** Seconds until the next new vent. */
  nextVentIn: number;
  /** Chips made but not in a slot. */
  chips: Chip[];
  /** Each building type's chip slots (null = empty). Chips affect every building of that type. */
  sockets: Partial<Record<BuildingType, (Chip | null)[]>>;
  /** What the labs are making: chips and technologies, oldest first. */
  research: Project[];
  /** Technologies researched (each once). */
  techs: TechKind[];
  /** Geothermal vents on the map. */
  heatVents: HeatVent[];
  /** The day (whole days since the start) that `wakesToday` counts for: dormant vents that woke that day. */
  wakeDay: number;
  wakesToday: number;
  /** How many of each kind the lab has made (each makes the next one pricier). */
  researched: Record<ChipKind, number>;
  /** Resources each building type has made in all expeditions (opens chip slots: CONFIG.chipSlots). */
  madeBy: Partial<Record<BuildingType, number>>;
  nextChipId: number;
  /** Numbers about this expedition, for the expedition log. */
  stats: ExpeditionTally;
  /** Wrecks and ruins with metal left. */
  salvage: Salvage[];
  /** Where this Command Center was set down (the slime keeps its distance from here at the start). */
  home: { tx: number; ty: number };
  /** Command Centers this planet has had (1 = the first). */
  expeditionCount: number;
  /** The ship's Command Centers: how far each is printed (0 to 1 = ready). */
  rack: number[];
  /**
   * Between expeditions: the old Command Center is gone and the new one hasn't been sent down yet.
   * Where the ship waits meanwhile (null: an expedition is going on).
   */
  landing: { tx: number; ty: number } | null;
  /** Between expeditions: the landing sites to choose from (home is the one chosen). Empty during an expedition. */
  sites: { tx: number; ty: number }[];
  /** The orbiter's upgrades: the player's, carried over to every new planet (orbiter.ts). */
  orbiter: Orbiter;
  /** Seconds this planet has been scanned for (protocol.ts). Kept when a Command Center is lost. */
  scanned: number;
  /** Each resource's income cycle. */
  income: Record<Resource, IncomeCycle>;
  /**
   * Worked out from the rest and kept until something changes (not saved):
   * `rates` = what the field station makes per second (null = work it out again);
   * `constructing` = buildings still being built;
   * `light` = daylight on each tile column (see sun.ts), updated with the slow systems.
   */
  cache: {
    rates: Record<Resource, number> | null;
    /** The upkeep in `rates`, alone, and how much of it there has been in this income cycle (for history.ts). */
    upkeep: Record<Resource, number>;
    upkept: Record<Resource, number>;
    constructing: Set<Building>;
    /** A building was finished or lost: see whether all the others still have a route to the Command Center. */
    checkConnection: boolean;
    light: Float32Array;
    /** The geothermal vent on each tile that has one. */
    heatAt: Map<number, HeatVent>;
    /** How far each tile is from the heat the slime senses (see heatField), and what it was worked out from. */
    heat: Float32Array | null;
    heatKey: string;
    /** How far each tile is from the nearest building (for the slime's pull toward it), and the buildings it was worked out from (stationField). */
    toStation: Float32Array | null;
    stationOf: Set<Building>;
    /** The noon column at the last slow update (for vents waking as noon passes). */
    lastNoon: number;
    /** The wreck or ruin on each tile that has one. */
    salvageAt: Map<number, Salvage>;
    /** What each working Salvager is stripping just now (worked out with the slow systems). */
    salvaging: Map<Building, Salvage>;
    /** Each defending Salvager's next target (a tile index; -1: none just now), and whether there was slime in range when it last looked. */
    defending: Map<Building, { next: number; any: boolean }>;
    /** Metal storage is full: Salvagers wait (stripping nothing) until there's room. */
    salvageFull: boolean;
    /** The Command Center's laser: seconds until it can fire again, how many times it has fired, and its last shot (the tiles, and World.time). */
    /** For noticing a stalemate (stalemate.ts): energy shot in this step; shot and made lately; seconds since anything new. */
    stalemate: { shots: number; spent: number; made: number; still: number };
    laser: { wait: number; fired: number; shot: { spots: { tx: number; ty: number }[]; at: number } | null };
    /** Seconds until the ice next grows or melts a step (CONFIG.ice.seconds). */
    icePart: number;
    /**
     * Slime cut off from its vent (wither.ts). check: something changed that may have cut some off, or joined it up
     * again. cut: all its tiles; pieces: each piece's, in the order they die. wounds: where slime was burned or died.
     */
    wither: { check: boolean; cut: Set<number>; pieces: number[][]; wounds: Set<number>; next: number };
    /** Seconds until rain next washes slime away. */
    washIn: number;
  };
  /** Tiles whose look changed (slime, or a building placed, upgraded, overgrown or lost) since the drawing code last looked. Not saved. */
  changed: number[];
  /** Goes up when slime is burned or washed away, so the drawing code works out again which vent each tile belongs to (not saved). */
  burned: number;
  /** Goes up with every change to how the map looks (not saved). */
  version: number;
  /** Seconds toward the next slow update (slime, research): see SLOW_STEP. */
  slowTime: number;
  /** Sounds to play, by name (sounds.ts). Game.ts plays and clears them. */
  sounds: string[];
  /** The Command Center's messages, oldest first, in all of this planet's expeditions. Game.ts adds them (messages.ts). */
  log: LogEntry[];
  /** How the planet's recovery went, spin by spin (history.ts). Kept however an expedition ends. */
  history: History;
  /** Good news to announce on screen. Game.ts takes and clears it. */
  notices: Notice[];
  /** Buildings that just switched off, and the resource that ran out. Game.ts takes and clears it. */
  shutdowns: { building: Building; resource: Resource }[];
}

/** Something finished or earned: a higher tier opened by the planet's recovery, a chip made, a technology researched, a chip slot opened (`slot`: 0 = the first; at: a building of that type), a Resonance milestone, a slime vent sealed, slime seen withering for the first time, buildings the slime let go of, or a stalemate (step: see ADVICE). */
export type Notice = { kind: 'hungry' } | { kind: 'cutOff'; type: BuildingType; count: number; seconds: number; at: { tx: number; ty: number } } | { kind: 'tier'; tier: number } | { kind: 'lake'; size: number; first: boolean; at: { tx: number; ty: number } } | { kind: 'chip'; chip: ChipKind } | { kind: 'tech'; tech: TechKind } | { kind: 'slot'; type: BuildingType; slot: number; at: { tx: number; ty: number } | null } | { kind: 'resonance'; life: Lifeform; level: number } | { kind: 'sealed'; at: { tx: number; ty: number } } | { kind: 'wither'; at: { tx: number; ty: number } } | { kind: 'rescued'; type: BuildingType; count: number; at: { tx: number; ty: number } } | { kind: 'stalemate'; step: number; share: number };

export const defOf = (type: BuildingType): BuildingDef => CONFIG.buildings[type];

/** The map's rows of the planet's heights (the same numbers, not a copy). */
export function mapHeight(planetHeight: Uint8Array): Uint8Array {
  return planetHeight.subarray(POLE_ROWS * MAP_W, (POLE_ROWS + MAP_H) * MAP_W);
}

/**
 * A new field station. `planet`: the surface, if it's already made (e.g. in the background by
 * jobs.ts); otherwise one is made now. `orbiter`: the player's upgrades from before.
 */
export function createWorld(planet?: PlanetTerrain, orbiter: Orbiter = newOrbiter()): World {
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
    ice: new Uint8Array(size),
    pools: new Uint8Array(size),
    temperature: CONFIG.ice.temperature,
    pollution: newPollution(surface.map),
    weather: newWeather(),
    vents: [],
    nextVentIn: CONFIG.slime.newVentEvery,
    chips: [],
    sockets: Object.fromEntries(CHIP_TYPES.map((t) => [t, new Array(CONFIG.startChipSlots).fill(null)])),
    research: [],
    researched: { cluster: 0, learning: 0, armoured: 0, efficient: 0, insulated: 0, heatshield: 0, capacitor: 0, sentinel: 0 },
    madeBy: {},
    techs: [],
    heatVents: [],
    wakeDay: 0,
    wakesToday: 0,
    nextChipId: 1,
    stats: newStats(),
    salvage: [],
    home: { ...START_TILE },
    expeditionCount: 1,
    rack: startRack(),
    landing: null,
    sites: [],
    orbiter,
    scanned: 0,
    income: newIncome(),
    cache: newCache(START_PHASE, []),
    changed: [],
    burned: 0,
    version: 0,
    slowTime: 0,
    sounds: [],
    log: [],
    history: newHistory(),
    notices: [],
    shutdowns: [],
  };
  place(w, CONFIG.startBuilding, w.home.tx, w.home.ty);
  addHeatVents(w);
  addWrecks(w);
  // The ice and snow (round the wrecks and vents), then the slime (off the ice).
  settleIce(w, climateOf(w));
  for (let i = 0; i < CONFIG.slime.startVents; i++) addVent(w);
  addPressureVent(w);
  addColdSlime(w);
  loadCargo(w);
  return w;
}

/** The ship's rack at the start: full, but for the Command Center already sent down. */
export function startRack(): number[] {
  const rack = new Array<number>(CONFIG.rack.size).fill(1);
  rack[rack.length - 1] = 0;
  return rack;
}

/** Which Command Center is being printed (-1: they're all ready): the one furthest along. */
export function printingSlot(w: World): number {
  let best = -1;
  w.rack.forEach((p, i) => {
    if (p < 1 && (best < 0 || p > w.rack[best])) best = i;
  });
  return best;
}

/** Seconds the ship takes to print a Command Center, with its upgrades. */
export function printSeconds(w: World): number {
  return CONFIG.rack.printSeconds * fitted(w, 'fabrication', 1);
}

/** The ship prints missing Command Centers, one at a time. */
export function printRack(w: World, dt: number) {
  fabricate(w, dt / printSeconds(w));
}

/** Makes this much of a Command Center (0.5: half of one): what's left over goes to the next. */
function fabricate(w: World, much: number) {
  for (let left = much; left > 0; ) {
    const i = printingSlot(w);
    if (i < 0) return;
    const needs = 1 - w.rack[i];
    w.rack[i] = left < needs ? w.rack[i] + left : 1;
    left -= needs;
  }
}

/** The game was closed for this long: with the upgrade for it, the ship printed on meanwhile. */
export function printWhileAway(w: World, seconds: number) {
  if (!w.orbiter.levels.fabrication) return;
  printRack(w, seconds);
}

/**
 * Seconds until each of the rack's Command Centers is ready (0 = it is): they're printed one
 * after another, the furthest along first.
 */
export function readyIn(w: World): number[] {
  const each = printSeconds(w);
  const out = w.rack.map(() => 0);
  let total = 0;
  const missing = w.rack.map((p, i) => ({ p, i })).filter((x) => x.p < 1).sort((a, b) => b.p - a.p || a.i - b.i);
  for (const { p, i } of missing) out[i] = total += (1 - p) * each;
  return out;
}

/** Takes a ready Command Center off the rack to send down: which slot it was in (-1: none is ready). */
export function takeFromRack(w: World): number {
  for (let i = w.rack.length - 1; i >= 0; i--)
    if (w.rack[i] >= 1) {
      w.rack[i] = 0;
      return i;
    }
  return -1;
}

export function newStats(startedAt = 0, recoveredFrom = 0): ExpeditionTally {
  return { built: 0, lost: 0, highestTier: 1, peakRate: 0, gathered: 0, cleared: 0, chips: 0, taught: 0, startedAt, advice: 0, advisedAt: 0, counts: newCounts(), countedFrom: startedAt, recoveredFrom };
}

function newCache(dayPhase: number, buildings: Building[]): World['cache'] {
  return {
    rates: null,
    upkeep: none(),
    upkept: none(),
    constructing: new Set(buildings.filter((b) => b.buildLeft > 0)),
    checkConnection: true,
    light: daylightColumns(dayPhase),
    heatAt: new Map(),
    heat: null,
    heatKey: '',
    toStation: null,
    stationOf: new Set(),
    lastNoon: noonX(dayPhase),
    salvageAt: new Map(),
    salvaging: new Map(),
    defending: new Map(),
    salvageFull: false,
    laser: { wait: 0, fired: 0, shot: null },
    stalemate: { shots: 0, spent: 0, made: 0, still: 0 },
    icePart: 0,
    wither: { check: true, cut: new Set(), pieces: [], wounds: new Set(), next: 0 },
    washIn: 1,
  };
}

export function newIncome(): Record<Resource, IncomeCycle> {
  return Object.fromEntries(RESOURCES.map((r) => [r, { elapsed: 0, pending: 0 }])) as Record<Resource, IncomeCycle>;
}

/**
 * Slow things (slime, research) only need updating a few times a second, not 60: this many seconds apart.
 * (Fast things, like enemies and projectiles later, belong in the every-step part of updateWorld.)
 */
export const SLOW_STEP = 0.25;

/** The planet turns: the time of day moves on. */
function turnPlanet(w: World, dt: number) {
  w.dayPhase = (w.dayPhase + dt / CONFIG.day.length) % 1;
}

/** Between expeditions only the planet turns; everything on it waits. */
export function turnWhileWaiting(w: World, dt: number) {
  turnPlanet(w, dt);
  // (Noon passing over geothermal vents wakes none meanwhile, nor all at once after landing.)
  w.cache.lastNoon = noonX(w.dayPhase);
}

/** Runs the field station for `dt` seconds. */
export function updateWorld(w: World, dt: number) {
  w.time += dt;
  printRack(w, dt);
  turnPlanet(w, dt);
  w.slowTime += dt;
  while (w.slowTime >= SLOW_STEP) {
    w.slowTime -= SLOW_STEP;
    // The sun has moved: daylight on each column, and what sun-powered buildings make.
    daylightColumns(w.dayPhase, w.cache.light);
    w.cache.rates = null;
    updateSlime(w, SLOW_STEP);
    updateWither(w, SLOW_STEP);
    updateLaser(w, SLOW_STEP);
    watchStalemate(w, SLOW_STEP);
    updateResearch(w, SLOW_STEP);
    updateSalvage(w);
    updateDefending(w);
    updateIdle(w, SLOW_STEP);
    countMade(w, SLOW_STEP);
    openChipSlots(w);
    updateLearning(w, SLOW_STEP);
    updateProtocol(w, SLOW_STEP);
    updateRecovery(w, SLOW_STEP);
    updateConnection(w, SLOW_STEP);
    updateDecay(w, SLOW_STEP);
    updateHeat(w, SLOW_STEP);
    updateWeather(w, SLOW_STEP);
    updateIce(w, SLOW_STEP);
    washSlime(w, SLOW_STEP);
    keepHistory(w);
  }
  // Salvage drones (every step, so they land and take off on time).
  updateDrones(w);
  // Building work (every step, so the construction timers move smoothly; only the few being built are looked at).
  for (const b of w.cache.constructing) {
    b.buildLeft = Math.max(0, b.buildLeft - dt);
    if (b.buildLeft === 0) {
      w.cache.constructing.delete(b);
      w.cache.rates = null;
      w.cache.checkConnection = true;
    }
  }
  // Income builds up during each cycle and is paid out at its end.
  const rates = productionRates(w);
  const { upkeep } = w.cache;
  let total = 0;
  let caps: Record<Resource, number> | null = null;
  for (const r of RESOURCES) {
    const c = w.income[r];
    c.pending += rates[r] * dt;
    w.cache.upkept[r] += upkeep[r] * dt;
    c.elapsed += dt;
    total += rates[r];
    const length = cycleSeconds();
    if (c.elapsed >= length) {
      const before = w.resources[r];
      // (What's made, less upkeep: it can come out below zero.)
      if (w.resources[r] + c.pending < 0) {
        // Not enough to pay the upkeep: the newest buildings using it switch off.
        w.resources[r] = 0;
        switchOff(w, r);
      } else {
        // Only as much as the field station can hold (anything past that is lost).
        caps ??= capsOf(w);
        const room = Math.max(0, caps[r] - w.resources[r]);
        const got = Math.min(room, c.pending);
        w.resources[r] += got;
        if (got > 0) w.stats.gathered += got;
      }
      const { made, used } = settle(before, w.resources[r] - before, c.pending, w.cache.upkept[r]);
      countMadeOf(w, r, made);
      countUsed(w, 'upkeep', { [r]: used });
      w.cache.upkept[r] = 0;
      c.pending = 0;
      c.elapsed = Math.min(c.elapsed - length, length);
      switchOnOne(w);
    }
  }
  w.stats.peakRate = Math.max(w.stats.peakRate, total);
}

/** What a building uses up per second just now: nothing unless it's finished, not overgrown, switched on and has something to do. */
export function upkeepOf(w: World, b: Building, evenIfOff = false): Amounts {
  const def = defOf(b.type);
  if ((!def.upkeep && !def.climate) || (def.climate && !climateRuns(b)) || b.buildLeft > 0 || b.status !== 'ok' || ((b.unpaid || b.cutOff === 0) && !evenIfOff) || resting(w, b) || isIdle(b)) return {};
  if (def.climate) return perSecond({ energy: climateEnergy(b) });
  const bio = biopower(w, b);
  const uses: Amounts = bio ? { ...def.upkeep, water: (def.upkeep?.water ?? 0) + CONFIG.orbiter.biopower.water } : def.upkeep ?? {};
  return perSecond(uses, CONFIG.upkeep.growth ** (b.tier - 1) * chipUpkeep(w, b.type));
}

/** What a building's shot takes at its tier, with its type's chips (null: it doesn't work in shots). */
export function shotUses(w: World, b: Building): Amounts | null {
  const { shot } = defOf(b.type);
  return shot ? scale(shot.uses, CONFIG.upkeep.growth ** (b.tier - 1) * chipUpkeep(w, b.type), true) : null;
}

/** The first resource a building's shot has to wait for, if any: there must be enough left for the rest of the station. */
export function shotLacks(w: World, b: Building): Resource | null {
  const uses = shotUses(w, b);
  if (!uses) return null;
  const caps = capsOf(w);
  const leaves = defOf(b.type).shot!.leaves;
  return RESOURCES.find((r) => uses[r] && w.resources[r] - uses[r] < (leaves[r] ?? 0) * caps[r]) ?? null;
}

/** Counts down to a building's next shot, and fires once it's paid for. True: it fired. */
export function updateShot(w: World, b: Building, dt: number): boolean {
  const { shot } = defOf(b.type);
  if (!shot || b.paused || !working(b) || underOrbiter(w, b)) return false;
  b.wait = Math.max(0, (b.wait ?? shot.every) - dt);
  if (b.wait > 0 || shotLacks(w, b)) return false;
  pay(w, shotUses(w, b)!, 'siphon');
  b.wait = shot.every;
  b.firedAt = w.time;
  return true;
}

/** Not enough of a resource for the upkeep: switches off the newest buildings using it until income covers the rest. */
function switchOff(w: World, r: Resource) {
  for (let n = w.buildings.length - 1; n >= 0 && productionRates(w)[r] < 0; n--) {
    const b = w.buildings[n];
    if (!(upkeepOf(w, b)[r] ?? 0)) continue;
    b.unpaid = true;
    w.shutdowns.push({ building: b, resource: r });
    buildingChanged(w, b);
  }
}

/**
 * The oldest switched-off building that the field station can pay for now switches back on: its
 * income still covers the upkeep with it on, or there's switchOnReserve seconds of it saved up.
 * (One that can't be paid for yet doesn't hold up the newer ones.)
 */
function switchOnOne(w: World) {
  const rates = productionRates(w);
  const b = w.buildings.find((x) => {
    if (!x.unpaid || x.cutOff === 0) return false;
    const up = upkeepOf(w, x, true);
    return RESOURCES.every((r) => {
      const need = up[r] ?? 0;
      return !need || rates[r] - need >= 0 || w.resources[r] >= need * CONFIG.upkeep.switchOnReserve;
    });
  });
  if (!b) return;
  b.unpaid = false;
  buildingChanged(w, b);
}

/** Buildings that lose their last route to the Command Center run on reserve power for a while, if there is any, then switch off until they have one again. */
function updateConnection(w: World, dt: number) {
  for (const b of w.buildings) {
    if (!b.cutOff) continue;
    b.cutOff = Math.max(0, b.cutOff - dt);
    if (!b.cutOff) buildingChanged(w, b);
  }
  if (!w.cache.checkConnection) return;
  w.cache.checkConnection = false;
  const joined = connected(w);
  if (!joined) return;
  const reserve = reservePower(w.orbiter);
  const lost: Building[] = [];
  for (const b of w.buildings) {
    if (b.buildLeft > 0 || joined.has(b) === (b.cutOff === undefined)) continue;
    b.cutOff = joined.has(b) ? undefined : reserve;
    if (b.cutOff !== undefined) lost.push(b);
    buildingChanged(w, b);
  }
  if (!lost.length) return;
  const [{ type, tx, ty }] = lost;
  w.notices.push({ kind: 'cutOff', type, count: lost.length, seconds: reserve, at: { tx, ty } });
}

/**
 * Switched-off and cut-off buildings decay (less with the orbiter's standby upgrades); one that falls apart is left as a ruin. Working ones with no
 * slime touching them slowly mend (not while they're too hot).
 */
function updateDecay(w: World, dt: number) {
  // (The orbiter's repair upgrade: faster near the Command Center.)
  const command = commandOf(w);
  const faster = fitted(w, 'repair', 1);
  const decay = CONFIG.upkeep.decayPerSecond * fitted(w, 'standby', 1);
  const near = (b: Building) => !!command && working(command) && distance(b.tx, b.ty, command.tx, command.ty) <= CONFIG.orbiter.repairRange;
  for (const b of [...w.buildings]) {
    if (b.status !== 'ok') continue;
    if (!b.unpaid && b.cutOff !== 0) {
      const full = maxHp(w, b);
      if (b.buildLeft <= 0 && b.hp < full && slimeTouching(w, b) === 0 && suffersAt(b, temperatureAt(b)) !== 'hot') b.hp = Math.min(full, b.hp + CONFIG.upkeep.repairPerSecond * (near(b) ? faster : 1) * dt);
      continue;
    }
    b.hp -= decay * dt;
    if (b.hp > 0) continue;
    destroy(w, b);
    ruinOf(w, b);
  }
}

/**
 * Seconds per income cycle for a resource. This is where chips and unlocks that speed up
 * income will come in (none yet): they'll need the world and the resource as inputs then.
 */
export function cycleSeconds(): number {
  return CONFIG.income.cycleSeconds;
}

/** The Command Center, while it stands. */
export const commandOf = (w: World) => w.buildings.find((b) => b.type === CONFIG.startBuilding);

/** The expedition's spin, and the time of day at its Command Center (0 to 99.9, 50 at noon). Null: there's none. */
export function spinNow(w: World): { day: number; time: number } | null {
  const command = commandOf(w);
  if (!command) return null;
  const x = command.tx + defOf(command.type).tilesWide / 2;
  // (Rounded down, so it never says 100.0.)
  return { day: spinAt(w.dayPhase, x, w.time - w.stats.startedAt), time: Math.floor(((timeAt(w.dayPhase, x) + 0.5) % 1) * 1000) / 10 };
}

/** Whether a building is finished and working (not being built, not overgrown, not switched off for want of upkeep or a route to the Command Center). */
export function working(b: Building) {
  return b.status === 'ok' && b.buildLeft <= 0 && !b.unpaid && b.cutOff !== 0;
}

/** How much more of each resource one building holds, at its tier (nothing while it's being built or overgrown). */
export function storedBy(b: Building): Amounts {
  const def = defOf(b.type);
  if ((!def.stores && !def.storesPerTier) || !working(b)) return {};
  const out: Amounts = def.stores ? scale(def.stores, CONFIG.outputGrowth ** (b.tier - 1)) : {};
  for (const [r, v] of Object.entries(def.storesPerTier ?? {}) as [Resource, number][]) out[r] = (out[r] ?? 0) + v * (b.tier - 1);
  return out;
}

/** What storage research multiplies all storage by (1 = none yet). */
export function storageBonus(w: World): number {
  let bonus = 1;
  for (const t of w.techs) bonus += techDef(t).storageBonus ?? 0;
  return bonus;
}

/** How much of each resource the field station can hold: the base, plus storage, times storage research. */
export function capsOf(w: World): Record<Resource, number> {
  const caps = { ...CONFIG.baseCaps };
  for (const b of w.buildings) {
    const s = storedBy(b);
    for (const r of RESOURCES) caps[r] += s[r] ?? 0;
  }
  const bonus = storageBonus(w);
  for (const r of RESOURCES) caps[r] = Math.floor(caps[r] * bonus);
  return caps;
}

/** Turns an amount per income cycle (how the settings give what's made and used) into one per second. */
const perSecond = (a: Amounts, k = 1) => scale(a, k / CONFIG.income.cycleSeconds);

/**
 * What one building makes per second at its current tier, with its type's chips.
 * `fullSun`: solar power as if in full daylight (for the upgrade preview).
 */
export function outputOf(w: World, b: Building, fullSun = false): Amounts {
  const def = defOf(b.type);
  // A Salvager only makes metal while there's a wreck or ruin in range to strip.
  if (def.salvageRange && !w.cache.salvaging.has(b)) return {};
  let k = CONFIG.outputGrowth ** (b.tier - 1) * chipOutput(w, b);
  // Solar power: full in daylight, fading through dusk, nothing at night.
  if (def.needsSun && !fullSun) k *= daylight(w.dayPhase, b.tx + def.tilesWide / 2);
  k *= terrainEffect(w, b.type, b.tx, b.ty).factor * coldPace(b) * (1 + recoveryBonus(w, b.type));
  if (def.rainBonus && rainingOn(w, b)) k *= 1 + def.rainBonus;
  const bio = biopower(w, b);
  const makes = bio ? { ...def.produces, food: (def.produces?.food ?? 0) - CONFIG.orbiter.biopower.food, energy: (def.produces?.energy ?? 0) + bio } : def.produces;
  return perSecond(makes, k);
}

/** The energy a building makes from biomass (the orbiter's biopower upgrades; per income cycle at tier 1), or 0. */
function biopower(w: World, b: Building): number {
  const c = CONFIG.orbiter.biopower;
  return b.type === c.building && b.tier >= c.fromTier ? fitted(w, 'biopower') : 0;
}

/** One way the ground changes what a building makes: by how much (a share), and how many mountains or height steps it's for. */
export interface GroundNote {
  kind: 'mountains' | 'height' | 'water';
  share: number;
  count: number;
}

/**
 * How the ground at (tx, ty) changes what a building of this type makes there (see
 * BuildingDef.terrain): a multiplier (1 = no change), and why (in words: groundNote in names.ts).
 */
export function terrainEffect(w: World, type: BuildingType, tx: number, ty: number): { factor: number; notes: GroundNote[] } {
  const def = defOf(type);
  const t = def.terrain;
  const notes: GroundNote[] = [];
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
  let factor = 1;
  if (t.perMountain && mountains) {
    const n = Math.min(mountains, t.maxMountains ?? Infinity);
    factor += n * t.perMountain;
    notes.push({ kind: 'mountains', share: n * t.perMountain, count: n });
  }
  const i = tileIndex(tx, ty);
  const steps = i < 0 ? 0 : w.height[i] - LEVEL.land;
  if (t.perStepUp && steps > 0) {
    factor += steps * t.perStepUp;
    notes.push({ kind: 'height', share: steps * t.perStepUp, count: steps });
  }
  if (t.nextToWater && water) {
    factor += t.nextToWater;
    notes.push({ kind: 'water', share: t.nextToWater, count: 1 });
  }
  return { factor: Math.max(0.1, factor), notes };
}

/** Most hit points this building can have (its type's Armoured chips add more, and the orbiter's hull upgrades for the Command Center). */
export function maxHp(w: World, b: Building) {
  const def = defOf(b.type);
  let base = def.hitPoints;
  if (b.type === CONFIG.startBuilding) base += fitted(w, 'hull');
  return base * (1 + (def.hitPointsPerTier ?? 0) * (b.tier - 1)) * (1 + chipSum(w, b.type, 'armoured'));
}

/** What the whole field station makes per second (remembered until a building or chip changes). */
export function productionRates(w: World): Record<Resource, number> {
  if (w.cache.rates) return w.cache.rates;
  const total = none();
  const upkeep = none();
  for (const b of w.buildings) {
    // (Upkeep comes off what's made: buildings switched off don't pay it.)
    const up = upkeepOf(w, b);
    for (const r of RESOURCES) {
      total[r] -= up[r] ?? 0;
      upkeep[r] += up[r] ?? 0;
    }
    if (!working(b)) continue;
    const out = outputOf(w, b);
    for (const r of RESOURCES) total[r] += out[r] ?? 0;
  }
  w.cache.rates = total;
  w.cache.upkeep = upkeep;
  return total;
}

/** Notes that a tile looks different now (for the drawing code). */
function touch(w: World, i: number) {
  w.changed.push(i);
  w.version++;
}

/** Notes that a building looks different, and the field station's output needs working out again. */
function buildingChanged(w: World, b: Building) {
  forTiles(b, (i) => touch(w, i));
  w.cache.rates = null;
}

/** Fills in the remembered values for a world just made or loaded. */
export function rebuildCaches(w: World) {
  w.cache = newCache(w.dayPhase, w.buildings);
  fillLookups(w);
  w.changed = [];
  w.version++;
}

/** Fills in which geothermal vent, wreck or ruin is on each tile. */
function fillLookups(w: World) {
  for (const h of w.heatVents) w.cache.heatAt.set(h.ty * MAP_W + h.tx, h);
  for (const s of w.salvage) forSalvageTiles(s, (i) => w.cache.salvageAt.set(i, s));
}

/** How fast prices grow: `growth` (above 1), less with the orbiter's economy upgrades. */
const priceGrowth = (w: World, growth: number) => 1 + (growth - 1) * (1 - fitted(w, 'economy'));

/** The price of the next building of this kind (more for each one already built). */
export function buildCost(w: World, type: BuildingType): Amounts {
  const owned = countOf(w, type);
  const def = defOf(type);
  return scale(def.cost, priceGrowth(w, def.costGrowth ?? CONFIG.buildCostGrowth) ** owned, true);
}

/** The price of this building's next upgrade, or null at the top tier, or the highest one for now (tierLimit). */
export function upgradeCost(w: World, b: Building): Amounts | null {
  const def = defOf(b.type);
  if (b.tier >= def.maxTier || b.tier >= tierLimit(w)) return null;
  return scale(def.upgradeCost, priceGrowth(w, def.upgradeGrowth ?? CONFIG.upgradeCostGrowth) ** (b.tier - 1), true);
}

export function countOf(w: World, type: BuildingType) {
  return w.buildings.filter((b) => b.type === type).length;
}

/** Whether the field station already has as many of this kind as it may. */
export function atLimit(w: World, type: BuildingType) {
  return countOf(w, type) >= mostOf(w, type);
}

/** How many of this kind the field station may have (labs: more with the orbiter's Labs). */
export function mostOf(w: World, type: BuildingType) {
  return (defOf(type).maxCount ?? Infinity) + (type === 'lab' ? fitted(w, 'labs') : 0);
}

export function canAfford(w: World, cost: Amounts) {
  return RESOURCES.every((r) => w.resources[r] >= (cost[r] ?? 0));
}

export function buildingAt(w: World, tx: number, ty: number): Building | undefined {
  const i = tileIndex(tx, ty);
  return i < 0 ? undefined : w.tiles[i];
}

/** Whether a building's shots could hit the orbiter from there: too close to the Command Center, which it hangs over (orbiterRadius). */
export function underOrbiter(w: World, b: Pick<Building, 'type' | 'tx' | 'ty'>): boolean {
  const radius = defOf(b.type).orbiterRadius;
  const command = radius && commandOf(w);
  const def = defOf(b.type);
  return !!command && distance(b.tx + (def.tilesWide - 1) / 2, b.ty + (def.tilesHigh - 1) / 2, command.tx, command.ty) < radius;
}

/** Whether every tile a building of this kind would cover (from tx, ty) is on the map and empty. */
export function canPlace(w: World, type: BuildingType, tx: number, ty: number) {
  const def = defOf(type);
  for (let y = ty; y < ty + def.tilesHigh; y++)
    for (let x = tx; x < tx + def.tilesWide; x++) {
      const i = tileIndex(x, y);
      if (i < 0 || w.tiles[i] || w.slime[i] || w.ice[i] || w.pools[i] || isObstacle(w.terrain[i]) || w.cache.salvageAt.has(i) || tooCold(w, x, y)) return false;
      // Geothermal vents: only for buildings made for them, and only once awake.
      const vent = w.cache.heatAt.get(i);
      if (def.onVent ? !vent?.awake : vent) return false;
    }
  if (def.restores && lakeBeside(w, tx, ty) < 0) return false;
  if (underOrbiter(w, { type, tx, ty })) return false;
  // Near enough to a working building (the Command Center is set down on its own).
  return type === CONFIG.startBuilding || inBuildRange(w, type, tx, ty);
}

/** The nearest tile to a spot (the Command Center's, if none is given) where this kind of building may go, from `from` to `most` tiles away. Null if there's none. (For test games: stages.ts.) */
export function bestSpotFor(w: World, type: BuildingType, most: number, near = w.home, from = 0): { tx: number; ty: number } | null {
  for (let d = from; d <= most; d++)
    for (let y = -d; y <= d; y++)
      // (Only the ring at this distance: whole rows at its top and bottom, the two ends in between.)
      for (let x = -d; x <= d; x += Math.abs(y) === d || d === 0 ? 1 : 2 * d) {
        const at = { tx: wrapX(near.tx + x), ty: near.ty + y };
        if (canPlace(w, type, at.tx, at.ty)) return at;
      }
  return null;
}

/** How many tiles from this building new ones may go (its buildRange, or buildRange.radius; plus research, and the orbiter's upgrades: reach for the Command Center, relay for the rest). */
export function buildRadius(w: World, b: Building): number {
  let r = defOf(b.type).buildRange ?? CONFIG.buildRange.radius;
  r += fitted(w, b.type === CONFIG.startBuilding ? 'reach' : 'relay');
  for (const t of w.techs) r += techDef(t).buildRangeBonus ?? 0;
  return r;
}

/**
 * How far apart two buildings' footprints are, in tiles, counting corners (1 = touching,
 * sides or corners; 0 or less = overlapping). The map wraps left-right.
 */
export function tilesApart(ax: number, ay: number, aw: number, ah: number, bx: number, by: number, bw: number, bh: number): number {
  const dx = deltaX(ax, bx);
  const dy = by - ay;
  const gx = dx >= 0 ? dx - aw + 1 : -dx - bw + 1;
  const gy = dy >= 0 ? dy - ah + 1 : -dy - bh + 1;
  return Math.max(gx, gy);
}

/** Whether a building of this kind at (tx, ty) would be within build range of a working building. */
export function inBuildRange(w: World, type: BuildingType, tx: number, ty: number): boolean {
  const def = defOf(type);
  return w.buildings.some((b) => {
    if (!working(b)) return false;
    const bd = defOf(b.type);
    return tilesApart(tx, ty, def.tilesWide, def.tilesHigh, b.tx, b.ty, bd.tilesWide, bd.tilesHigh) <= buildRadius(w, b);
  });
}

/** Whether a building type can be built yet (some need research first). */
export function unlocked(w: World, type: BuildingType) {
  const tech = defOf(type).tech;
  return !tech || w.techs.includes(tech);
}

/** Pays for and places a building. Returns false (and changes nothing) if it can't. */
export function tryBuild(w: World, type: BuildingType, tx: number, ty: number) {
  const cost = buildCost(w, type);
  if (!unlocked(w, type) || atLimit(w, type) || !canPlace(w, type, tx, ty) || !canAfford(w, cost)) return false;
  pay(w, cost, 'build');
  const b = place(w, type, tx, ty, true);
  b.spent = cost.metal ?? 0;
  w.stats.built++;
  progressed(w);
  w.sounds.push('sfx.place');
  return true;
}

/** Pays for and does a building's next upgrade. Returns false if it can't. */
export function tryUpgrade(w: World, b: Building) {
  const cost = upgradeCost(w, b);
  if (!cost || !canAfford(w, cost) || !working(b)) return false;
  pay(w, cost, 'upgrade');
  b.spent += cost.metal ?? 0;
  // (Upgrades that add hit points add them to its current hit points too.)
  const before = maxHp(w, b);
  b.tier++;
  b.hp += maxHp(w, b) - before;
  buildingChanged(w, b);
  w.stats.highestTier = Math.max(w.stats.highestTier, b.tier);
  progressed(w);
  w.sounds.push('sfx.upgrade');
  return true;
}

/** Puts a building on the map: `construct`: it has to be built first (the starting building comes ready). */
function place(w: World, type: BuildingType, tx: number, ty: number, construct = false) {
  const def = defOf(type);
  const b: Building = { type, tx, ty, tier: 1, hp: def.hitPoints, status: 'ok', statusLeft: 0, buildLeft: construct ? def.buildTime : 0, unpaid: false, spent: 0 };
  b.hp = maxHp(w, b);
  w.buildings.push(b);
  forTiles(b, (i) => (w.tiles[i] = b));
  if (b.buildLeft > 0) w.cache.constructing.add(b);
  buildingChanged(w, b);
  return b;
}

function pay(w: World, cost: Amounts, use: Use) {
  for (const r of RESOURCES) w.resources[r] -= cost[r] ?? 0;
  countUsed(w, use, cost);
}

/** Every amount times k (`whole`: rounded up to whole numbers, for prices). */
function scale(a: Amounts, k: number, whole = false): Amounts {
  const out: Amounts = {};
  for (const r of RESOURCES) if (a[r] !== undefined) out[r] = whole ? Math.ceil(a[r] * k) : a[r] * k;
  return out;
}

// ---------- Ice ----------

/** What a Climate Regulator is set to (null: another kind of building). */
export function climateMode(b: Building): ClimateMode | null {
  return defOf(b.type).climate ? b.mode ?? 'on' : null;
}

/** Whether a Climate Regulator is meant to run now: switched on, or automatic with something to protect. */
export function climateRuns(b: Building): boolean {
  const mode = climateMode(b);
  return mode === 'on' || (mode === 'auto' && (b.runLeft ?? 0) > 0);
}

/** Whether a Climate Regulator protects its land now: not while it's off, standing by, being built, overgrown or without upkeep. */
export function climateWorks(b: Building): boolean {
  return climateRuns(b) && working(b);
}

/** How far a Climate Regulator protects at its tier, in tiles (0: another kind of building). */
export function climateRadius(b: { type: BuildingType; tier: number }): number {
  const c = defOf(b.type).climate;
  return c ? c.radius + c.radiusPerTier * (b.tier - 1) : 0;
}

/** The temperature a Climate Regulator at this spot works against: the one outside, weather included. */
export function climateOutside(at: { tx: number; ty: number }): number {
  const i = tileIndex(at.tx, at.ty);
  return i < 0 ? 0 : outsideTemperature(i);
}

/** The energy a Climate Regulator uses per income cycle: for each degree between the outside and its target. */
export function climateEnergy(b: { type: BuildingType; tx: number; ty: number; tier: number }): number {
  const c = defOf(b.type).climate;
  return c ? c.energyPerDegree * Math.abs(climateOutside(b) - c.target) * Math.max(0, 1 - c.savesPerTier * (b.tier - 1)) : 0;
}

/** What a Climate Regulator does now, for its picture: warming, cooling, or neither (off, or within a degree of its target). */
export function climateNow(b: Building): 'heat' | 'cool' | 'off' | null {
  const c = defOf(b.type).climate;
  if (!c) return null;
  const by = climateOutside(b) - c.target;
  return !climateWorks(b) || Math.abs(by) < 1 ? 'off' : by > 0 ? 'cool' : 'heat';
}

/** What a Climate Regulator's button sets it to next: on, automatic (once the orbiter's upgrade is fitted), off, and round again. */
export function nextClimate(w: World, b: Building): ClimateMode | null {
  const mode = climateMode(b);
  if (!mode) return null;
  if (mode === 'on') return fitted(w, 'automation') ? 'auto' : 'off';
  return mode === 'auto' ? 'off' : 'on';
}

export function switchClimate(w: World, b: Building) {
  const next = nextClimate(w, b);
  if (!next) return;
  b.mode = next;
  // (It runs for a moment, then stands by if there's nothing to protect.)
  b.runLeft = next === 'auto' ? fitted(w, 'automation') : undefined;
  buildingChanged(w, b);
}

/** Whether a building near a Climate Regulator (or itself) would be too hot or too cold without it. */
function climateNeeded(w: World, b: Building): boolean {
  const radius = climateRadius(b);
  return w.buildings.some((x) => {
    if (x.status !== 'ok' || x.buildLeft > 0) return false;
    const at = middleOf(x);
    if (distance(at.tx, at.ty, b.tx, b.ty) > radius) return false;
    const harm = suffersAt(x, climateOutside(at));
    // (The cold can't slow a regulator: it makes nothing.)
    return harm === 'hot' || (harm === 'cold' && !defOf(x.type).climate);
  });
}

/** Climate Regulators set to automatic: they start when something near them needs it, and stop a little after. */
function updateAutomatic(w: World, dt: number) {
  for (const b of w.buildings) {
    if (climateMode(b) !== 'auto') continue;
    const ran = climateRuns(b);
    b.runLeft = climateNeeded(w, b) ? fitted(w, 'automation') : Math.max(0, (b.runLeft ?? 0) - dt);
    if (climateRuns(b) !== ran) buildingChanged(w, b);
  }
}

/** The Climate Regulators at work now (ice.ts). */
export function climateOf(w: World): ClimateSource[] {
  return w.buildings.filter(climateWorks).map((b) => {
    const { target, edge } = defOf(b.type).climate!;
    return { tx: b.tx, ty: b.ty, target, radius: climateRadius(b), edge };
  });
}

/** The ice's edges grow or melt a step every CONFIG.ice.seconds (ice.ts), a part of the planet each time. */
function updateIce(w: World, dt: number) {
  readyWeather(w);
  updateAutomatic(w, dt);
  const parts = Math.max(1, Math.round(CONFIG.ice.seconds / dt));
  const part = w.cache.icePart % parts;
  w.cache.icePart = part + 1;
  for (const i of stepIce(w, climateOf(w), part, parts)) touch(w, i);
}

// ---------- Heat and cold ----------

/** The middle tile of a building (the top left one of the middle four, if there are four). */
function middleOf(b: Pick<Building, 'type' | 'tx' | 'ty'>): { tx: number; ty: number } {
  const def = defOf(b.type);
  return { tx: wrapX(b.tx + Math.floor((def.tilesWide - 1) / 2)), ty: b.ty + Math.floor((def.tilesHigh - 1) / 2) };
}

/** The temperature where a building stands (degrees, freezing at 0). */
export function temperatureAt(b: Pick<Building, 'type' | 'tx' | 'ty'>): number {
  const at = middleOf(b);
  const i = tileIndex(at.tx, at.ty);
  return i < 0 ? 0 : tileTemperature(i);
}

/** Whether a building would suffer at a temperature: 'hot' (loses hit points), 'cold' (works slower), or ''. Only a Climate Regulator protects it; the Command Center is built for both. */
export function suffersAt(b: Building, degrees: number): 'hot' | 'cold' | '' {
  if (b.type === CONFIG.startBuilding) return '';
  const c = CONFIG.weather.harm;
  if (degrees > c.hotFrom) return 'hot';
  if (degrees < c.coldBelow) return 'cold';
  return '';
}

/** How fast a building works in the cold (1 = full speed). */
export function coldPace(b: Building): number {
  return suffersAt(b, temperatureAt(b)) === 'cold' ? CONFIG.weather.harm.coldPace : 1;
}

/** Whether rain falls on a building: under a cloud, and not freezing. */
export function rainingOn(w: World, b: Building): boolean {
  return w.weather.storms.length > 0 && cloudAt(w, b.tx, b.ty) >= CONFIG.weather.rain.fallsFrom && temperatureAt(b) > 0;
}

/**
 * Rain washes the slime's outer edge away, once a second: tiles with open ground beside them
 * that nothing grew on from (so no part is cut off from its vent). Not vents, or slime over buildings.
 */
function washSlime(w: World, dt: number) {
  w.cache.washIn -= dt;
  if (w.cache.washIn > 0) return;
  w.cache.washIn += 1;
  if (!w.weather.storms.length) return;
  const { wash, fallsFrom } = CONFIG.weather.rain;
  const vents = new Set(w.vents.map((v) => v.ty * MAP_W + v.tx));
  const gone = new Set<number>();
  forClouds(w, (i, thick) => {
    if (!w.slime[i] || thick < fallsFrom || Math.random() >= wash || w.tiles[i] || vents.has(i) || tileTemperature(i) <= 0) return;
    const { tx, ty } = tileOf(i);
    let edge = false;
    for (const d of LINK_DIRS) {
      const n = tileIndex(tx + d.dx, ty + d.dy);
      if (n < 0) continue;
      if (!w.slime[n]) edge = true;
      else if (w.slimeFrom[n] === d.back) return;
    }
    if (edge) gone.add(i);
  });
  if (gone.size) clearSlime(w, gone);
}

/** Buildings too hot lose hit points; one that runs out is left as a ruin. */
function updateHeat(w: World, dt: number) {
  for (const b of [...w.buildings]) {
    if (b.status !== 'ok' || b.buildLeft > 0 || suffersAt(b, temperatureAt(b)) !== 'hot') continue;
    b.hp -= CONFIG.weather.harm.heatDamage * dt;
    if (b.hp > 0) continue;
    destroy(w, b);
    ruinOf(w, b);
  }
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
  wakeHeatVents(w);
  heatField(w);
  // (The hungrier, the faster.)
  const haste = 1 + (cfg.hunger.speed - 1) * hunger(w);
  for (const v of w.vents) {
    v.growIn -= dt;
    // (Each move takes longer uphill, less downhill.)
    // (Each geothermal vent its patch has covered feeds it: it grows faster.)
    if (v.sealed) continue;
    const { cut } = w.cache.wither;
    const fed = haste * (1 + cfg.seek.feedBoost * (cut.size ? v.food.filter((i) => !cut.has(i)).length : v.food.length));
    while (v.growIn <= 0) v.growIn += (cfg.secondsPerTile * grow(w, v)) / fed;
  }
  for (const b of [...w.buildings]) {
    if (b.type === CONFIG.startBuilding) {
      // The field station's hub can't be overgrown and wait: out of hit points, it's gone, and the expedition ends.
      b.hp -= slimeTouching(w, b) * cfg.damagePerSecond * dt;
      if (b.hp > 0 && b.status === 'ok') continue;
      learnFromLoss(w, 'slime');
      forTiles(b, (i) => (w.slime[i] = 1));
      destroy(w, b);
      continue;
    }
    if (b.status === 'ok') {
      const touching = slimeTouching(w, b);
      if (touching === 0) continue;
      b.hp -= touching * cfg.damagePerSecond * dt;
      if (b.hp <= 0) {
        b.hp = 0;
        b.status = 'overgrown';
        b.statusLeft = cfg.overgrownTime;
        forTiles(b, (i) => (w.slime[i] = 1));
        w.cache.wither.check = true;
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

/** Lets slime that's cut off from its vent die, and gives back the buildings it held. */
function updateWither(w: World, dt: number) {
  const c = w.cache.wither;
  const cfg = CONFIG.slime.wither;
  if (c.check) {
    c.check = false;
    const before = c.cut.size;
    c.pieces = findCutOff(w, c.wounds);
    c.cut = new Set(c.pieces.flat());
    if (c.cut.size) freeBuildings(w);
    // (More than a crumb, cut off just now: the first time ever, that's news.)
    if (!before && c.wounds.size && !w.orbiter.sawWither) {
      const big = c.pieces.find((p) => p.length >= 3);
      if (big) {
        w.orbiter.sawWither = true;
        w.notices.push({ kind: 'wither', at: tileOf(big[0]) });
        w.sounds.push('sfx.slot');
      }
    }
  }
  if (!c.cut.size) {
    c.wounds.clear();
    return;
  }
  c.next += cfg.perSecond * dt;
  const gone = new Set<number>();
  for (; c.next >= 1; c.next--)
    for (const piece of c.pieces) {
      let i = piece.shift();
      // (Some of it may have been burned meanwhile.)
      while (i !== undefined && !w.slime[i]) i = piece.shift();
      if (i !== undefined) gone.add(i);
    }
  if (!gone.size) return;
  c.pieces = c.pieces.filter((p) => p.length);
  clearSlime(w, gone);
}

/** Buildings under slime that no living slime touches any more: they work again, damaged. */
function freeBuildings(w: World) {
  const { cut } = w.cache.wither;
  const freed: Building[] = [];
  for (const b of w.buildings) {
    if (b.status === 'ok' || slimeTouching(w, b) > 0) continue;
    let held = false;
    forTiles(b, (i) => (held ||= !!w.slime[i] && !cut.has(i)));
    if (held) continue;
    const under = new Set<number>();
    forTiles(b, (i) => under.add(i));
    b.status = 'ok';
    b.statusLeft = 0;
    b.hp = Math.max(1, Math.round(maxHp(w, b) * CONFIG.slime.wither.rescuedHp));
    clearSlime(w, under);
    buildingChanged(w, b);
    freed.push(b);
  }
  if (!freed.length) return;
  const [{ type, tx, ty }] = freed;
  w.notices.push({ kind: 'rescued', type, count: freed.length, at: { tx, ty } });
}

/** The ice, and every tile up to `tiles` steps from it (1: near it). */
function nearIce(w: World, tiles: number): Uint8Array {
  const near = Uint8Array.from(w.ice, (v) => (v ? 1 : 0));
  let edge = [...near.keys()].filter((i) => near[i]);
  for (let n = 0; n < tiles; n++) {
    const next: number[] = [];
    for (const i of edge)
      for (const to of neighbours(i % MAP_W, Math.floor(i / MAP_W))) {
        const j = to.ty * MAP_W + to.tx;
        if (near[j]) continue;
        near[j] = 1;
        next.push(j);
      }
    edge = next;
  }
  return near;
}

/**
 * The polar slime: tendrils spreading through the cold toward the poles (see cold.ts), more
 * of them the colder it gets, but not near the ice (cold.slimeFromIce). A few patches in it grow like vents' patches (cold.polarVents).
 */
function addColdSlime(w: World) {
  const cold: number[] = [];
  const icy = nearIce(w, CONFIG.cold.slimeFromIce);
  for (let ty = 0; ty < MAP_H; ty++)
    for (let tx = 0; tx < MAP_W; tx++) {
      const row = ty + POLE_ROWS;
      const i = ty * MAP_W + tx;
      if (w.tiles[i] || icy[i] || isObstacle(w.terrain[i]) || w.cache.salvageAt.has(i)) continue;
      if (distance(tx, ty, w.home.tx, w.home.ty) < CONFIG.terrain.clearRadius * 2) continue;
      if (coldSlimeAt(tx, row, w.coldSeed)) {
        w.slime[i] = 1;
        touch(w, i);
        if (toPoleAt(tx, row, w.coldSeed) >= CONFIG.cold.polarVentsFrom) cold.push(i);
      }
    }
  // The growing patches: started on random tendril tiles deep in the cold.
  for (let n = 0; n < CONFIG.cold.polarVents && cold.length; n++) {
    const i = cold.splice(Math.floor(Math.random() * cold.length), 1)[0];
    const { tx, ty } = tileOf(i);
    w.vents.push({ tx, ty, patch: [i], growIn: CONFIG.slime.secondsPerTile, food: [], hits: 0 });
  }
}

/** Whether a tile is warmer than where building is allowed without research (cold.reach): where wrecks and vents go at the start. */
function warm(w: World, tx: number, ty: number) {
  return toPoleAt(tx, ty + POLE_ROWS, w.coldSeed) <= CONFIG.cold.reach;
}

/** How far into the cold building is allowed (cold.reach, plus research; see cold.ts for the scale). */
export function coldReach(w: World): number {
  let r = CONFIG.cold.reach;
  for (const t of w.techs) r += techDef(t).coldBonus ?? 0;
  return r;
}

/** Whether a tile is too cold to build on yet. */
export function tooCold(w: World, tx: number, ty: number): boolean {
  return toPoleAt(wrapX(tx), ty + POLE_ROWS, w.coldSeed) > coldReach(w);
}

/** Why a building can't go at (tx, ty), when it's something the player should be told (null otherwise). In words: place.* in the language file. */
export function placeProblem(w: World, type: BuildingType, tx: number, ty: number): 'cold' | 'ice' | 'pool' | 'shore' | 'orbiter' | null {
  const def = defOf(type);
  for (let y = ty; y < ty + def.tilesHigh; y++) for (let x = tx; x < tx + def.tilesWide; x++) if (tileIndex(x, y) >= 0 && tooCold(w, x, y)) return 'cold';
  for (let y = ty; y < ty + def.tilesHigh; y++)
    for (let x = tx; x < tx + def.tilesWide; x++) {
      const i = tileIndex(x, y);
      if (i >= 0 && w.ice[i]) return 'ice';
      if (i >= 0 && w.pools[i]) return 'pool';
    }
  if (def.restores && lakeBeside(w, tx, ty) < 0) return 'shore';
  if (underOrbiter(w, { type, tx, ty })) return 'orbiter';
  return null;
}

/** The Command Center's laser (the orbiter's upgrade): every so often it burns away the nearest slime tile in range, for energy. */
function updateLaser(w: World, dt: number) {
  const every = fitted(w, 'laser');
  if (!every) return;
  const laser = w.cache.laser;
  laser.wait = Math.max(0, laser.wait - dt);
  const command = commandOf(w);
  if (laser.wait > 0 || !command || !working(command) || command.laserOff) return;
  const range = laserReach(w.orbiter);
  const spots = shoot(w, shotEnergy(w), () => laserTarget(w, command, range));
  if (!spots) return;
  laser.shot = { spots, at: w.time };
  laser.wait = every;
}

/** Pauses a Thermal Siphon, or starts it again where it was. */
export function switchShots(b: Building) {
  if (defOf(b.type).shot) b.paused = b.paused ? undefined : true;
}

/** Pauses the Command Center's laser, or starts it again. */
export function switchLaser(w: World) {
  const command = commandOf(w);
  if (command) command.laserOff = command.laserOff ? undefined : true;
}

/** Whether the station has a laser, and it's paused. */
export const laserPaused = (w: World) => !!fitted(w, 'laser') && !!commandOf(w)?.laserOff;

/** Keeps an eye on what the slime costs (stalemate.ts), once there's anything to shoot it with. */
function watchStalemate(w: World, dt: number) {
  if (!fitted(w, 'laser')) return;
  // (Paused: the player is doing something about it.)
  if (laserPaused(w)) w.cache.stalemate.still = 0;
  let made = 0;
  for (const b of w.buildings) if (working(b)) made += (outputOf(w, b).energy ?? 0) * dt;
  updateStalemate(w, dt, made, capsOf(w).energy);
}

/** What the laser aims at: the nearest slime; or, once vents can be sealed, one in range, unless slime is close by (drones.defend.sealBefore). */
function laserTarget(w: World, command: Building, range: number): number {
  const near = nearestSlime(w, command, range);
  if (near < 0 || !canSeal(w.orbiter)) return near;
  const { tx, ty } = tileOf(near);
  if (distance(tx, ty, command.tx, command.ty) <= CONFIG.drones.defend.sealBefore) return near;
  let best = near;
  let bestD = range;
  for (const v of w.vents) {
    if (v.sealed) continue;
    const d = distance(v.tx, v.ty, command.tx, command.ty);
    if (d <= bestD) [best, bestD] = [tileIndex(v.tx, v.ty), d];
  }
  return best;
}

/** The energy a drone's shot at slime takes: Resonance's price. */
export const droneEnergy = (w: World) => shotAt(w.orbiter, 'slime').energy;

/** The energy a shot of the Command Center's laser takes. `level`: with it upgraded this far. */
export function shotEnergy(w: World, level = w.orbiter.levels.laser): number {
  // (It can be more than a new station can hold, on purpose: it has to build energy storage first.)
  return Math.round(shotAt(w.orbiter, 'slime').energy * (levelsOf('laser')[level - 1]?.energy ?? 1));
}

/**
 * One shot, from the Command Center's laser or a drone, for this much energy: burns the slime tile `aim` gives (-1: none), and sometimes
 * a second one (Resonance). Returns the tiles it hit, or null if there was nothing to hit or too little energy.
 */
function shoot(w: World, energy: number, aim: () => number): { tx: number; ty: number }[] | null {
  const { doubleEvery } = shotAt(w.orbiter, 'slime');
  if (w.resources.energy < energy) return null;
  const most = doubleEvery && (w.cache.laser.fired + 1) % doubleEvery === 0 ? 2 : 1;
  const hit: number[] = [];
  let burned = 0;
  while (hit.length < most) {
    const at = aim();
    if (at < 0) break;
    hit.push(at);
    const vent = ventOn(w, at);
    if (vent) {
      // (It goes too deep to burn: enough shots make the ground collapse over it.)
      vent.hits++;
      if (vent.hits >= CONFIG.resonance.sealShots) sealVent(w, vent);
      continue;
    }
    clearSlime(w, new Set([at]));
    burned++;
  }
  if (!hit.length) return null;
  w.cache.laser.fired++;
  w.resources.energy -= energy;
  countUsed(w, 'laser', { energy });
  w.cache.stalemate.shots += energy;
  if (burned) countBurned(w, 'slime', burned);
  return hit.map(tileOf);
}

const ventOn = (w: World, i: number) => w.vents.find((v) => !v.sealed && v.ty * MAP_W + v.tx === i);

/** A slime vent is closed for good. What had grown from it withers, unless it touches slime that lives. */
function sealVent(w: World, vent: Vent) {
  const i = vent.ty * MAP_W + vent.tx;
  vent.sealed = true;
  clearSlime(w, new Set([i]));
  w.cache.wither.check = true;
  w.cache.wither.wounds.add(i);
  w.cache.heatKey = '';
  w.notices.push({ kind: 'sealed', at: { tx: vent.tx, ty: vent.ty } });
  w.sounds.push('sfx.slot');
}

/** The nearest slime tile a shot can hit (-1: none in range). Not slime over a building, what's withering anyway, or (until vents can be sealed) a vent itself. */
function nearestSlime(w: World, from: { tx: number; ty: number }, range: number, taken?: Set<number>): number {
  const seals = canSeal(w.orbiter);
  let best = -1;
  let bestD = Infinity;
  for (let dy = -range; dy <= range; dy++)
    for (let dx = -range; dx <= range; dx++) {
      const d = Math.hypot(dx, dy);
      const i = tileIndex(from.tx + dx, from.ty + dy);
      if (d > range || d >= bestD || i < 0 || !w.slime[i] || w.tiles[i] || taken?.has(i) || w.cache.wither.cut.has(i)) continue;
      if (!seals && ventOn(w, i)) continue;
      best = i;
      bestD = d;
    }
  return best;
}

/** Clears tiles of slime, whichever patches they belonged to. (The patches can grow back onto them.) */
export function clearSlime(w: World, gone: Set<number>) {
  const { wither } = w.cache;
  for (const i of gone) {
    w.slime[i] = 0;
    w.slimeFrom[i] = 0;
    w.slimeSun[i] = 0;
    touch(w, i);
  }
  for (const i of gone) {
    // (What's withering can't have held anything else up.)
    if (wither.cut.delete(i)) wither.wounds.add(i);
    else if (maySplit(w, i)) {
      wither.check = true;
      wither.wounds.add(i);
    }
  }
  for (const v of w.vents) {
    const left = v.patch.filter((i) => !gone.has(i));
    if (left.length === v.patch.length) continue;
    v.patch = left;
    if (v.food.some((i) => gone.has(i))) {
      v.food = v.food.filter((i) => !gone.has(i));
      w.cache.heatKey = '';
    }
  }
  // (A vent with nothing left of its patch, sealed or not, is gone: it has no slime to grow from.)
  if (w.vents.some((v) => !v.patch.length)) w.vents = w.vents.filter((v) => v.patch.length);
  w.burned++;
}

/** Puts a new vent on a random empty tile far enough from the Command Center. Gives up quietly if it can't find one. */
export function addVent(w: World) {
  const min = CONFIG.slime.minTilesFromStart;
  for (let tries = 0; tries < 200; tries++) {
    const tx = Math.floor(Math.random() * MAP_W);
    const ty = Math.floor(Math.random() * MAP_H);
    const i = tileIndex(tx, ty);
    if (distance(tx, ty, w.home.tx, w.home.ty) < min || w.tiles[i] || w.slime[i] || w.ice[i] || w.pools[i] || isObstacle(w.terrain[i]) || w.cache.salvageAt.has(i) || !warm(w, tx, ty)) continue;
    startPatch(w, i);
    return;
  }
}

/** Starts a slime vent on a tile. */
export function startPatch(w: World, i: number) {
  w.slime[i] = 1;
  touch(w, i);
  w.vents.push({ ...tileOf(i), patch: [i], growIn: CONFIG.slime.secondsPerTile, food: [], hits: 0 });
}

/** Early pressure: an extra vent close to an early Command Center (pressure.ts). */
function addPressureVent(w: World) {
  const far = pressureDistance(w.expeditionCount);
  if (far === null) return;
  const route = distances(w, [{ i: w.home.ty * MAP_W + w.home.tx, start: 0 }]);
  const i = pressureSpot(far, route, (t) => !w.tiles[t] && !w.slime[t] && !w.ice[t] && !w.pools[t] && !w.cache.salvageAt.has(t));
  if (i >= 0) startPatch(w, i);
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
export function grow(w: World, v: Vent): number {
  const seek = CONFIG.slime.seek;
  const heat = w.cache.heat;
  const home = w.cache.toStation;
  // The hungrier it is, the better it aims.
  const h = hunger(w);
  const { pull, stationPull, tip, tipShare } = CONFIG.slime.hunger;
  const heatPull = seek.pull + (pull - seek.pull) * h;
  const homePull = seek.stationPull + (stationPull - seek.stationPull) * h;
  const reach = Math.max(1, seek.reach);
  const far = Math.max(1, MAP_W / 2);
  const moves: { from: { tx: number; ty: number }; to: { tx: number; ty: number }; i: number; cost: number; weight: number }[] = [];
  for (let tries = 0; tries < seek.tries && moves.length < 6; tries++) {
    // (From anywhere in the patch, or when it's hungry, more and more often from its newest tiles.)
    const among = h && Math.random() < h * tipShare ? Math.min(tip, v.patch.length) : v.patch.length;
    const fi = v.patch[v.patch.length - 1 - Math.floor(Math.random() * among)];
    if (w.cache.wither.cut.has(fi)) continue;
    const from = tileOf(fi);
    const next = neighbours(from.tx, from.ty);
    const to = next[Math.floor(Math.random() * next.length)];
    const i = tileIndex(to.tx, to.ty);
    if (w.slime[i] || w.tiles[i] || w.ice[i] || w.pools[i] || isObstacle(w.terrain[i])) continue;
    // Sunlight stops it spreading.
    if (w.cache.light[wrapX(to.tx)] > 0.5) continue;
    // So does rain.
    if (w.weather.storms.length && cloudAt(w, to.tx, to.ty) >= CONFIG.weather.rain.fallsFrom && tileTemperature(i) > 0) continue;
    // The cold slows it down and then stops it; so does ice right beside it.
    const { slowsFrom, stopsAt } = CONFIG.slime.cold;
    const degrees = tileTemperature(i);
    if (degrees <= stopsAt || neighbours(to.tx, to.ty).some((n) => w.ice[tileIndex(n.tx, n.ty)])) continue;
    const cost = slimeMoveCost(w, fi, i) * Math.max(1, (slowsFrom - stopsAt) / (degrees - stopsAt));
    // Easier moves much more often; and toward heat it senses, and a little toward the nearest building.
    let weight = 1 / (cost * cost);
    if (heat) weight *= Math.exp(heatPull * (1 - Math.min(reach, heat[i]) / reach));
    if (home) weight *= Math.exp(homePull * (1 - Math.min(far, home[i]) / far));
    moves.push({ from, to, i, cost, weight });
  }
  if (!moves.length) return 1;
  let pick = Math.random() * moves.reduce((sum, m) => sum + m.weight, 0);
  const move = moves.find((m) => (pick -= m.weight) <= 0) ?? moves[moves.length - 1];
  const { from, to, i } = move;
  w.slime[i] = 1;
  // Remember the way back to the tile it grew from (for how its tubes are drawn).
  const dx = deltaX(to.tx, from.tx);
  const dy = from.ty - to.ty;
  w.slimeFrom[i] = dy < 0 ? SLIME_FROM.north : dx > 0 ? SLIME_FROM.east : dy > 0 ? SLIME_FROM.south : SLIME_FROM.west;
  touch(w, i);
  v.patch.push(i);
  // (It may have reached slime that was cut off: that lives again.)
  if (w.cache.wither.cut.size && besideCut(w, i)) w.cache.wither.check = true;
  // Reached a steaming geothermal vent: it feeds this patch from now on (and stops drawing the others).
  if (w.cache.heatAt.get(i)?.awake) {
    v.food.push(i);
    w.cache.heatKey = '';
  }
  return move.cost;
}

// ---------- Geothermal vents ----------

/** Puts the geothermal vents on a new map: some awake, the rest dormant, spread apart and away from the field station. */
export function addHeatVents(w: World) {
  const g = CONFIG.geothermal;
  w.heatVents = [];
  w.cache.heatAt.clear();
  const total = g.startAwake + g.dormant;
  for (let tries = 0; tries < 5000 && w.heatVents.length < total; tries++) {
    const tx = Math.floor(Math.random() * MAP_W);
    const ty = 2 + Math.floor(Math.random() * (MAP_H - 4));
    const i = ty * MAP_W + tx;
    if (w.tiles[i] || w.slime[i] || isObstacle(w.terrain[i])) continue;
    if (distance(tx, ty, w.home.tx, w.home.ty) < g.minTilesFromStart || !warm(w, tx, ty)) continue;
    // (Spread out less strictly if they don't all fit.)
    const spacing = tries < 3000 ? g.minSpacing : g.minSpacing / 2;
    if (w.heatVents.some((h) => distance(tx, ty, h.tx, h.ty) < spacing)) continue;
    const awake = w.heatVents.length < g.startAwake;
    const h = { tx, ty, awake, startAwake: awake };
    w.heatVents.push(h);
    w.cache.heatAt.set(i, h);
    touch(w, i);
  }
  w.cache.heatKey = '';
}

/** As the noon line passes over a dormant vent, it may wake (at most wakesPerDay a day). */
function wakeHeatVents(w: World) {
  const g = CONFIG.geothermal;
  const noon = noonX(w.dayPhase);
  const before = w.cache.lastNoon;
  w.cache.lastNoon = noon;
  const day = Math.floor(w.time / CONFIG.day.length);
  if (day !== w.wakeDay) {
    w.wakeDay = day;
    w.wakesToday = 0;
  }
  const moved = deltaX(before, noon);
  if (!moved || w.wakesToday >= g.wakesPerDay) return;
  for (const h of w.heatVents) {
    if (h.awake) continue;
    // Did noon just pass over its column? (Between where it was and where it is now.)
    const d = deltaX(before, h.tx + 0.5);
    if (Math.sign(d) !== Math.sign(moved) || Math.abs(d) > Math.abs(moved)) continue;
    if (Math.random() >= g.wakeChance) continue;
    h.awake = true;
    w.wakesToday++;
    w.cache.heatKey = '';
    touch(w, h.ty * MAP_W + h.tx);
    if (w.wakesToday >= g.wakesPerDay) return;
  }
}

/**
 * How far each tile is from the heat the slime senses, going round mountains and lakes:
 * steaming geothermal vents not yet covered by slime, and Geothermal Generators (which smell
 * closer: generatorBonus). Worked out again only when those change.
 */
function heatField(w: World) {
  const c = w.cache;
  stationField(w);
  const sources: { i: number; start: number }[] = [];
  for (const h of w.heatVents) {
    const i = h.ty * MAP_W + h.tx;
    if (!h.awake || w.slime[i]) continue;
    const generator = w.tiles[i]?.type === 'geo' && w.tiles[i]!.buildLeft <= 0;
    sources.push({ i, start: generator ? -CONFIG.slime.seek.generatorBonus : 0 });
  }
  const key = sources.map((s) => `${s.i}:${s.start}`).join(',');
  if (key === c.heatKey && c.heat) return;
  c.heatKey = key;
  // (No further than the slime senses: beyond that it makes no difference, and it's a lot less work.)
  c.heat = sources.length ? distances(w, sources, CONFIG.slime.seek.reach) : null;
}

/** How far each tile is from the nearest building. A new building only changes what's nearer to it than to the others; after a loss, all of it is worked out again. */
function stationField(w: World) {
  const c = w.cache;
  const source = (b: Building) => ({ i: b.ty * MAP_W + b.tx, start: 0 });
  if (c.stationOf.size) {
    const here = new Set(w.buildings);
    for (const b of c.stationOf) if (!here.has(b)) c.toStation = null;
  }
  if (!c.toStation) {
    if (!w.buildings.length) return;
    c.toStation = distances(w, w.buildings.map(source));
    c.stationOf = new Set(w.buildings);
    return;
  }
  for (const b of w.buildings) {
    if (c.stationOf.has(b)) continue;
    c.stationOf.add(b);
    spreadFrom(w, c.toStation, [source(b)]);
  }
}

/** Steps from the nearest of `sources` (each starting at its own whole-number value) to every tile, round obstacles (Infinity where unreachable, or further than `most`). */
function distances(w: World, sources: { i: number; start: number }[], most = Infinity): Float32Array {
  const dist = new Float32Array(MAP_W * MAP_H).fill(Infinity);
  spreadFrom(w, dist, sources, most);
  return dist;
}

/** Lowers the distances in `dist` wherever one of these sources is nearer. */
function spreadFrom(w: World, dist: Float32Array, sources: { i: number; start: number }[], most = Infinity) {
  // Every step costs the same, so it spreads out in rings: one list per distance.
  const lowest = Math.min(...sources.map((s) => Math.round(s.start)));
  const rings: number[][] = [];
  for (const s of sources) {
    const d = Math.round(s.start);
    if (d >= dist[s.i]) continue;
    dist[s.i] = d;
    (rings[d - lowest] ??= []).push(s.i);
  }
  const { terrain } = w;
  const last = MAP_W * (MAP_H - 1);
  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    if (!ring) continue;
    const d = r + lowest;
    if (d >= most) break;
    const reach = (j: number) => {
      if (d + 1 >= dist[j] || isObstacle(terrain[j])) return;
      dist[j] = d + 1;
      (rings[r + 1] ??= []).push(j);
    };
    for (const i of ring) {
      if (dist[i] < d) continue;
      // (The four tiles beside it, as in neighbours, but without making lists: this runs over the whole map.)
      const tx = i % MAP_W;
      reach(tx ? i - 1 : i + MAP_W - 1);
      reach(tx < MAP_W - 1 ? i + 1 : i - MAP_W + 1);
      if (i >= MAP_W) reach(i - MAP_W);
      if (i < last) reach(i + MAP_W);
    }
  }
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

/** How many slime tiles touch the building's sides. */
function slimeTouching(w: World, b: Building) {
  const def = defOf(b.type);
  let n = 0;
  const check = (x: number, y: number) => {
    const i = tileIndex(x, y);
    if (i >= 0 && w.slime[i] && !w.cache.wither.cut.has(i)) n++;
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

/** Whether there's slime within `range` tiles of any building. */
export function slimeNear(w: World, range: number): boolean {
  for (const b of w.buildings)
    for (let dy = -range; dy <= range; dy++)
      for (let dx = -range; dx <= range; dx++) {
        const i = tileIndex(b.tx + dx, b.ty + dy);
        if (i >= 0 && w.slime[i] && Math.hypot(dx, dy) <= range) return true;
      }
  return false;
}

/** Removes a building for good. Its tiles stay covered in slime. */
function destroy(w: World, b: Building) {
  forTiles(b, (i) => (w.tiles[i] = undefined));
  w.buildings.splice(w.buildings.indexOf(b), 1);
  w.cache.constructing.delete(b);
  w.cache.checkConnection = true;
  buildingChanged(w, b);
  w.stats.lost++;
}

/** Calls fn with the index of every tile the building covers. */
function forTiles(b: Building, fn: (i: number) => void) {
  const def = defOf(b.type);
  for (let y = b.ty; y < b.ty + def.tilesHigh; y++)
    for (let x = b.tx; x < b.tx + def.tilesWide; x++) fn(tileIndex(x, y));
}

// ---------- Wrecks, ruins and Salvagers ----------

/** How many tiles a wreck or ruin covers across and down. */
export function salvageSize(s: Salvage): { w: number; h: number } {
  if (s.kind === 'ruin') {
    const def = defOf(s.ruinOf!);
    return { w: def.tilesWide, h: def.tilesHigh };
  }
  const k = CONFIG.salvage.wrecks[s.kind];
  return quarterTurned(s.angle ?? 0) ? { w: k.tilesHigh, h: k.tilesWide } : { w: k.tilesWide, h: k.tilesHigh };
}

/** Whether a turn (degrees) is nearer a quarter or three-quarter turn than to straight (so width and height swap). */
function quarterTurned(angle: number) {
  return Math.round(angle / 90) % 2 !== 0;
}

/** The art for a wreck or ruin, by manifest name. */
export function salvageSprite(s: Salvage): string {
  return s.kind === 'ruin' ? `${defOf(s.ruinOf!).sprite}.ruin` : CONFIG.salvage.wrecks[s.kind].sprite;
}

/** Calls fn with the index of every tile a wreck or ruin covers. */
function forSalvageTiles(s: Salvage, fn: (i: number) => void) {
  const { w, h } = salvageSize(s);
  for (let y = s.ty; y < s.ty + h; y++) for (let x = s.tx; x < s.tx + w; x++) fn(tileIndex(x, y));
}

/** The wreck or ruin on a tile, if any. */
export function salvageAt(w: World, tx: number, ty: number): Salvage | undefined {
  const i = tileIndex(tx, ty);
  return i < 0 ? undefined : w.cache.salvageAt.get(i);
}

/** Whether a wreck of this size fits with its top-left at (tx, ty): on the map, on open, empty ground. */
function wreckFits(w: World, tx: number, ty: number, tw: number, th: number) {
  for (let y = ty; y < ty + th; y++)
    for (let x = tx; x < tx + tw; x++) {
      const i = tileIndex(x, y);
      if (i < 0 || w.tiles[i] || w.slime[i] || isObstacle(w.terrain[i]) || w.cache.heatAt.has(i) || w.cache.salvageAt.has(i)) return false;
    }
  return true;
}

function addSalvage(w: World, s: Salvage) {
  w.salvage.push(s);
  forSalvageTiles(s, (i) => {
    w.cache.salvageAt.set(i, s);
    touch(w, i);
  });
}

/** Scatters the planet's wrecks: a few near the start, the rest anywhere (spread out). Exported for old saves. */
export function addWrecks(w: World) {
  const cfg = CONFIG.salvage;
  const kinds: WreckKind[] = [];
  const counts = wreckCounts();
  for (const k of WRECK_KINDS) for (let n = 0; n < counts[k]; n++) kinds.push(k);
  // (Shuffled, so the ones near the start are a random mix.)
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
  }
  kinds.forEach((kind, n) => {
    const def = cfg.wrecks[kind];
    const near = n < cfg.nearStart;
    // Turned at random: a quarter turn, plus a little either way.
    const jitter = def.jitter ?? cfg.jitter;
    const angle = Math.floor(Math.random() * 4) * 90 + (Math.random() * 2 - 1) * jitter;
    const turned = quarterTurned(angle);
    const tw = turned ? def.tilesHigh : def.tilesWide;
    const th = turned ? def.tilesWide : def.tilesHigh;
    for (let tries = 0; tries < 400; tries++) {
      let tx: number;
      let ty: number;
      if (near) {
        const a = Math.random() * Math.PI * 2;
        const r = cfg.minFromStart + 1 + Math.random() * (cfg.nearStartTiles - cfg.minFromStart - 1);
        tx = wrapX(Math.round(w.home.tx + Math.cos(a) * r));
        ty = Math.round(w.home.ty + Math.sin(a) * r);
      } else {
        tx = Math.floor(Math.random() * MAP_W);
        ty = 1 + Math.floor(Math.random() * (MAP_H - th - 2));
        if (distance(tx, ty, w.home.tx, w.home.ty) < cfg.nearStartTiles) continue;
      }
      if (!wreckFits(w, tx, ty, tw, th) || !warm(w, tx, ty) || !warm(w, tx + tw - 1, ty + th - 1)) continue;
      // Keep clear of the Command Center's own tile and its neighbours.
      if (distance(tx + tw / 2, ty + th / 2, w.home.tx + 0.5, w.home.ty + 0.5) < cfg.minFromStart) continue;
      if (w.salvage.some((s) => distance(tx, ty, s.tx, s.ty) < cfg.minSpacing)) continue;
      addSalvage(w, { kind, tx, ty, metal: def.metal, full: def.metal, angle });
      if (def.chain) addChain(w, kind, tx, ty, tw, th, angle, def.chain);
      return;
    }
  });
}

/**
 * How many of each kind of wreck a planet gets: kinds with their own `count` keep it; the rest
 * share what's left of `totalMetal`, each kind's count going as 1 / metal^skew (so small wrecks
 * are common and big ones rare). A kind laid in runs (`chain`) counts a whole run's metal.
 */
export function wreckCounts(): Record<WreckKind, number> {
  const cfg = CONFIG.salvage;
  const runMetal = (k: WreckKind) => {
    const d = cfg.wrecks[k];
    return d.metal * (1 + (d.chain ? (d.chain[0] + d.chain[1]) / 2 : 0));
  };
  const counts = {} as Record<WreckKind, number>;
  let left = cfg.totalMetal;
  const free: WreckKind[] = [];
  for (const k of WRECK_KINDS) {
    const set = cfg.wrecks[k].count;
    if (set !== undefined) {
      counts[k] = set;
      left -= set * runMetal(k);
    } else free.push(k);
  }
  const weight = (k: WreckKind) => runMetal(k) ** -cfg.skew;
  const per = free.reduce((sum, k) => sum + weight(k) * runMetal(k), 0);
  for (const k of free) counts[k] = Math.max(1, Math.round((Math.max(0, left) * weight(k)) / Math.max(1, per)));
  return counts;
}

/**
 * More of a wreck laid end to end in line with one just placed (a pipeline), a tile apart along
 * its length: `range` more (a random number between the two), on whichever side has room.
 */
function addChain(w: World, kind: WreckKind, tx: number, ty: number, tw: number, th: number, angle: number, range: [number, number]) {
  const def = CONFIG.salvage.wrecks[kind];
  const more = range[0] + Math.floor(Math.random() * (range[1] - range[0] + 1));
  // Along its length: across the map if it lies wide, up and down if tall.
  const stepX = tw >= th ? tw + 1 : 0;
  const stepY = tw >= th ? 0 : th + 1;
  const sides = Math.random() < 0.5 ? [1, -1] : [-1, 1];
  let placed = 0;
  for (const side of sides) {
    for (let k = 1; placed < more; k++) {
      const x = wrapX(tx + side * stepX * k);
      const y = ty + side * stepY * k;
      if (!wreckFits(w, x, y, tw, th) || !warm(w, x, y) || !warm(w, x + tw - 1, y + th - 1)) break;
      addSalvage(w, { kind, tx: x, ty: y, metal: def.metal, full: def.metal, angle });
      placed++;
    }
    if (placed >= more) break;
  }
}

/** How far a tile is from the nearest tile of a wreck or ruin. */
function tilesTo(s: Salvage, tx: number, ty: number) {
  const { w, h } = salvageSize(s);
  let best = Infinity;
  for (let y = s.ty; y < s.ty + h; y++) for (let x = s.tx; x < s.tx + w; x++) best = Math.min(best, distance(tx, ty, x, y));
  return best;
}

/** The nearest wreck or ruin with metal left within `range` tiles of (tx, ty), if any. */
export function salvageInRange(w: World, tx: number, ty: number, range: number): Salvage | undefined {
  let best: Salvage | undefined;
  let bestD = Infinity;
  for (const s of w.salvage) {
    if (s.metal <= 0 || distance(tx, ty, s.tx, s.ty) > range + 4) continue;
    const d = tilesTo(s, tx, ty);
    if (d <= range && d < bestD) {
      best = s;
      bestD = d;
    }
  }
  return best;
}

/** Whether Salvagers can be switched to defending (they have a Sentinel chip). */
export const canDefend = (w: World, type: BuildingType) => chipsOf(w, type, 'sentinel').length > 0;

/** Whether a Salvager's drones defend the station instead of fetching metal. */
export const defending = (w: World, b: Building) => !!b.defend && canDefend(w, b.type);

/** Switches a Salvager between salvaging and defending. (Drones already out finish what they're doing.) */
export function switchDefend(w: World, b: Building) {
  if (!canDefend(w, b.type)) return;
  b.defend = !b.defend;
  // (Awake for a moment, to show the new mode and look for work.)
  b.idle = 0;
  w.cache.defending.delete(b);
  w.cache.rates = null;
}

/** Whether a Salvager has had nothing to do for a while: it uses no upkeep, and its lights are off. */
export const isIdle = (b: Building) => (b.idle ?? 0) >= CONFIG.drones.idleAfter;

/**
 * Counts how long each Salvager has had nothing to do: its drones home, and no wreck to strip or no room for the metal
 * (or, defending, no slime in range). Not while it's switched off for want of upkeep: else going idle, which is free, would switch it on again.
 */
function updateIdle(w: World, dt: number) {
  for (const b of w.buildings) {
    if (!defOf(b.type).salvageRange) continue;
    const was = isIdle(b);
    const busy = !working(b) || b.drones?.some((d) => d.phase !== 'home') || (defending(w, b) ? w.cache.defending.get(b)?.any !== false : w.cache.salvaging.has(b));
    b.idle = busy ? 0 : (b.idle ?? 0) + dt;
    if (isIdle(b) !== was) w.cache.rates = null;
  }
}

/** Shots a drone has on one charge. */
export const droneShots = (w: World, type: BuildingType) => CONFIG.drones.defend.shots + chipSum(w, type, 'capacitor');

/** Slime drones are already on their way to. (Not vents: any number of drones can work on one.) */
function aimedAt(w: World): Set<number> {
  const out = new Set<number>();
  for (const b of w.buildings) for (const d of b.drones ?? []) if (d.shots && d.target && (d.phase === 'out' || d.phase === 'work') && !ventOn(w, tileIndex(d.target.tx, d.target.ty))) out.add(tileIndex(d.target.tx, d.target.ty));
  return out;
}

/** The next target of each defending Salvager with a drone ready to go. */
function updateDefending(w: World) {
  const c = w.cache.defending;
  for (const b of [...c.keys()]) if (!working(b) || !defending(w, b) || w.tiles[tileIndex(b.tx, b.ty)] !== b) c.delete(b);
  let taken: Set<number> | null = null;
  for (const b of w.buildings) {
    if (!b.defend || !working(b) || !defending(w, b) || !b.drones?.some((d) => d.phase === 'home')) continue;
    taken ??= aimedAt(w);
    const found = defendTarget(w, b, taken);
    c.set(b, found);
    if (found.next >= 0) taken.add(found.next);
  }
}

/** The slime nearest any building, within a Salvager's drone range; or a vent there, once those can be sealed. */
function defendTarget(w: World, b: Building, taken: Set<number>): { next: number; any: boolean } {
  const range = Math.floor(droneRange(w, b));
  const seals = canSeal(w.orbiter);
  const near = w.buildings.filter((o) => distance(o.tx, o.ty, b.tx, b.ty) <= range * 2);
  let any = false;
  let next = -1;
  let nextD = Infinity;
  let vent = -1;
  let ventD = Infinity;
  for (let dy = -range; dy <= range; dy++)
    for (let dx = -range; dx <= range; dx++) {
      const i = tileIndex(b.tx + dx, b.ty + dy);
      if (i < 0 || !w.slime[i] || w.tiles[i] || w.cache.wither.cut.has(i)) continue;
      const away = Math.hypot(dx, dy);
      if (away > range) continue;
      if (ventOn(w, i)) {
        // (Any number of drones can work on the same vent.)
        if (!seals) continue;
        any = true;
        if (away < ventD) [vent, ventD] = [i, away];
        continue;
      }
      any = true;
      if (taken.has(i)) continue;
      const { tx, ty } = tileOf(i);
      // (Equally near: the one nearest home, so trips are short.)
      let d = away / 1000;
      let nearest = Infinity;
      for (const o of near) nearest = Math.min(nearest, distance(o.tx, o.ty, tx, ty));
      d += nearest;
      if (d < nextD) [next, nextD] = [i, d];
    }
  if (vent >= 0 && nextD > CONFIG.drones.defend.sealBefore) next = vent;
  return { next, any };
}

/** Sends a drone out to fire at a tile: it hovers a little short of it. */
function sortie(w: World, b: Building, d: Drone, at: number, start: number) {
  const cfg = CONFIG.drones;
  const ts = CONFIG.map.tileSize;
  const { tx, ty } = tileOf(at);
  const dx = deltaX((b.tx + 0.5) * ts, (tx + 0.5) * ts, MAP_PX_W);
  const dy = (ty - b.ty) * ts;
  const far = Math.hypot(dx, dy) || 1;
  const k = Math.max(0.2, 1 - (cfg.defend.standOff * ts) / far);
  d.toX = dx * k;
  d.toY = dy * k;
  d.target = { tx, ty };
  d.shots = droneShots(w, b.type);
  d.bend = cfg.curve * (0.4 + Math.random() * 0.6) * (Math.random() < 0.5 ? -1 : 1);
  d.phase = 'out';
  d.start = start;
  d.dur = flightSeconds(w, Math.hypot(d.toX, d.toY), b.type);
}

/** A hovering drone fires. True: it has another shot, and something to aim it at. */
function droneFires(w: World, d: Drone): boolean {
  const { reach } = CONFIG.drones.defend;
  const taken = aimedAt(w);
  const from = d.target!;
  const mine = tileIndex(from.tx, from.ty);
  taken.delete(mine);
  // (What it aimed at may be gone by now, burned by another: then what's nearest to it.)
  const spots = shoot(w, droneEnergy(w), () => nearestSlime(w, from, reach, taken));
  if (!spots) return false;
  d.beam = { spots, at: w.time };
  d.shots!--;
  if (!d.shots) return false;
  const next = nearestSlime(w, from, reach, taken);
  if (next < 0) return false;
  d.target = tileOf(next);
  return true;
}

/** What each working Salvager would send its drones to (for the panels and drawing). Metal full: they wait. */
function updateSalvage(w: World) {
  const c = w.cache;
  c.salvaging.clear();
  c.salvageFull = w.resources.metal >= capsOf(w).metal;
  if (c.salvageFull) return;
  for (const b of w.buildings) {
    if (!droneCount(w, b.type) || !working(b) || defending(w, b)) continue;
    const s = salvageInRange(w, b.tx, b.ty, droneRange(w, b));
    if (s) c.salvaging.set(b, s);
  }
}

// ---------- Salvage drones ----------

/** How many salvage drones a building of this type has: every Salvager, and the Command Center with the orbiter's upgrade. */
export function droneCount(w: World, type: BuildingType): number {
  if (type === CONFIG.startBuilding) return w.orbiter.levels.drone ? 1 : 0;
  return defOf(type).salvageRange ? CONFIG.drones.perSalvager : 0;
}

/** How far a Salvager's drones reach, in tiles: its salvageRange, plus range research (each step adding less). The Command Center's: always orbiter.droneRange. */
export function droneRange(w: World, b: Building | BuildingType) {
  const type = typeof b === 'string' ? b : b.type;
  if (type === CONFIG.startBuilding) return CONFIG.orbiter.droneRange;
  const base = defOf(type).salvageRange ?? 0;
  const cfg = CONFIG.drones;
  let k = 1;
  let step = cfg.rangeGrowth;
  for (const t of w.techs)
    if (techDef(t).droneRange) {
      k += step;
      step *= cfg.rangeFalloff;
    }
  return base * k;
}
/** Salvage drones' top speed (game pixels a second), with research. */
export function droneSpeed(w: World, type: BuildingType) {
  let k = 1 + chipsOf(w, type, 'capacitor').length * (chipDef('capacitor').flight ?? 0);
  for (const t of w.techs) k += techDef(t).droneSpeed ?? 0;
  return CONFIG.drones.speed * k;
}
/** Metal a salvage drone brings back each trip, with research and the Salvagers' chips (the Command Center's: its upgrade's share). */
export function droneCarry(w: World, b: Building) {
  let k = 1;
  for (const t of w.techs) k += techDef(t).droneCarry ?? 0;
  return Math.round(CONFIG.drones.carry * k * (b.type === CONFIG.startBuilding ? fitted(w, 'drone') : chipOutput(w, b)));
}
/** Seconds a drone takes to fly this far (game pixels): eased, so its average speed is below its top speed, plus lifting off and landing. */
export function flightSeconds(w: World, dist: number, type: BuildingType) {
  return (dist / Math.max(1, droneSpeed(w, type))) * 1.5 + 0.6;
}
/** About how much metal a Salvager's drones bring in per second, stripping this wreck or ruin. */
export function salvageRate(w: World, b: Building, s: Salvage) {
  const ts = CONFIG.map.tileSize;
  const size = salvageSize(s);
  const dist = Math.hypot(deltaX((b.tx + 0.5) * ts, (s.tx + size.w / 2) * ts, MAP_PX_W), (s.ty + size.h / 2 - b.ty - 0.5) * ts);
  const cfg = CONFIG.drones;
  const trip = 2 * flightSeconds(w, dist, b.type) + cfg.workSeconds + cfg.restSeconds;
  return (droneCount(w, b.type) * Math.round(droneCarry(w, b) * coldPace(b))) / trip;
}

/** Drops a drone's load into metal storage, as much as there's room for. */
function unload(w: World, b: Building, d: Drone) {
  if (d.load <= 0) return;
  const room = Math.max(0, capsOf(w).metal - w.resources.metal);
  const got = Math.min(room, d.load);
  w.resources.metal += got;
  countMadeOf(w, 'metal', got);
  w.stats.gathered += got;
  w.madeBy[b.type] = (w.madeBy[b.type] ?? 0) + got;
  d.load -= got;
}

/**
 * Adds what each building with chip slots made this step to its type's total (Salvagers count as
 * they unload). Not what's lost because storage is full, or will be when this cycle pays out.
 */
function countMade(w: World, dt: number) {
  const caps = capsOf(w);
  const kept = RESOURCES.filter((r) => w.resources[r] + Math.max(0, w.income[r].pending) < caps[r]);
  if (!kept.length) return;
  for (const b of w.buildings) {
    if (!w.sockets[b.type] || !working(b)) continue;
    const out = outputOf(w, b);
    let sum = 0;
    for (const r of kept) sum += out[r] ?? 0;
    if (sum > 0) w.madeBy[b.type] = (w.madeBy[b.type] ?? 0) + sum * dt;
  }
}

/** Why a chip slot isn't open yet: 'tier' (a building must reach one), 'made' (the type must make more), 'earned' (it waits for the slot before it), 'later' (nothing opens it yet). */
export type SlotLock = 'tier' | 'made' | 'earned' | 'later';

/** Why a building type's chip slot `n` (0 = the first) isn't open yet; null if it is open. In words: names.ts. */
export function slotLock(w: World, type: BuildingType, n: number): SlotLock | null {
  if (n < (w.sockets[type]?.length ?? 0)) return null;
  if (n === 1) return 'made';
  if (n === 2) return slotProgress(w, type, n) >= 1 ? 'earned' : 'tier';
  return 'later';
}

/** How far a building type is toward opening its chip slot `n` (0 to 1; 0 when there's no way to open it yet). */
export function slotProgress(w: World, type: BuildingType, n: number): number {
  const cfg = CONFIG.chipSlots;
  let done = 0;
  if (n === 1) done = (w.madeBy[type] ?? 0) / cfg.resourcesFor2nd;
  if (n === 2) for (const b of w.buildings) if (b.type === type) done = Math.max(done, (b.tier - 1) / Math.max(1, cfg.tierFor3rd - 1));
  return Math.min(1, done);
}

/** Opens building types' next chip slots once they've earned them (see CONFIG.chipSlots). */
function openChipSlots(w: World) {
  const cfg = CONFIG.chipSlots;
  for (const type of Object.keys(w.sockets) as BuildingType[]) {
    const slots = w.sockets[type]!;
    if (slots.length >= cfg.shown) continue;
    if (slotProgress(w, type, slots.length) < 1) continue;
    // (Its highest building: the one that opened the 2nd slot.)
    const best = w.buildings.filter((b) => b.type === type).sort((a, b) => b.tier - a.tier)[0];
    w.notices.push({ kind: 'slot', type, slot: slots.length, at: best ? { tx: best.tx, ty: best.ty } : null });
    slots.push(null);
    w.sounds.push('sfx.slot');
  }
}

/**
 * Salvage drones fly their trips: from home to a spot on the nearest wreck or ruin in range,
 * cut there, fly back and unload. A drone only sets out when its Salvager works, has something
 * in range, metal isn't full and it has unloaded everything; the rest of a trip always finishes.
 */
function updateDrones(w: World) {
  const cfg = CONFIG.drones;
  const ts = CONFIG.map.tileSize;
  const t = w.time;
  for (const b of w.buildings) {
    const count = droneCount(w, b.type);
    if (!count) continue;
    if (!b.drones) {
      b.drones = [];
      for (let i = 0; i < count; i++) b.drones.push({ phase: 'home', start: t, dur: cfg.restSeconds * (i + 1), toX: 0, toY: 0, target: null, bend: 0, load: 0 });
    }
    for (const d of b.drones) {
      // (A few steps at most each time: a long one could finish more than one phase.)
      for (let n = 0; n < 4 && t >= d.start + d.dur; n++) {
        const end = d.start + d.dur;
        if (d.phase === 'home') {
          unload(w, b, d);
          d.shots = undefined;
          if (defending(w, b)) {
            const plan = w.cache.defending.get(b);
            // (One leaves at a time; and only with the energy for a shot.)
            if (!plan || plan.next < 0 || !w.slime[plan.next] || !working(b) || w.resources.energy < droneEnergy(w)) break;
            sortie(w, b, d, plan.next, Math.max(end, t - 0.1));
            plan.next = -1;
            continue;
          }
          const s = w.cache.salvaging.get(b);
          if (d.load > 0 || !s || w.cache.salvageFull) break;
          // Out to a random spot on it (not right at its edge).
          const size = salvageSize(s);
          const hx = (b.tx + 0.5) * ts;
          const hy = (b.ty + 0.5) * ts;
          d.toX = deltaX(hx, (s.tx + 0.15 + Math.random() * (size.w - 0.3)) * ts, MAP_PX_W);
          d.toY = (s.ty + 0.15 + Math.random() * (size.h - 0.3)) * ts - hy;
          d.target = { tx: s.tx, ty: s.ty };
          d.bend = cfg.curve * (0.4 + Math.random() * 0.6) * (Math.random() < 0.5 ? -1 : 1);
          d.phase = 'out';
          d.start = Math.max(end, t - 0.1);
          d.dur = flightSeconds(w, Math.hypot(d.toX, d.toY), b.type);
        } else if (d.phase === 'out') {
          d.phase = 'work';
          d.start = end;
          d.dur = d.shots ? cfg.defend.aimSeconds : cfg.workSeconds;
        } else if (d.phase === 'work') {
          if (d.shots && d.target && droneFires(w, d)) {
            d.start = end;
            d.dur = cfg.defend.aimSeconds;
            continue;
          }
          // Takes what it can carry (the last of it, if that's less); an empty one is gone.
          const s = d.shots === undefined && d.target && salvageAt(w, d.target.tx, d.target.ty);
          if (s && s.tx === d.target!.tx && s.ty === d.target!.ty && s.metal > 0) {
            d.load = Math.min(Math.round(droneCarry(w, b) * coldPace(b)), s.metal);
            s.metal -= d.load;
            // (A past expedition's: its foreign alloys go up to the ship, for the next Command Center.)
            if (s.recycles) fabricate(w, (s.recycles * d.load) / s.full);
            if (s.metal <= 0) {
              s.metal = 0;
              removeSalvage(w, s);
            }
          }
          d.phase = 'back';
          d.start = end;
          d.dur = flightSeconds(w, Math.hypot(d.toX, d.toY), b.type);
          d.bend = -d.bend;
        } else {
          unload(w, b, d);
          d.phase = 'home';
          d.start = end;
          d.dur = cfg.restSeconds;
        }
      }
    }
  }
}

/** What's left of a building, if it had metal in it: a ruin holding ruinShare of the metal spent on it. */
function ruinOf(w: World, b: Building, lookups = true) {
  const metal = Math.round(CONFIG.salvage.ruinShare * b.spent);
  if (metal <= 0) return;
  const s: Salvage = { kind: 'ruin', ruinOf: b.type, tier: b.tier, tx: b.tx, ty: b.ty, metal, full: metal };
  if (lookups) addSalvage(w, s);
  else w.salvage.push(s);
}

function removeSalvage(w: World, s: Salvage) {
  const n = w.salvage.indexOf(s);
  if (n < 0) return;
  w.salvage.splice(n, 1);
  forSalvageTiles(s, (i) => {
    w.cache.salvageAt.delete(i);
    touch(w, i);
  });
}

// ---------- A lost Command Center ----------

/**
 * The Command Center is gone (lost, or the player ended the expedition): a new one is set down on a random safe spot on the same planet.
 * Every building still standing (even one the slime is eating) becomes a ruin to salvage.
 * Resources start again, and so do the slime and the geothermal vents. What the lab has
 * worked out (technologies, chips) is kept: it's knowledge, not things.
 */
export function newExpedition(w: World) {
  nextInHistory(w);
  const older = w.salvage.length;
  for (const b of w.buildings) {
    forTiles(b, (i) => {
      w.tiles[i] = undefined;
      touch(w, i);
    });
    if (b.type !== CONFIG.startBuilding) ruinOf(w, b, false);
  }
  // Together its ruins make part of a Command Center, each by the metal it holds.
  const left = w.salvage.slice(older);
  const metal = left.reduce((sum, s) => sum + s.metal, 0);
  for (const s of left) s.recycles = (CONFIG.rack.recycled * s.metal) / metal;
  clearGround(w);
  w.wakesToday = 0;
  // Everything made is gone; what was learned stays.
  w.research = [];
  w.income = newIncome();
  w.stats = newStats(w.time, recoveryIndex(w));
  w.expeditionCount++;
  w.sites = [];
  w.home = newHomeSpot(w);
  land(w);
}

/**
 * A new planet, when a new version of the game needs one: what was learned is aboard the orbiter, so it's kept (technologies,
 * chips and their slots, and how far the next slots are), and so is the planet's recovery.
 */
export function keepLearned(w: World, before: World) {
  w.techs = before.techs;
  w.chips = before.chips;
  w.sockets = before.sockets;
  w.researched = before.researched;
  w.madeBy = before.madeBy;
  w.nextChipId = before.nextChipId;
  // (Its lakes are others: each as clean as all of them were on the whole.)
  const water = 1 - recoveryOf(before, 'water');
  w.pollution = { ...before.pollution, water: w.pollution.water.map(() => water) };
  w.stats.recoveredFrom = recoveryIndex(w);
  carryHistory(w, before);
}

/** The player ends the expedition: its Command Center is given up (everything else stands until newExpedition). */
export function giveUpCommand(w: World) {
  const command = commandOf(w);
  if (!command) return;
  w.buildings.splice(w.buildings.indexOf(command), 1);
  forTiles(command, (i) => {
    w.tiles[i] = undefined;
    touch(w, i);
  });
}

/** Takes every building off the map, and starts the slime and the geothermal vents again. */
function clearGround(w: World) {
  for (const b of w.buildings) forTiles(b, (i) => (w.tiles[i] = undefined));
  w.buildings = [];
  // The slime starts again.
  for (let i = 0; i < w.slime.length; i++) {
    if (!w.slime[i]) continue;
    w.slime[i] = 0;
    touch(w, i);
  }
  w.slimeFrom.fill(0);
  w.slimeSun.fill(0);
  w.vents = [];
  Object.assign(w.cache.wither, { check: true, cut: new Set(), pieces: [], wounds: new Set() });
  w.nextVentIn = CONFIG.slime.newVentEvery;
  for (const h of w.heatVents) {
    if (h.awake !== h.startAwake) touch(w, h.ty * MAP_W + h.tx);
    h.awake = h.startAwake;
  }
  w.cache = newCache(w.dayPhase, []);
  fillLookups(w);
}

/** A Command Center at World.home, with the slime's first patches and its starting resources. */
function land(w: World) {
  place(w, CONFIG.startBuilding, w.home.tx, w.home.ty);
  for (let i = 0; i < CONFIG.slime.startVents; i++) addVent(w);
  addPressureVent(w);
  addColdSlime(w);
  loadCargo(w);
}

/** What a Command Center lands with: startResources, plus the orbiter's cargo upgrade. */
export function loadCargo(w: World) {
  const caps = capsOf(w);
  const extra = fitted(w, 'cargo');
  for (const r of RESOURCES) w.resources[r] = Math.min(caps[r], Math.floor(CONFIG.startResources[r] + caps[r] * extra));
}

// ---------- Landing sites (between expeditions) ----------

/** Finds as many landing sites as the orbiter's survey upgrade gives a choice of (the first is where it would land anyway). */
export function findSites(w: World) {
  if (!w.sites.length) w.sites = [{ ...w.home }];
  while (w.sites.length < fitted(w, 'survey', 1)) {
    let site = newHomeSpot(w);
    // (Well apart, so there's something to choose; after a few tries, wherever it is.)
    for (let n = 0; n < 20 && w.sites.some((s) => distance(s.tx, s.ty, site.tx, site.ty) < CONFIG.orbiter.siteSpacing); n++) site = newHomeSpot(w);
    w.sites.push(site);
  }
}

/** Chooses where the next Command Center lands (one of World.sites). */
export function chooseSite(w: World, n: number): boolean {
  const site = w.sites[n];
  if (!site || (site.tx === w.home.tx && site.ty === w.home.ty)) return false;
  for (const b of w.buildings) forTiles(b, (i) => touch(w, i));
  clearGround(w);
  w.home = { ...site };
  land(w);
  return true;
}

/** What there is around a landing site: the nearest wreck or ruin, and the nearest geothermal vent (tiles away). */
export function describeSite(w: World, tx: number, ty: number): { salvage: Salvage | null; salvageAt: number; vent: number } {
  let salvage: Salvage | null = null;
  let salvageAt = Infinity;
  for (const s of w.salvage) {
    const d = s.metal > 0 ? tilesTo(s, tx, ty) : Infinity;
    if (d >= salvageAt) continue;
    salvage = s;
    salvageAt = d;
  }
  return { salvage, salvageAt, vent: Math.min(Infinity, ...w.heatVents.map((h) => distance(h.tx, h.ty, tx, ty))) };
}

/**
 * Invests up to `amount` Telemetry in a spoke's next upgrade (never more than is held, or left to
 * pay). What's paid stays; once it's all paid, the upgrade is fitted. Whole numbers only.
 */
export function investUpgrade(w: World, spoke: Spoke, amount: number): 'nothing' | 'part' | 'fitted' {
  const o = w.orbiter;
  const left = leftToPay(o, spoke);
  const pays = Math.floor(Math.min(amount, o.telemetry, left));
  if (pays <= 0 || waitsFor(o, spoke)) return 'nothing';
  o.telemetry -= pays;
  if (pays < left) {
    o.paid[spoke] += pays;
    return 'part';
  }
  // (Hull upgrades also strengthen the Command Center that's waiting to be dropped.)
  changeChips(w, CONFIG.startBuilding, () => {
    o.paid[spoke] = 0;
    o.levels[spoke]++;
  });
  return 'fitted';
}

/** A random spot for a new Command Center: buildable (so not too cold), and near a wreck or ruin to salvage. */
function newHomeSpot(w: World): { tx: number; ty: number } {
  const nc = CONFIG.newCommand;
  const sites = w.salvage.filter((s) => s.metal > 0);
  for (let tries = 0; tries < 20000; tries++) {
    const tx = Math.floor(Math.random() * MAP_W);
    const ty = Math.floor(Math.random() * MAP_H);
    if (!canPlace(w, CONFIG.startBuilding, tx, ty)) continue;
    // (Not right next to a wreck: a little room to build round it.)
    const near = sites.map((s) => tilesTo(s, tx, ty));
    if (near.some((d) => d < 2)) continue;
    if (sites.length && !near.some((d) => d <= nc.nearSalvage)) continue;
    return { tx, ty };
  }
  // (Hardly possible: anywhere it fits, searching out from the middle.)
  for (let r = 0; r < MAP_W; r++)
    for (const dx of [r, -r])
      for (let ty = 0; ty < MAP_H; ty++) {
        const tx = wrapX(START_TILE.tx + dx);
        if (canPlace(w, CONFIG.startBuilding, tx, ty)) return { tx, ty };
      }
  return { ...START_TILE };
}

// ---------- Research lab and chips ----------

export const chipDef = (kind: ChipKind): ChipDef => CONFIG.chips[kind];

/** The field station's lab, if it has one. */
export function labOf(w: World) {
  return w.buildings.find((b) => b.type === 'lab');
}

/** The labs that work (not overgrown by slime, still being built, or without upkeep). Each runs one project. */
export const workingLabs = (w: World) => w.buildings.filter((b) => b.type === 'lab' && working(b));

/** Whether another project can start: a working lab without one. */
export const labFree = (w: World) => w.research.length < workingLabs(w).length;

/** Starts a project, on the first free line of the labs' pictures. */
function startProject(w: World, kind: ChipKind | TechKind) {
  let line = 0;
  while (w.research.some((p) => p.line === line)) line++;
  w.research.push({ kind, left: researchTime(kind), line });
}

/** The chips of one kind in a building type's slots. */
export const chipsOf = (w: World, type: BuildingType, kind: ChipKind) => (w.sockets[type] ?? []).filter((c): c is Chip => c?.kind === kind);

/** How strong a building type's chips of one kind are together (0: none). They add up. */
export const chipSum = (w: World, type: BuildingType, kind: ChipKind) => chipsOf(w, type, kind).reduce((sum, c) => sum + c.strength, 0);

/** The share of its upkeep a building type's chips save, up to a limit (so running a building is never free). */
const upkeepSaved = (w: World, type: BuildingType) => Math.min(CONFIG.upkeep.mostSaved, chipSum(w, type, 'efficient'));

/** How much more upkeep a building type's Learning chips cost it so far (0.1 = 10% more): it grows as they learn. */
export const learningUpkeep = (w: World, type: BuildingType) =>
  chipsOf(w, type, 'learning').reduce((sum, c) => sum + ((chipDef('learning').moreUpkeep ?? 0) * (c.learned ?? 0)) / Math.max(0.01, c.strength), 0);

/** What a building type's chips multiply its upkeep by. */
const chipUpkeep = (w: World, type: BuildingType) => (1 + learningUpkeep(w, type)) * (1 - upkeepSaved(w, type));

/** Working buildings of the same type touching this one (sides and corners), as many as a Cluster chip counts. */
export function clusterOf(w: World, b: Building): number {
  const def = defOf(b.type);
  const near = new Set<Building>();
  for (let dy = -1; dy <= def.tilesHigh; dy++)
    for (let dx = -1; dx <= def.tilesWide; dx++) {
      const n = buildingAt(w, b.tx + dx, b.ty + dy);
      if (n && n.type === b.type && (n.tx !== b.tx || n.ty !== b.ty) && working(n)) near.add(n);
    }
  return Math.min(near.size, chipDef('cluster').most ?? Infinity);
}

/** The chips that profit from the weather. */
export const WEATHER_CHIPS = ['heatshield', 'insulated'] as const;

/** What a building's chips of one of those kinds add to its output just now: nothing unless it's hot (or cold) enough where it stands. */
export function weatherBonus(w: World, b: Building, kind: (typeof WEATHER_CHIPS)[number]): number {
  const sum = chipSum(w, b.type, kind);
  if (!sum) return 0;
  const { above = -Infinity, below = Infinity } = chipDef(kind);
  const degrees = temperatureAt(b);
  return degrees > above && degrees < below ? sum : 0;
}

/** What the output of a building type is multiplied by for its chips that cost output (multiplied together, so it never reaches nothing). */
function outputLeft(w: World, type: BuildingType): number {
  let k = 1;
  for (const kind of ['armoured', 'efficient'] as const) k *= (1 - (chipDef(kind).lessOutput ?? 0)) ** chipsOf(w, type, kind).length;
  return k;
}
const learnedBy = (w: World, type: BuildingType) => chipsOf(w, type, 'learning').reduce((sum, c) => sum + (c.learned ?? 0), 0);

/** What a building's chips multiply its output by: what they add is added up, then what they cost comes off. */
export function chipOutput(w: World, b: Building): number {
  if (!w.sockets[b.type]?.some((c) => c)) return 1;
  const cluster = chipSum(w, b.type, 'cluster');
  let k = 1 + (cluster ? cluster * clusterOf(w, b) : 0) + learnedBy(w, b.type);
  for (const kind of WEATHER_CHIPS) k += weatherBonus(w, b, kind);
  return k * outputLeft(w, b.type);
}

/** What a building type's chips add up to, for the Cortex, in the order it's shown. (neighbour: for each one touching; heat, cold: only while it is; shots: a number, not a share.) */
export const CHIP_TOTALS = ['output', 'neighbour', 'heat', 'cold', 'hp', 'upkeep', 'flight', 'shots'] as const;
export type ChipTotals = Record<(typeof CHIP_TOTALS)[number], number>;
/** As shares of what it does without chips (0.3 = 30% more), so those on output can simply be added together. */
export function chipTotals(w: World, type: BuildingType): ChipTotals {
  const k = outputLeft(w, type);
  return {
    output: (1 + learnedBy(w, type)) * k - 1,
    neighbour: chipSum(w, type, 'cluster') * k,
    heat: chipSum(w, type, 'heatshield') * k,
    cold: chipSum(w, type, 'insulated') * k,
    hp: chipSum(w, type, 'armoured'),
    upkeep: chipUpkeep(w, type) - 1,
    flight: chipsOf(w, type, 'capacitor').length * (chipDef('capacitor').flight ?? 0),
    shots: chipSum(w, type, 'capacitor'),
  };
}

/**
 * A fitted chip that charges up: how far it is toward its next step (0 to 1), or null if it
 * doesn't charge, or is full. Learning: a step a minute. Later chips can count anything else here.
 */
export function chipCharge(c: Chip): number | null {
  if (c.kind !== 'learning') return null;
  const learned = c.learned ?? 0;
  const step = chipDef(c.kind).perMinute ?? 0;
  if (step <= 0 || learned >= c.strength) return null;
  return (learned / step) % 1;
}

/** Learning chips learn while a building of their type works, each on its own. */
function updateLearning(w: World, dt: number) {
  for (const type of CHIP_TYPES) {
    const learning = chipsOf(w, type, 'learning').filter((c) => (c.learned ?? 0) < c.strength);
    if (!learning.length || !w.buildings.some((b) => b.type === type && working(b))) continue;
    for (const c of learning) c.learned = Math.min(c.strength, (c.learned ?? 0) + ((chipDef('learning').perMinute ?? 0) * dt) / 60);
  }
}

/** What the lab still waits for before it can make this kind of chip: how far each need has come (null: nothing). */
export function chipNeeds(w: World, kind: ChipKind) {
  const { needs } = chipDef(kind);
  const { expeditions, resonance } = w.orbiter;
  if (!needs || (resonance.slime >= needs.burned && expeditions >= needs.expeditions)) return null;
  return { burned: resonance.slime, ofBurned: needs.burned, expeditions, ofExpeditions: needs.expeditions };
}

/** How many chips of this kind the labs are making right now. */
const beingMade = (w: World, kind: ChipKind) => w.research.filter((p) => p.kind === kind).length;

/** Whether there are already as many chips of this kind as can ever be fitted (with those being made). */
export function enoughOf(w: World, kind: ChipKind) {
  const { limit, only } = chipDef(kind);
  if (!limit) return false;
  const made = beingMade(w, kind) + w.chips.filter((c) => c.kind === kind).length + CHIP_TYPES.reduce((n, type) => n + chipsOf(w, type, kind).length, 0);
  return made >= limit * (only ?? CHIP_TYPES).length;
}

/** Whether a chip fits in a slot of a building type. `others`: the kinds of chips in that type's other slots. */
export function chipFits(kind: ChipKind, type: BuildingType, others: ChipKind[]) {
  const { limit = Infinity, only } = chipDef(kind);
  return (!only || only.includes(type)) && others.filter((k) => k === kind).length < limit;
}

/** The price of researching the next chip of this kind (those being made count already). */
export function researchCost(w: World, kind: ChipKind): Amounts {
  return scale(chipDef(kind).researchCost, CONFIG.researchCostGrowth ** (w.researched[kind] + beingMade(w, kind)), true);
}

/** Pays for and starts making a chip. Returns false if it can't (no free lab, or too expensive). */
export function tryResearch(w: World, kind: ChipKind) {
  const cost = researchCost(w, kind);
  if (chipNeeds(w, kind) || enoughOf(w, kind)) return false;
  if (!labFree(w) || !canAfford(w, cost)) return false;
  pay(w, cost, 'research');
  startProject(w, kind);
  return true;
}

/** Whether a research kind is a technology (not a chip). */
export const isTech = (kind: ChipKind | TechKind): kind is TechKind => (TECH_KINDS as string[]).includes(kind);
export const techDef = (kind: TechKind): TechDef => CONFIG.techs[kind];
/** Seconds a piece of research takes. */
export const researchTime = (kind: ChipKind | TechKind) => (isTech(kind) ? techDef(kind).researchTime : chipDef(kind).researchTime);

/** Pays for and starts researching a technology. Returns false if it can't (no free lab, done or under way already, or too expensive). */
export function tryResearchTech(w: World, kind: TechKind) {
  const cost = techDef(kind).researchCost;
  const needs = techDef(kind).needs;
  if (techDef(kind).later || !labFree(w) || w.techs.includes(kind) || w.research.some((p) => p.kind === kind) || (needs && !w.techs.includes(needs)) || !canAfford(w, cost)) return false;
  pay(w, cost, 'research');
  startProject(w, kind);
  return true;
}

/** How far a project has got (0 to 1). */
export const projectProgress = (p: Project) => Math.min(1, Math.max(0, 1 - p.left / Math.max(0.01, researchTime(p.kind))));

/** Each working lab moves one project on, the oldest first: with fewer labs than projects, the newest wait. */
function updateResearch(w: World, dt: number) {
  if (!w.research.length) return;
  const labs = workingLabs(w);
  w.research.slice(0, labs.length).forEach((p, i) => {
    p.left -= dt * coldPace(labs[i]);
    if (p.left <= 0) finishProject(w, p);
  });
}

function finishProject(w: World, r: Project) {
  if (isTech(r.kind)) {
    if (!w.techs.includes(r.kind)) w.techs.push(r.kind);
    w.notices.push({ kind: 'tech', tech: r.kind });
    w.sounds.push('sfx.research');
  } else {
    w.chips.push({ id: w.nextChipId++, kind: r.kind, strength: chipDef(r.kind).strength });
    w.researched[r.kind]++;
    w.stats.chips++;
    w.notices.push({ kind: 'chip', chip: r.kind });
    w.sounds.push('sfx.chip');
  }
  w.research = w.research.filter((p) => p !== r);
}

/** Moves a chip from the store into a slot. A chip already in that slot goes back to the store. */
export function socketChip(w: World, chipId: number, type: BuildingType, slot: number) {
  const slots = w.sockets[type];
  const i = w.chips.findIndex((c) => c.id === chipId);
  if (!slots || slot < 0 || slot >= slots.length || i < 0) return false;
  if (!chipFits(w.chips[i].kind, type, slots.flatMap((c, n) => (c && n !== slot ? [c.kind] : [])))) return false;
  changeChips(w, type, () => {
    const [chip] = w.chips.splice(i, 1);
    const old = slots[slot];
    if (old) {
      old.learned = undefined;
      w.chips.push(old);
    }
    // (A Learning chip starts again wherever it's fitted.)
    chip.learned = undefined;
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
    chip.learned = undefined;
    slots[slot] = null;
    w.chips.push(chip);
  });
  return true;
}

/**
 * Makes a change to a type's chips (or the orbiter's upgrades), keeping each building's damage the same: when its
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
