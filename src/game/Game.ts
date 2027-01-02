// Connects input, rules, drawing and sound.

import { dateTime, figure, fmt, percent, plain, price } from '../format';
import { t, type TextName } from '../lang/text';
import { messageWords } from '../messageText';
import { anyOf, buildingName, groundNote, resourceName, salvageName } from '../names';
import { ASSET_ROOT, Assets } from '../engine/assets';
import { Input } from '../engine/input';
import { FrameRate } from '../engine/frameRate';
import { drawGlitch } from '../engine/glitch';
import { LoopMeter, startLoop } from '../engine/loop';
import { Redraw } from '../engine/redraw';
import { clamp } from '../engine/math';
import { PixelRenderer } from '../engine/renderer';
import { Sounds, type SoundKind, type SoundLevel } from '../engine/sound';
import { loadSetting, saveSetting } from '../engine/settings';
import { type Modem, type ModemNotes, createModem, makeModemNotes } from './modem';
import { CORTEX_LOOP, SIGNALS, SOUNDS, investPitch, type CortexSound, type Signal } from './sounds';
import {
  BUILDABLE, RESTORING, RECOVERY_ICON, CHIP_KINDS, CHIP_TYPES, CONFIG, STORAGE, TECH_KINDS, type TechKind, RESOURCES, RESOURCE_ICONS, TEMPERATURE_ICON, type Amounts, type BuildingType, type ChipKind, type ChipPictures, type ClimateMode, type RecoveryPart, type Resource,
} from './config';
import { MAP_H, MAP_PX_H, MAP_PX_W, MAP_W, START_TILE, deltaX, distance, tileIndex, wrapX } from './grid';
import { DISCOVERIES, GOAL_STAGES, discovered, goalDone, goalStage, lowestPart, markGoals, type Discovery, type GoalStage } from './goals';
import { PROTOCOL_STEPS, SCANS, scanShare, stepCount, type Goal, type ProtocolStep, type Scan } from './protocol';
import { START_PHASE, noonX, timeAt } from './sun';
import { drawWorld, isAnimated, type Pointer, buildingsOnScreen } from './render';
import { glitterSignature } from './iceGlitter';
import { waterSignature } from './waterRender';
import { forgetCells } from './farCells';
import { iceLookChanged } from './iceRender';
import { overgrowthStep } from './overgrowth';
import { farSlimeShown, forgetSlime, slimeLookChanged, slimeSpillSignature, slimeSurgeSignature } from './slimeRender';
import { rainSignature } from './rainRender';
import { hazeSignature } from './haze';
import { steamSignature } from './steamRender';
import { modeLights } from './lightRender';
import { droneSignature } from './droneRender';
import { laserSignature } from './laserRender';
import { siphonSignature } from './siphonRender';
import { resonanceLevel } from './resonance';
import { messageOf, remember, type LogEntry, type Message, type UpdateMessage } from './messages';
import { ADVICE, declineAdvice, shotShare } from './stalemate';
import { awardFor, payAward, SPOKES, fitted, levelsOf, waitsFor, type Award, type Spoke, type Waits } from './orbiter';
import { forgetWires, wireSignature } from './wireRender';
import {
  atLimit, buildCost, buildingAt, canAfford, canPlace, chipDef, climateEnergy, climateMode, climateOutside, climateRadius, climateRuns, learningUpkeep, nextClimate, switchClimate, switchDefend, switchLaser, switchShots, giveUpCommand, keepLearned, laserPaused, canDefend, defending, droneShots, chipNeeds, enoughOf, chipFits, createWorld, cycleSeconds, defOf, labOf, maxHp, outputOf, terrainEffect,
  productionRates, researchCost, researchTime, capsOf, commandOf, spinNow, isIdle, storageBonus, storedBy, socketChip, techDef, tryBuild, tryResearch, tryResearchTech, tryUpgrade, unlocked, unsocketChip, turnWhileWaiting, updateWorld, upgradeCost,
  investUpgrade, chooseSite, describeSite, droneCount, droneRange, findSites, mostOf, projectProgress, workingLabs, labFree, loadCargo, readyIn, salvageRate, slotLock, type SlotLock, slotProgress, chipCharge, isTech, newExpedition, printRack, printSeconds, printWhileAway, printingSlot, takeFromRack, placeProblem, slimeNear, CHIP_TOTALS, chipTotals, type ChipTotals, chipsOf, chipSum, weatherBonus, WEATHER_CHIPS, clusterOf, rainingOn, suffersAt, temperatureAt, salvageAt, salvageSize, upkeepOf, working,
  type Building, type Chip, type Notice, type Salvage, type Vent, type World, droneEnergy, shotEnergy, shotLacks, shotUses, underOrbiter,
} from './world';
import { historyText } from './history';
import { archiveOf, archiveStamp } from './archive';
import { cardData, cardPictures, drawCard, hasStation, type CardData, type CardDesign, type CardPictures } from './statusCard';
import { VERSION, loadExpeditions, mergeExpeditions, eraseExpeditions, recordExpedition, type ExpeditionRecord, expeditionStats, type ExpeditionStats } from './expeditionLog';
import { drawShip, type ShipView } from './shipRender';
import { makeSaveFile, saveFileName, type ImportedGame } from './saveFile';
import { PLANET_VERSION, fromSaveText, saves, toSaveText } from './save';
import { newTerrain } from './jobs';
import {
  RECOVERY_PARTS, airLimit, cleanLakes, draws, heals, heatLimit, lakeBeside, lakeEffort, lakeSize, mostTiers, nextTierLimit, paceOf, recoveryAdvice, recoveryBonus, recoveryIndex, recoveryOf, restorersFor, restores, resting, scrubs, soilPace, warmth, waterPace, waterWork,
} from './recovery';
import { TEST_GAME } from './testGame';
import { isWater, type PlanetTerrain } from './terrain';
import { waterLookChanged } from './terrainRender';
import { sunlightSignature } from './buildingLight';
import { prepareSky, remakeNebula } from './sky';
import { getGlobeReady, globeFramePos, globeGeometry, globeSignature, globeTileAt, setGlobeLighter, setGlobeSize, latitudeAt, revealPlaying, shipPoint, yAtLatitude, type MorphView, type SkyAngles } from './globeRender';
import { nightSignature } from './nightRender';
import { freeIdle } from '../engine/idle';
import { averageTemperature, temperatureAround, temperatureWith } from './ice';
import { forecast, type WeatherKind } from './weather';
import { dayAhead, nextShortage, shortageIfBuilt, shortageIfUpgraded, type Shortage } from './upkeepForecast';
import { burstNow } from './auroraRender';
import { refreshThermal, setThermal, thermalOn, thermalStamp } from './thermal';

type Loaded = ReturnType<typeof saves.loadLatest>;

/** One resource in a price, and whether the field station has enough of it. */
export interface PriceLine {
  resource: Resource;
  amount: number;
  enough: boolean;
  /** More than the field station can hold now: it needs more storage first. */
  overCap: boolean;
  /** The resource's icon (a file address). */
  icon: string;
}

/** A chip as the lab window shows it. */
export interface ChipView {
  id: number;
  kind: ChipKind;
  /** Picture URL, or '' if the art is missing. */
  icon: string;
  strength: number;
  /** Fitted: what it has learned so far (a share, in whole percents). */
  learned?: number;
  /** A chip that charges up: how far it is toward its next step (0 to 1; see chipCharge). Null: it doesn't, or it's full. */
  charge: number | null;
}

/** Why none of the labs works. */
function whyLabsStopped(w: World): LabHud['stopped'] {
  const reasons = new Set(w.buildings.filter((b) => b.type === 'lab').map((b) => (b.status !== 'ok' ? 'overgrown' : b.buildLeft > 0 ? 'building' : b.cutOff === 0 ? 'cutOff' : 'unpaid')));
  return reasons.size > 1 ? 'mixed' : ([...reasons][0] ?? null);
}

/** What the lab window shows. */
export interface LabHud {
  open: boolean;
  /** How many labs there are, and how many of them work (not overgrown by slime). Each runs one project. */
  labs: number;
  works: number;
  /** Why no lab works (null: one does). mixed: each for a reason of its own. */
  stopped: 'unpaid' | 'cutOff' | 'overgrown' | 'building' | 'mixed' | null;
  /** Another project can start. */
  free: boolean;
  /** The chips and technologies being made, oldest first. waits: for a lab to work again. */
  research: { kind: ChipKind | TechKind; icon: string; left: number; total: number; line: number; waits: boolean }[];
  /** needs: what it still waits for before it can be made (null: nothing). */
  options: { kind: ChipKind; icon: string; strength: number; time: number; price: PriceLine[]; affordable: boolean; needs: ReturnType<typeof chipNeeds> }[];
  /** Finished for good: technologies, newest first, then chips there can be no more of. */
  learned: { kind: ChipKind | TechKind; icon: string; strength: number }[];
  /** Technologies not researched yet. */
  techs: { kind: TechKind; icon: string; time: number; price: PriceLine[]; affordable: boolean }[];
}

/** The orbiter: its Telemetry, and its window (upgrades, and the Command Centers on it). */
export interface OrbiterHud {
  /** Where the ship is on screen, to click it (CSS pixels: its middle and size). Null when it can't be. */
  ship: { x: number; y: number; w: number; h: number } | null;
  telemetry: number;
  /** Between expeditions, waiting for the player: upgrades can be bought. */
  canBuy: boolean;
  /** Telemetry this expedition would pay if it ended now (null: none is going on). */
  earning: Award | null;
  /** Upgrades bought on each spoke, Telemetry already invested in the next, and the spokes' pictures. */
  levels: Record<Spoke, number>;
  paid: Record<Spoke, number>;
  icons: Record<Spoke, string>;
  /** The energy a shot uses with each of the laser's upgrades, what a drone's uses, and whether Resonance makes them cheaper by now. */
  shotEnergy: number[];
  droneEnergy: number;
  resonates: boolean;
  /** What each spoke's next upgrade waits for, besides Telemetry (null: nothing). */
  waits: Record<Spoke, Waits | null>;
  /** Telemetry's picture. */
  icon: string;
  /** Whole seconds until each Command Center on the rack is ready (0 = it is; whole minutes above a minute, so it changes less often). */
  slots: number[];
}

/** The orbiter's rooms, from left to right. */
export const ROOMS = ['telemetry', 'cortex', 'archive'] as const;
export type Room = (typeof ROOMS)[number];

/** What the Cortex shows: chips in store, and each building type's slots (open or not). */
export interface ChipsHud {
  /** The building type to show first. */
  at: BuildingType;
  /** Chips made and not in a slot. */
  store: ChipView[];
  /** Each slot: the chip in it (null: empty), or why it isn't open yet (null when it's open) and how far it is toward opening (0 to 1). made: the resources the type has made, once that counts (names.ts lockText). */
  slots: { type: BuildingType; icon: string; totals: ChipTotals; slots: { chip: ChipView | null; locked: SlotLock | null; made: string; progress: number }[] }[];
}

/** What the React screen shows. */
/**
 * The globe's camera (the furthest zoom). 'station': it hovers over the ground, turning with the
 * planet, so the field station stays put and the sun and sky wheel round once a day. 'space': it stays
 * still in space, so the sun and sky stay put and the planet spins (its turning makes day and night).
 */
export type GlobeCamera = 'station' | 'space';

/** Real numbers for the boot console (see bootReport). */
export interface BootReport {
  version: string;
  /** Whether an expedition is going on (if not, there's no field station: the next Command Center is still on the ship). */
  underway: boolean;
  /** Buildings standing now, and which kinds. */
  structures: number;
  kinds: BuildingType[];
  /** Share of the planet's tiles covered in slime (0 to 1). */
  slime: number;
  /** What the map's surface is (shares, 0 to 1, adding up to 1): ice (over land or water), open water, and bare land. */
  ice: number;
  water: number;
  land: number;
  /** Buildings not working (overgrown, or switched off for want of upkeep), and whether slime is close enough to a building to set off the warning. */
  offline: number;
  slimeNear: boolean;
  /** The last finished expedition (null: none yet). */
  lastExpedition: ExpeditionRecord | null;
  /** All expeditions together, the current one included: how many, seconds played, buildings built, resources gathered. */
  total: { expeditions: number; time: number; built: number; gathered: number };
}

/** What the flat map's zoom levels are called, by pixels per tile (one without a name shows its pixels). */
const ZOOM_NAMES: Record<number, TextName | undefined> = { 4: 'zoom.continent', 8: 'zoom.region', 16: 'zoom.area', 32: 'zoom.station', 48: 'zoom.close', 64: 'zoom.closer', 96: 'zoom.detail' };

/** The Command Center's words about a stalemate. ends: it recommends ending the expedition (the player chooses). */
export interface Advice {
  ends: boolean;
  title: string;
  lines: string[];
}

/** What a Thermal Siphon's card says about its shots. */
/** What an amount is for that the station can't store: a Siphon's shot, the laser's, a new building or an upgrade. */
export type StorageUse = 'shot' | 'laser' | 'build' | 'upgrade';

export interface ShotView {
  /** What a shot takes. tooMuch: more than the station can store (and still leave what the rest needs). */
  costs: { resource: Resource; icon: string; amount: string; tooMuch: boolean }[];
  /** Whether the player has paused it. */
  paused: boolean;
  /** There's too little storage for a shot. */
  build: boolean;
  /** It's ready, but there's too little of this resource now. */
  waits: Resource | null;
  /** How far along it is to the next shot (0 to 1), or whether its beam is on (null: it isn't working). */
  timer: { firing: boolean; share: number; seconds: number } | null;
}

export interface Hud {
  /** The arrow toward the Command Center when it's off screen (see Game.commandPointer). */
  commandPointer: { x: number; y: number; angle: number; tiles: number } | null;
  /** Red arrows at the screen edge toward the warnings' spots that are off screen (see Game.alertArrows). */
  alertArrows: { key: string; x: number; y: number; angle: number; fading: boolean }[];
  /** Zoomed far out: the Command Center's clickable icon, where it is on screen. */
  commandIcon: { x: number; y: number; icon: string } | null;
  /** The day of this expedition (0 = the one it landed on), and the time at the Command Center in hundredths of a day from midnight (50 = noon). Null without one. */
  spin: { day: number; time: number } | null;
  /**
   * The restoration protocol (goals.ts), but for the first landing ever and the moments between expeditions when something plays.
   * goals: the current stage's (count of most: buildings; share: percents, for the goals about how far the planet is).
   * advice: what the Command Center says about a stalemate. telemetry: held, while waiting to deploy (otherwise 0).
   */
  protocol: {
    stage: GoalStage;
    goals: { id: Goal; done: boolean; count: number; most: number; share: number | null }[];
    scans: { id: Scan; share: number }[];
    advice: Advice | null;
    discoveries: Discovery[];
    telemetry: number;
  } | null;
  /** The welcome screen is up (null: the player has connected): whether they're new, and the time of day at the field station, or where the next one would be (0 noon, 0.5 midnight). */
  /** `base`: a base is down there (it waits, so its clock stands still); without one, the time is the one straight below the ship, and runs. */
  welcome: { first: boolean; time: number; base: boolean } | null;
  /** The planet's average temperature (degrees, freezing at 0), its icon, and whether Thermal View is on. */
  temperature: { planet: number; icon: string; thermal: boolean };
  /** How recovered the planet is, in percent with one decimal: the Recovery Index, and its parts. */
  recovery: { index: number; icon: string; parts: { part: RecoveryPart; share: number }[]; advice: string };
  /** The time of day at the Command Center (0 noon, 0.25 sunset, 0.5 midnight, 0.75 sunrise) and the clock's picture. Null without one, or zoomed out far enough to see day and night on the planet. */
  clock: { time: number; icon: string } | null;
  /** Far orbit: where the planet is on screen (CSS pixels), and the expeditions' statistics to write round it (current: null between expeditions; last: null before any expedition has ended; previous: the one before that, if any; drone: a salvage drone's picture, for the tally; telemetry: null when no record has it). Null at any other zoom. */
  orbit: { x: number; y: number; r: number; current: ExpeditionStats | null; last: ExpeditionRecord | null; previous: ExpeditionRecord | null; all: ExpeditionStats & { expeditions: number; telemetry: number | null }; drone: { file: string; w: number; h: number; frames: number; fps: number } } | null;
  /**
   * Between expeditions (null: an expedition is going on). signal: the console tells how the last one ended;
   * leaving: pulling out to the ship; waiting: for the player to deploy; dropping: the new
   * Command Center is on its way. ready: how many the ship has; nextIn: seconds until the one
   * being printed is ready; below: from the ship's middle to the edge of its hull, above or below (CSS pixels).
   * award: the Telemetry the expedition paid. sites: what's around each landing site there is to choose
   * from, in words (empty: no choice).
   */
  landing: { stage: Stage; how: 'lost' | 'ended'; ready: number; nextIn: number | null; below: number; award: Award | null; sites: { notes: string[]; chosen: boolean }[] } | null;
  orbiter: OrbiterHud;
  /** The zoom levels, closest last (id: 'far', 'orbit' = the globe, then pixels per tile: '4px' ...), which one the view is at or heading for, and the pictures at the two ends. */
  zoom: { levels: { id: string; name: string }[]; current: number; icons: { orbiter: string; command: string } };
  resources: {
    id: Resource;
    name: string;
    icon: string;
    amount: number;
    /** Paid out at the end of each cycle (at the current rate). */
    perCycle: number;
    /** Seconds per cycle. */
    cycle: number;
    /** The most the field station can hold. */
    cap: number;
  }[];
  /** The marks that count down to the next income: how many are lit, of how many (one a second). */
  incomePips: { lit: number; of: number };
  /** Which set of buildings the build bar shows: producers, or storage (while Shift is held, the other one). */
  /** (restore: only shown once one of its buildings is researched.) */
  buildTab: BuildTab;
  restoring: boolean;
  build: {
    type: BuildingType;
    name: string;
    /** The building's picture (a file address). */
    icon: string;
    key: number;
    price: PriceLine[];
    affordable: boolean;
    active: boolean;
    /** The field station already has as many as it may. */
    limitReached: boolean;
    /** ...and how many that is. */
    most: number;
    /** Where it can go, if that's limited (a tooltip). */
    hint: string;
    /** What it uses up while it works (empty: nothing). */
    upkeep: UpkeepLine[];
    /** The resources there isn't enough of (empty: it can be afforded), and how much of the whole price there is (whole percent). */
    short: ShortLine[];
    saved: number;
    /** A resource that would run out with one more of these (null: none soon). */
    shortage: ShortageLine | null;
  }[];
  selected: {
    /** Which one (its place on the map). */
    key: string;
    name: string;
    isLab: boolean;
    isCommand: boolean;
    /** The Command Center only: goes up with each message in its console, its picture, and the stripes of the old tube screen look. */
    console: { version: number; icon: string; stripes: string; settings: string } | null;
    /** The Command Center: what its laser knows about the slime (null: it has no laser, and nothing's been learned). next: sectors for the next milestone (null: it knows everything). energy: what a shot uses. */
    resonance: { level: number; burned: number; next: number | null; energy: number } | null;
    /** The Command Center: whether its laser is on (null: it has none), and what a shot needs when that's more than the station can store (null: it can). And what it says about a stalemate (null: nothing). */
    laser: { on: boolean; needs: { icon: string; energy: number } | null } | null;
    tier: number;
    maxTier: number;
    /** What it takes before it can be upgraded further (null: nothing, or it's at the top). */
    nextTier: string | null;
    hp: number;
    maxHp: number;
    status: Building['status'];
    /** Whole seconds left as overgrown or consumed. */
    statusLeft: number;
    /** Whole seconds of building work left (0 = finished). */
    buildLeft: number;
    /** What it makes per income cycle (whole numbers). */
    output: { resource: Resource; amount: number }[];
    /** Seconds per income cycle. */
    cycle: number;
    /** A storage building: how much more it lets the field station hold (empty: not storage). */
    stores: { resource: Resource; amount: number }[];
    /** How the ground it stands on changes what it makes, in words (empty: it doesn't). */
    terrain: string[];
    /** A Climate Regulator: whether it's switched on, and what it does, in words. */
    climate: { mode: ClimateMode; next: ClimateMode; does: string } | null;
    /** A Thermal Siphon that can fire. */
    shot: ShotView | null;
    /** What a building that restores the planet does, line by line (null: another kind). */
    restores: string[] | null;
    /** A Salvager that can defend: whether it does now, and what its drones do then (null: it can't). */
    defend: { on: boolean; does: string } | null;
    /** A Salvager: what it's stripping, in words ('' for other buildings). */
    salvaging: string;
    /** What it uses up while it works (empty: nothing). */
    upkeep: UpkeepLine[];
    /** Switched off: the field station can't pay its upkeep. `decays`: it's losing hit points. */
    unpaid: boolean;
    decays: boolean;
    /** No route to the Command Center: whole seconds of reserve power left (null: it has one). */
    cutOff: number | null;
    /** Too hot (losing hit points) or too cold (working slower) for it, or making more in the rain. */
    weather: 'hot' | 'cold' | 'rain' | '';
    /** Null at the top tier. */
    upgrade: { price: PriceLine[]; affordable: boolean; /** What there isn't enough of, and how long until there is. */ short: ShortLine[]; changes: UpgradeChange[]; shortage: ShortageLine | null } | null;
  } | null;
  /** A wreck or ruin chosen: its name and metal left (whole numbers), and how many Salvagers are on it. */
  salvage: { key: string; name: string; metal: number; full: number; salvagers: number; command: boolean; recycles: string } | null;
  /** The mouse is over a slime tile (with no building on it). */
  hoverSlime: boolean;
  /** While placing a building whose output depends on the ground: how the spot under the mouse changes it. */
  placeTerrain: { name: string; notes: string[] } | null;
  /** While placing: why it can't go under the mouse, when the player should be told (null otherwise). */
  placeWarning: ReturnType<typeof placeProblem>;
  /**
   * While placing a building the field station can't afford yet: next to the pointed tile (x, y in CSS
   * pixels: its right edge, middle), each resource it's short of: how much it has and needs, and
   * about how many seconds until income covers it (null: never at this income; overCap: it needs
   * more storage first). Null when it can be afforded (or nothing is being placed).
   */
  placeShort: { x: number; y: number; lines: ShortLine[] } | null;
  /** The field station's sensors saw slime grow near a building: how near (null otherwise). `toward`, in each warning: from the middle of the screen to its spot. */
  slimeAlert: { text: string; toward: { x: number; y: number } } | null;
  /** Things finished or earned, newest first (see Game.goToAnnouncement). */
  announcements: { id: number; title: string; text: string; icon: string; hint: string; /** Clicking it shows the restoration protocol. */ protocol: boolean; /** Clicking it offers to load the newer build (ConnectionLost.tsx). */ update: boolean }[];
  /** The sun is about to burst. */
  solarAlert: boolean;
  /** A heatwave or cold snap about to harm the field station, or harming it now (null: neither). */
  weatherAlert: { title: string; text: string; kind: WeatherKind | 'rain'; toward?: { x: number; y: number } } | null;
  /** Buildings switched off for want of upkeep, or about to be (null: neither). */
  upkeepAlert: { title: string; text: string; toward?: { x: number; y: number } } | null;
  /** Something takes more than the station can store: what it's for, and the amounts that don't fit (null: nothing to say now). */
  storageAlert: { what: StorageUse; type: BuildingType; costs: { resource: Resource; icon: string; amount: string }[]; toward?: { x: number; y: number } } | null;
  lab: LabHud;
  /** The room of the orbiter the player is in (null: not aboard). */
  room: Room | null;
  chips: ChipsHud;
  save: {
    /** Whole seconds since the last save, or null before the first. */
    savedAgo: number | null;
    /** Storage refused the last save (full or blocked). */
    failed: boolean;
    /** Something to tell the player about loading (e.g. a damaged save), or ''. */
    notice: string;
    /** Backups, newest first: which one, when it was saved (Date.now() style), and what it says about itself (save.ts readAbout). */
    backups: { n: number; savedAt: number; about?: unknown }[];
  };
  /** The status card's window; station: there's a field station to draw. */
  expeditionLog: {
    open: boolean;
    /** Only filled while open, newest first. */
    expeditions: ExpeditionRecord[];
    /** The expedition that just ended (marked in the list), if the log opened because an expedition ended. */
    justEnded: ExpeditionRecord | null;
  };
  /** How loud the sound effects and the music are, and whether they're muted. */
  sound: Record<SoundKind, SoundLevel>;
  /** Time is fast-forwarded (F, only while developing). */
  fastForward: boolean;
  /** Art or sound that failed to load. */
  problems: string[];
  /** On the globe: which camera it uses, and the buttons' pictures (they replace the build buttons). Null when not on the globe. */
  globeCamera: { mode: GlobeCamera; icons: Record<GlobeCamera, string> } | null;
  /** The planet's load-in (reveal) is playing on the globe: the boot console shows meanwhile. */
  boot: boolean;
}

export class Game {
  private world: World;
  private input: Input;
  private renderer: PixelRenderer;
  /** Most frames drawn per second (Options). The mouse pointer and the panels aren't drawn by the game, so they stay smooth. */
  /** How often it draws: the limit chosen in Options, or more while the view moves or the player is doing something. */
  private frameRate = new FrameRate(CONFIG.frameCaps[0], () => CONFIG.frameBoost, () => this.animating || !!this.fly || !!this.slide || revealPlaying() || this.stage === 'leaving' || this.stage === 'dropping');
  /** The loop's totals at the last performance reading (see readPerformance). */
  private meter = new LoopMeter();
  private canvas: HTMLCanvasElement;
  private stopLoop: () => void;
  private lastHud = '';
  /** When the on-screen panels were last worked out (performance.now() ms), and what they depended on then. */
  private hudAt = 0;
  private hudState = '';
  /** What the last drawn frame showed (see frameSignature): when nothing changed, drawing is skipped. */
  private redraw = new Redraw();
  /** Between expeditions: see Hud.landing (null: an expedition is going on). No time passes in the field station meanwhile (but the planet turns). */
  private stage: Stage | null = null;
  private stageHow: 'lost' | 'ended' = 'lost';
  /** How far below its spot the ship is drawn now (a share of globe.far.ship.offset): it waits in the middle of the view between expeditions. */
  private shipOffset = 1;
  private onResize = () => this.renderer.resize();
  private assets: Assets;
  private sounds: Sounds;
  private onHud: (hud: Hud) => void;

  /** Camera centre, in game pixels. Starts on the Command Center. */
  private camX = (START_TILE.tx + 0.5) * CONFIG.map.tileSize;
  private camY = (START_TILE.ty + 0.5) * CONFIG.map.tileSize;
  /** Which of CONFIG.camera.zoomSteps the view is at (0 = the globe, where a game always opens). */
  private zoomIndex = 0;

  /** Far orbit: the globe view again, with the planet smaller (globe.far) and the ship in view. farT: how far out it is now (0 to 1). */
  private far = false;
  private farT = 0;
  /**
   * The welcome screen (WelcomeScreen.tsx) is up until the player connects: nothing is drawn yet, and an
   * expedition stands still. `first`: a new player. `since`: when it came up (performance.now() ms).
   */
  private welcome: { first: boolean; since: number } | null = { first: false, since: performance.now() };
  /** The sound while the welcome screen's rings are moved, and its notes (null: not made yet, or done with). */
  private modem: Modem | null = null;
  private modemNotes: ModemNotes | null = null;
  /** A new Command Center on its way: where the ship and the camera were, the seconds since it set off, and which slot it's from. */
  private drop: { fromTx: number; fromTy: number; fromCamX: number; fromTilt: number; t: number; slot: number } | null = null;
  /** The finished expeditions' statistics, for far orbit (null: to be worked out again). */
  private finished: { expeditions: number; last: ExpeditionRecord | null; previous: ExpeditionRecord | null; all: ExpeditionStats; telemetry: number | null } | null = null;
  /** The current expedition's statistics as last shown in far orbit, for which one, and when. */
  private current: { stats: ExpeditionStats; expeditionCount: number; at: number } | null = null;

  /** Real seconds until the next autosave. */
  private saveIn = CONFIG.save.autosaveEvery;
  /** When the game last saved / made a backup (Date.now() style). */
  private lastSavedAt: number | null = null;
  private lastBackupAt = Date.now();
  private saveFailed = false;
  private saveNotice = '';
  private backups = saves.listBackups();

  /** How far the globe is tipped toward you (radians: 0 = straight on at the equator, more = the north pole shows). Dragging up and down changes it. */
  private globeTilt = 0;
  /** The total distance the view has gone round the planet (game pixels; unlike camX it doesn't wrap), so the sky turns smoothly past the map's seam. `shownX`: camX as last drawn. */
  private turnX = 0;
  private shownX = 0;
  /** The globe's camera (see GlobeCamera). */
  private globeCamera: GlobeCamera = 'station';
  /** The planet's turning so far: the noon column as a running total (not wrapped; null until first seen), and as last seen. */
  private noonTurn = 0;
  private lastNoon: number | null = null;
  /** How far the player has turned the globe by hand, as running totals (game pixels round, radians of tip). Only that part turns the further sky balls slower. */
  private dragX = 0;
  private dragTilt = 0;
  /** Flying the globe camera over the field station (switching to 'station'), like a satellite moving into a new orbit: t 0 -> 1, from where, how far round (game pixels) and to what tip. */
  private orbitFly: { t: number; fromX: number; dx: number; fromTilt: number; toTilt: number } | null = null;
  /** Zooming between the flat map and the globe (t: 0 -> 1 as it plays). `fromCamX`/`fromTilt`: where the view started round the planet and how far it was tipped. `then`: what to do once it's over. */
  private morph: { toGlobe: boolean; t: number; fromCamX: number; fromTilt: number; then: (() => void) | null } | null = null;
  /** A quick zoom homing in on a spot (x, y game pixels), from zoom `from` to step `to`. `offX`/`offY`: where the camera started, from the spot. `hold`: the spot stays where it is on screen instead (the wheel, a pinch, the zoom list), and the map can be moved and clicked meanwhile. */
  private fly: { t: number; from: number; to: number; x: number; y: number; offX: number; offY: number; hold: boolean; seconds: number } | null = null;

  /** Time running devFastForward times faster (F, only while developing). */
  private fastForward = false;
  /** Slime tiles of each vent's patch already checked for the warning, and the warning shown (until, in ms). */
  private alertSeen = new WeakMap<Vent, number>();
  private alert = { key: '', tiles: 0, until: 0, tx: 0, ty: 0 };
  /** The weather warning's spot, and which warning it's for (as last seen, in ms). */
  private weatherSpot: { key: string; tx: number; ty: number; seenAt: number } | null = null;
  /** Warnings' spots to point at, until when (ms): by what raised them (one per slime patch, one for the weather). */
  private alertSpots = new Map<string, { tx: number; ty: number; until: number }>();

  /** The expedition log window. The field station waits (no time passes) while it's open. */
  private expeditionLogOpen = false;
  private expeditions: ExpeditionRecord[] = [];
  private justEnded: ExpeditionRecord | null = null;

  private placing: BuildingType | null = null;
  /** The build bar's chosen tab (holding Shift shows the other one). */
  private buildTab: BuildTab = 'make';
  private shiftHeld = false;
  private labOpen = false;
  /** The room of the orbiter the player is in (null: not aboard), or on the way up to; and where the view was before (null: in far orbit). */
  private room: Room | null = null;
  private climbing: Room | null = null;
  private shipFrom: { selected: Building | null; camX: number; camY: number; zoomIndex: number; globeTilt: number } | null = null;
  /** The building type whose side of the Cortex was in front last. */
  chipsAt: BuildingType = CHIP_TYPES[0];
  /** Which set of pictures the chips have (Options; remembered in this browser, not in the save). */
  chipPictures: ChipPictures = CONFIG.chipPictures.find((s) => s === loadSetting('chipPictures')) ?? CONFIG.chipPictures[0];
  /** The Telemetry the expedition that just ended paid. */
  private award: Award | null = null;
  /** The landing sites as shown, and which ones they were worked out for. */
  private siteNotes: { key: string; notes: string[][] } = { key: '', notes: [] };
  private selected: Building | null = null;
  /** A wreck or ruin chosen, to see its metal. */
  private selectedSalvage: Salvage | null = null;
  /** Mouse is over the map itself (not over a menu or outside the window). */
  private mouseOnMap = false;
  /** Fingers (or the mouse button) down on the map: where each is now, in CSS pixels on the canvas. */
  private pointers = new Map<number, { x: number; y: number }>();
  /** The current press: where it started, and whether it became a drag or pinch (so it isn't a tap). */
  /** How much of the screen's top a bar covers (CSS pixels; phones): edge arrows stay below it. */
  topBar = 0;
  private press: { x: number; y: number; dragging: boolean; viewOnly: boolean } | null = null;
  /** While pinching: how far apart the two fingers were at the last zoom step. */
  private pinchDistance = 0;
  /** What was last used on the map: 'mouse', 'touch' or 'pen'. Only the mouse shows a hover outline. */
  private pointerType = 'mouse';
  /** Taps and clicks (press and release without dragging) waiting to be handled: where they were, in CSS pixels on the canvas. */
  private clicks: { x: number; y: number }[] = [];
  private cleanup: (() => void)[] = [];

  /** `say`: shows what's going on while the game loads; `busy` waits until it's on the screen (loading.ts). */
  static async create(canvas: HTMLCanvasElement, onHud: (hud: Hud) => void, say: { art: (here: number, total: number) => void; busy: () => Promise<void> }) {
    // The art is asked for first: it arrives while the save is opened, which stops the page for a moment.
    let asked = () => {};
    const allAsked = new Promise<void>((done) => (asked = done));
    const art = Assets.load((here, total) => {
      if (here === 0) asked();
      say.art(here, total);
    });
    // (If the list of art can't be read, this stops here with the reason.)
    await Promise.race([allAsked, art]);
    await say.busy();
    // (A test game is made and put in memory as the latest save, to be loaded like any other.)
    if (import.meta.env.DEV && TEST_GAME) await (await import('./stages')).openStage(TEST_GAME);
    let loaded = saves.loadLatest();
    // A save from an older version of the game (e.g. before a new kind of terrain): its expedition is ended
    // (recorded in the expedition log, and kept as a backup), and a new one starts.
    let ended: ExpeditionRecord | null = null;
    let before: World | undefined;
    if (loaded && loaded.planetVersion !== PLANET_VERSION) {
      ended = recordExpedition(loaded.world, 'update');
      saves.backupStored(loaded.from);
      // (The orbiter's upgrades, research and chips are kept, and the expedition pays its Telemetry unless it already had.)
      if (!loaded.world.landing) payAward(loaded.world);
      before = loaded.world;
      loaded = null;
    }
    // No save yet: the new planet's terrain is made in the background while the art loads.
    const [assets, sounds, terrain] = await Promise.all([art, Sounds.load(CONFIG.masterVolume), loaded ? null : newTerrain()]);
    await say.busy();
    void sounds.make(SOUNDS);
    // All the art in one picture: faster to draw and lighter on memory.
    assets.packAtlas();
    const game = new Game(canvas, assets, sounds, onHud, loaded, terrain, before);
    // (Without them, the modem only lacks its last part.)
    void makeModemNotes().then((notes) => (game.modemNotes = notes)).catch(() => {});
    if (TEST_GAME) game.skipWelcome();
    if (ended) {
      game.justEnded = ended;
      game.openExpeditionLog();
    }
    return game;
  }

  private constructor(canvas: HTMLCanvasElement, assets: Assets, sounds: Sounds, onHud: (hud: Hud) => void, loaded: Loaded, terrain: PlanetTerrain | null, before?: World) {
    this.canvas = canvas;
    this.assets = assets;
    this.sounds = sounds;
    this.onHud = onHud;
    this.world = this.loadOnStart(loaded, terrain, before);
    this.input = new Input(canvas);
    this.input.pinchStep = CONFIG.camera.pinchStep;
    this.renderer = new PixelRenderer(canvas);
    // The sky's nebula is made in the background, ready for the first zoom out.
    prepareSky();
    this.renderer.setZoom(CONFIG.camera.zoomSteps[this.zoomIndex], true);
    if (this.world.landing) this.waitToDeploy();
    else {
      // The planet appears in the welcome screen's ring: in far orbit, where the view stays.
      this.far = true;
      this.farT = 1;
    }
    this.welcome!.first = !this.underway && loadExpeditions().length === 0;
    window.addEventListener('resize', this.onResize);
    this.cleanup.push(() => this.frameRate.destroy());
    const enter = () => (this.mouseOnMap = true);
    const leave = () => (this.mouseOnMap = false);
    canvas.addEventListener('pointerenter', enter);
    canvas.addEventListener('pointerleave', leave);
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onUp);
    // Save when the tab is hidden or closed (the game doesn't run in the background).
    // (Coming back to the tab counts as opening the game again, for what goes on while it's closed.)
    let hiddenAt: number | null = null;
    const saveIfHidden = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        this.save();
      } else if (hiddenAt !== null) {
        printWhileAway(this.world, (Date.now() - hiddenAt) / 1000);
        hiddenAt = null;
      }
    };
    const saveNow = () => this.save();
    document.addEventListener('visibilitychange', saveIfHidden);
    window.addEventListener('pagehide', saveNow);
    this.cleanup.push(() => {
      document.removeEventListener('visibilitychange', saveIfHidden);
      window.removeEventListener('pagehide', saveNow);
      canvas.removeEventListener('pointerenter', enter);
      canvas.removeEventListener('pointerleave', leave);
      canvas.removeEventListener('pointerdown', this.onDown);
      canvas.removeEventListener('pointermove', this.onMove);
      canvas.removeEventListener('pointerup', this.onUp);
      canvas.removeEventListener('pointercancel', this.onUp);
    });
    this.stopLoop = startLoop(
      (dt) => this.update(dt),
      (dt) => this.render(dt),
      () => 1 / this.frameRate.now,
    );
  }

  // ---------- Called by the on-screen buttons ----------

  /** Pick a building to place (picking the same one again stops placing). */
  choose(type: BuildingType) {
    if (this.stage) return;
    this.hudAt = 0;
    this.placing = this.placing === type ? null : type;
    if (this.placing) {
      this.selected = null;
      this.priceTooBig('build', type, buildCost(this.world, type));
    }
  }

  /** Closes the card about the building that's selected. */
  closeCard() {
    this.hudAt = 0;
    this.selected = null;
  }

  /**
   * A building dragged from the build bar with a finger, now at (x, y) on the page: it's shown on the
   * tile a little above the fingertip, as if pointed at with a mouse. `onMap`: false over the build bar.
   */
  carry(type: BuildingType, x: number, y: number, onMap: boolean) {
    if (this.stage || this.globe || atLimit(this.world, type)) return;
    this.hudAt = 0;
    if (this.placing !== type) this.priceTooBig('build', type, buildCost(this.world, type));
    this.placing = type;
    this.selected = null;
    this.selectedSalvage = null;
    const rect = this.canvas.getBoundingClientRect();
    this.carried = { at: onMap ? { x: x - rect.left, y: y - rect.top - CONFIG.dragLift } : null };
  }

  /** The finger let go: builds it there if it can (`build`: false when the drag was interrupted). */
  putDown(build: boolean) {
    if (!this.carried) return;
    const tile = this.hoveredTile();
    if (build && tile && this.placing) tryBuild(this.world, this.placing, tile.tx, tile.ty);
    this.hudAt = 0;
    this.carried = null;
    this.placing = null;
  }
  /** While a building is dragged from the build bar: where it's shown (CSS pixels on the canvas; null: nowhere, the finger is over the bar). */
  private carried: { at: { x: number; y: number } | null } | null = null;

  /** The Climate Regulator's button: on or off. */
  switchClimate() {
    this.hudAt = 0;
    if (this.selected) switchClimate(this.world, this.selected);
  }

  /** Pauses the selected Thermal Siphon, or starts it again. */
  switchShots() {
    this.hudAt = 0;
    if (this.selected) switchShots(this.selected);
  }

  /** Pauses the Command Center's laser, or starts it again. */
  switchLaser() {
    this.hudAt = 0;
    switchLaser(this.world);
  }

  /** The player keeps going, whatever the Command Center recommends. */
  declineAdvice() {
    this.hudAt = 0;
    declineAdvice(this.world);
  }

  /** Switches the selected Salvager between salvaging and defending. */
  switchDefend() {
    this.hudAt = 0;
    if (this.selected) switchDefend(this.world, this.selected);
  }

  upgradeSelected() {
    this.hudAt = 0;
    const b = this.selected;
    if (!b || tryUpgrade(this.world, b)) return;
    const cost = upgradeCost(this.world, b);
    if (cost) this.priceTooBig('upgrade', b.type, cost, b);
  }

  /** Open or close the lab window (it only opens if the field station has a lab). */
  toggleLab(open = !this.labOpen) {
    if (this.stage) return;
    this.hudAt = 0;
    this.labOpen = open && !this.room && !this.climbing && !!labOf(this.world);
  }

  /**
   * Goes to a room of the orbiter: from another one straight away, from far orbit too, and from anywhere
   * else by flying up first (`direct`: at once, without the flight). leaveShip comes back to where the view was. `side`: the building type the Cortex opens at.
   */
  openShip(room: Room, { side = this.selected?.type, direct = false }: { side?: BuildingType; direct?: boolean } = {}) {
    if (room === this.room || this.climbing || (this.stage && this.stage !== 'waiting')) return;
    // (Not over the welcome screen, nor while the planet loads in.)
    if (this.welcome || (this.globe && revealPlaying()) || (this.stage && this.animating)) return;
    this.hudAt = 0;
    if (side && CHIP_TYPES.includes(side)) this.chipsAt = side;
    if (this.room) {
      this.sounds.play('sfx.door', { volume: CONFIG.ui.ship.doorVolume });
      this.room = room;
      return;
    }
    const { selected, camX, camY, zoomIndex, globeTilt, far } = this;
    this.closePanels();
    const from = { selected, camX, camY, zoomIndex, globeTilt };
    if (direct && !far && !this.animating) {
      this.setView({ camX, camY, zoomIndex: 0 });
      this.far = true;
      this.farT = 1;
      this.shipFrom = from;
      this.room = room;
      this.sounds.play('sfx.door', { volume: CONFIG.ui.ship.doorVolume });
      return;
    }
    this.shipFrom = far ? null : from;
    this.climbing = room;
    if (!far) this.zoomWant = -1;
    this.climb();
  }

  /** On the way up to the orbiter: goes aboard once the view is out there. (Zooming somewhere else calls it off.) */
  private climb() {
    if (!this.climbing) return;
    if (!this.far) {
      if (this.zoomWant !== -1) this.climbing = this.shipFrom = null;
      return;
    }
    if (this.animating) return;
    this.room = this.climbing;
    this.climbing = null;
    this.hudAt = 0;
  }

  /** Leaves the orbiter: back to where the view was when it was opened (or stays in far orbit, if it was there). */
  leaveShip() {
    if (!this.room) return;
    this.hudAt = 0;
    this.room = null;
    const from = this.shipFrom;
    this.shipFrom = null;
    if (!from || this.stage) return;
    this.camX = from.camX;
    if (from.zoomIndex === 0) {
      this.globeTilt = from.globeTilt;
      this.far = false;
      return;
    }
    this.fromGlobe(from.camX, from.camY, () => {
      if (from.selected && this.world.buildings.includes(from.selected)) this.selected = from.selected;
      if (from.zoomIndex > 1) this.flyTo(from.camX, from.camY, from.zoomIndex);
    });
  }

  /** C: up to the Cortex, or out of it. */
  private toggleCortex() {
    if (this.room === 'cortex') this.leaveShip();
    else this.openShip('cortex');
  }

  /** A sound of the Cortex. */
  cortexSound(what: CortexSound) {
    this.sounds.play(`sfx.cortex.${what}`, { volume: CONFIG.ui.cortex.volume[what] });
  }

  /** Invest Telemetry in a spoke's next upgrade for the orbiter; it's fitted once it's all paid (only between expeditions). */
  investUpgrade(spoke: Spoke, amount: number) {
    const done = this.stage === 'waiting' ? investUpgrade(this.world, spoke, amount) : 'nothing';
    if (done === 'nothing') return;
    this.hudAt = 0;
    if (done === 'part') {
      // (Bit by bit while it's held down: saved once that pauses.)
      this.saveIn = 1;
      return;
    }
    this.sounds.play('sfx.orbiter');
    findSites(this.world);
    this.save();
  }

  /** The welcome screen's rings have joined: the planet loads in. */
  connect() {
    if (!this.welcome) return;
    // (The ship's printing doesn't stand still, as when the game is closed.)
    if (!this.stage) printWhileAway(this.world, (performance.now() - this.welcome.since) / 1000);
    // (A new player arrives at the end of the night, however long they were on the welcome screen.)
    if (this.welcome.first && this.world.landing && !TEST_GAME) this.world.dayPhase = START_PHASE;
    this.welcome = null;
    this.modem?.close();
    this.modem = null;
    this.modemNotes = null;
    this.hudAt = 0;
  }

  /** A test game (testGame.ts) starts straight away, close to the Command Center (or at the ship, between expeditions). */
  private skipWelcome() {
    this.connect();
    if (this.stage) return;
    const step = CONFIG.camera.zoomSteps.indexOf(1);
    this.setView({ camX: this.camX, camY: this.camY, zoomIndex: step < 0 ? 1 : step });
  }

  /** Whether the browser lets sound play yet. */
  get soundAwake() {
    return this.sounds.awake;
  }

  /** A sound of the welcome screen or the startup log. */
  signal(what: Signal) {
    this.sounds.playSoon(SIGNALS[what].sound, { volume: SIGNALS[what].volume });
  }

  /** While the camera is over the field station in far orbit: from the screen's middle down to the lowest edge of the ship's hull (screen points). */
  get shipBelow() {
    const { offset, scale, margin } = CONFIG.globe.far.ship;
    return offset + ((this.assets.get('ship.rack').frames[0]?.h ?? 0) / 2 - margin) * scale;
  }
  /** Canvas pixels per screen point in the game's picture (fewer with Options → Sharpness "Lighter"). */
  get density() {
    return this.renderer.resolution * (window.devicePixelRatio || 1);
  }
  /** While the rings are heard (held on the welcome screen, or shown for a newer build): how well they line up (0 to 1). Null: silent. Call it every frame. */
  tuneModem(aligned: number | null) {
    const live = this.sounds.live;
    if ((!this.welcome && !this.held && !this.choosing) || !live || (!this.modem && aligned === null)) return;
    this.modem ??= createModem(live.ctx, live.out, () => this.modemNotes);
    // (0.4: as on the preview page, where the volume was picked.)
    this.modem.set(aligned ?? 0, aligned === null ? 0 : CONFIG.ui.welcome.modemVolume * 0.4);
  }

  /** The tone while an upgrade is held down and paid: `step` 1 to 9 for 10% to 90% of its price. */
  investTone(step: number) {
    this.sounds.play('sfx.invest', { pitch: investPitch(step), always: true });
  }

  /** Between expeditions: choose where the next Command Center lands. */
  chooseSite(n: number) {
    if (this.stage !== 'waiting' || !chooseSite(this.world, n)) return;
    this.hudAt = 0;
    forgetSlime();
    this.save();
  }

  /** Draws the orbiter onto a canvas of its own (its window), `scale` times its size in orbit. Sizes the canvas to fit. */
  drawOrbiter(canvas: HTMLCanvasElement, scale: number) {
    const art = this.assets.get('ship.rack').frames[0];
    const ctx = canvas.getContext('2d');
    if (!art || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    // (Whole screen pixels for each of its own, so they stay even.)
    const px = Math.max(1, Math.round(CONFIG.globe.far.ship.scale * scale * dpr));
    const w = art.w * px;
    const h = art.h * px;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      canvas.style.width = `${w / dpr}px`;
      canvas.style.height = `${h / dpr}px`;
    }
    ctx.clearRect(0, 0, w, h);
    drawShip(ctx, this.assets, { tx: 0, ty: 0, offset: 0, rack: this.world.rack, alpha: 1, screenWidth: 0, drop: null }, { x: w / 2, y: h / 2 }, px / CONFIG.globe.far.ship.scale);
  }

  /** The build bar's tab shown now (Shift held: the other one). */
  private shownTab(): BuildTab {
    return this.shiftHeld ? (this.buildTab === 'make' ? 'store' : 'make') : this.buildTab;
  }
  private shownBuildList(): BuildingType[] {
    return { make: BUILDABLE, store: STORAGE, restore: RESTORING }[this.shownTab()];
  }

  /** Switch the build bar to a tab. */
  setBuildTab(tab: BuildTab) {
    this.hudAt = 0;
    this.buildTab = tab;
  }

  research(kind: ChipKind) {
    this.hudAt = 0;
    tryResearch(this.world, kind);
  }

  researchTech(kind: TechKind) {
    this.hudAt = 0;
    tryResearchTech(this.world, kind);
  }

  /** Put a chip into a slot (swapping out what's there): from the store, or from another slot. */
  fitChip(chipId: number, from: { type: BuildingType; slot: number } | null, type: BuildingType, slot: number): boolean {
    this.hudAt = 0;
    // (Before it's taken out of anywhere: a chip that doesn't fit here stays where it is.)
    const w = this.world;
    const chip = from ? w.sockets[from.type]?.[from.slot] : w.chips.find((c) => c.id === chipId);
    const others = (w.sockets[type] ?? []).flatMap((c, n) => (c && n !== slot && c !== chip ? [c.kind] : []));
    if (!chip || !chipFits(chip.kind, type, others)) return false;
    if (from) unsocketChip(this.world, from.type, from.slot);
    const done = socketChip(this.world, chipId, type, slot);
    if (done) this.cortexSound('fit');
    return done;
  }

  /** Take a chip out of a slot, back into the store. */
  unsocket(type: BuildingType, slot: number) {
    this.hudAt = 0;
    if (unsocketChip(this.world, type, slot)) this.cortexSound('remove');
  }

  // ---------- Saving ----------

  /** The saved game if there is one (or the newest working backup), otherwise a new one. */
  private loadOnStart(loaded: Loaded, terrain: PlanetTerrain | null, before?: World): World {
    if (!loaded) {
      const w = createWorld(terrain ?? undefined, before?.orbiter);
      // A new player starts in far orbit: the first Command Center is still on the ship, until they deploy it.
      // (With a world from before, it's an older save's: its expedition was just ended by an update.)
      if (before) keepLearned(w, before);
      else {
        w.rack.fill(1);
        w.landing = { ...w.home };
      }
      return w;
    }
    // (The zoom isn't kept: a game always opens on the globe, facing where the camera was.)
    if (loaded.view) this.setView({ ...loaded.view, zoomIndex: 0 });
    this.lastSavedAt = loaded.savedAt;
    printWhileAway(loaded.world, (Date.now() - loaded.savedAt) / 1000);
    this.lastBackupAt = loaded.lastBackupAt;
    // (The latest save is tried first, so anything damaged means a backup was loaded instead.)
    if (loaded.damaged.length)
      this.saveNotice = t('save.damaged', { when: dateTime(loaded.savedAt) });
    return loaded.world;
  }

  private get view() {
    // (The zoom isn't saved: a game always opens on the globe.)
    return { camX: this.camX, camY: this.camY, zoomIndex: 0, zoomStep: CONFIG.camera.zoomSteps[0] };
  }

  private setView(v: { camX: number; camY: number; zoomIndex: number }) {
    this.camX = v.camX;
    this.camY = v.camY;
    this.zoomIndex = clamp(Math.round(v.zoomIndex), 0, CONFIG.camera.zoomSteps.length - 1);
    this.renderer?.setZoom(CONFIG.camera.zoomSteps[this.zoomIndex], true);
    this.far = false;
    this.farT = 0;
    this.drop = null;
    // (A zoom still going on would end somewhere else.)
    this.fly = null;
    this.zoomWant = null;
    // On the globe: tipped to face the camera's latitude.
    if (this.zoomIndex === 0) {
      this.globeTilt = 0;
      this.tiltGlobe(latitudeAt(this.camY));
    }
  }

  /** This build is too old to go on with (ConnectionLost.tsx): nothing happens any more, and the last picture glitches. `picture`: that one, clean. */
  private held: { picture: HTMLCanvasElement | null; step: number } | null = null;
  /** A newer build is out, but this one is still safe: the player is choosing (the same screen). The game goes on behind it. */
  private choosing = false;

  /** Saves, then stands still until the page restarts. Returns false, and plays on, if it couldn't be saved. */
  holdForUpdate(): boolean {
    if (this.held) return true;
    this.log({ kind: 'desync' });
    // (From here on no save makes a backup: the build has a bad fault, and mustn't push out a backup from before it.)
    this.held = { picture: null, step: -1 };
    this.save();
    if (this.saveFailed) this.held = null;
    else this.makeNotes();
    return !!this.held;
  }

  /** The player looks at the choice between restarting with a newer build and going on: saves. Returns false if it couldn't be saved. */
  offerUpdate(): boolean {
    this.save();
    this.choosing = !this.saveFailed;
    if (this.choosing) this.makeNotes();
    return this.choosing;
  }

  /** The player goes on with this build. */
  declineUpdate() {
    this.choosing = false;
    this.modem?.close();
    this.modem = null;
    this.modemNotes = null;
    this.announced = this.announced.filter((a) => a.notice.kind !== 'newBuild');
    this.hudAt = 0;
  }

  /** The notes of the rings' sound (let go of after the welcome screen). */
  private makeNotes() {
    if (!this.modemNotes) void makeModemNotes().then((notes) => (this.modemNotes = notes)).catch(() => {});
  }

  /** The time of day at the field station (0 noon, 0.5 midnight), or where the next one will land. */
  get localTime(): number {
    const w = this.world;
    return timeAt(w.dayPhase, (w.landing ?? commandOf(w) ?? w.home).tx);
  }

  /** The newest build the player has been told about. */
  private toldBuild = 0;

  /** A newer build is out, and this one is still safe: an announcement that stays. */
  announceBuild(build: number) {
    if (build <= this.toldBuild) return;
    this.toldBuild = build;
    this.announced = this.announced.filter((a) => a.notice.kind !== 'newBuild');
    this.announceUpdate({ kind: 'newBuild', build });
  }

  /** This build has just taken over from another one. */
  announceResync(from: number, to: number) {
    this.announceUpdate({ kind: 'resync', from, to });
  }

  private announceUpdate(notice: UpdateMessage) {
    this.announce(notice);
    this.owed.push(notice);
  }

  /** Messages for the console from when nobody was there to note them: on the welcome screen, or between expeditions. */
  private owed: UpdateMessage[] = [];

  /** While held: the picture as it was, glitching as when the planet loads in. */
  private renderHeld(held: NonNullable<Game['held']>) {
    const { canvas } = this;
    const ctx = canvas.getContext('2d')!;
    const { picture } = held;
    if (picture?.width !== canvas.width || picture.height !== canvas.height) {
      // (The first time, or the screen has changed size: a clean picture first. Kept, so the game isn't drawn again for each step.)
      held.picture = null;
      this.drawFrame(0);
      held.picture = Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height });
      held.picture.getContext('2d')!.drawImage(canvas, 0, 0);
      return;
    }
    const step = Math.floor((performance.now() / 1000) * CONFIG.glitch.rate);
    if (step === held.step) return;
    held.step = step;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(picture, 0, 0);
    drawGlitch(ctx, canvas.width, canvas.height, CONFIG.globe.reveal.glitch * CONFIG.glitch.strength, step, CONFIG.glitch);
  }

  /** Saves now, first making a backup of the previous save if one is due. */
  save() {
    if (this.erased) return;
    const now = Date.now();
    const backupDue = !this.held && now - this.lastBackupAt >= CONFIG.save.backupEveryMinutes * 60_000;
    if (backupDue) this.lastBackupAt = now;
    this.saveFailed = !saves.write(toSaveText(this.world, this.view, now, this.lastBackupAt), backupDue);
    if (!this.saveFailed) this.lastSavedAt = now;
    if (backupDue) this.backups = saves.listBackups();
    this.saveIn = CONFIG.save.autosaveEvery;
  }

  /** Saves, then loads the page again, for a newer build. Returns false (and stays) if it couldn't be saved. */
  saveAndReload(): boolean {
    this.save();
    if (this.saveFailed) return false;
    // (The save is complete already. As the page closes it saves once more, so nothing done meanwhile is lost.)
    setTimeout(() => window.location.reload(), CONFIG.newBuild.waitSeconds * 1000);
    return true;
  }

  /**
   * Erases everything played so far (the save, its backups, the orbiter's upgrades and Telemetry
   * in them, and the expedition log) and loads the game again as for a new player. Display and sound
   * settings stay.
   */
  eraseData() {
    if (!saves.erase()) {
      this.saveNotice = t('save.notErased');
      return;
    }
    eraseExpeditions();
    // (The page saves as it closes: that would bring it all back.)
    this.erased = true;
    window.location.reload();
  }
  private erased = false;

  /**
   * The player ends the expedition: it's recorded in the expedition log and the game is kept as the newest
   * backup. From there it goes on as when the Command Center is lost: a new one lands on the same planet.
   */
  endExpedition() {
    if (this.stage) return;
    recordExpedition(this.world, 'ended');
    saves.pushBackup(toSaveText(this.world, this.view, Date.now(), this.lastBackupAt));
    // (After the backup: going back to it and ending the expedition again mustn't pay twice.)
    this.award = payAward(this.world);
    this.lastBackupAt = Date.now();
    this.world.landing = { ...this.world.home };
    this.beginLanding('ended');
    giveUpCommand(this.world);
    this.save();
  }

  /**
   * The Command Center was lost: the expedition is recorded in the expedition log. After the console and the
   * pull out to the ship, the field station's buildings become ruins, and a spot for a new Command
   * Center is chosen on the same planet (newExpedition).
   */
  private loseCommand() {
    recordExpedition(this.world, 'lost');
    this.award = payAward(this.world);
    this.world.landing = { ...this.world.home };
    this.beginLanding('lost');
    this.save();
  }

  // ---------- Between expeditions: the console, out to the ship, deploying, and the drop ----------

  private beginLanding(how: 'lost' | 'ended') {
    this.hudAt = 0;
    this.finished = null;
    this.forgetAlerts();
    this.closePanels();
    this.fastForward = false;
    this.stage = 'signal';
    this.stageHow = how;
  }

  /** Another field station, or none: the old one's warnings are over. */
  private forgetAlerts() {
    this.alert.until = 0;
    this.weatherHeard = -Infinity;
    this.slimeHeard = -Infinity;
    this.weatherSpot = null;
    this.alertSpots.clear();
    this.warned.clear();
    this.storage = null;
    this.storageTold.clear();
    this.shutdowns = [];
    this.upkeepShown = this.upkeepSpot = null;
    this.upkeepHeard = -Infinity;
    this.announced = [];
  }

  private closePanels() {
    this.selected = null;
    this.selectedSalvage = null;
    this.placing = null;
    this.labOpen = false;
    this.room = this.climbing = this.shipFrom = null;
  }

  /** The console has had its say: pull out to far orbit. */
  signalDone() {
    if (this.stage !== 'signal') return;
    this.stage = 'leaving';
    if (!this.animating && this.zoomIndex > 1) this.flyTo(this.camX, this.camY, 1);
    this.zoomWant = -1;
  }

  /** The old field station is gone, and a spot for the new Command Center is chosen (unless that's done already). */
  private clearOldStation() {
    if (this.world.buildings.some((b) => b.type === CONFIG.startBuilding)) return;
    newExpedition(this.world);
    forgetSlime();
  }

  /** A new player, or a game that was saved between expeditions: straight to the ship, waiting for the player to deploy. */
  private waitToDeploy() {
    const at = this.world.landing!;
    this.clearOldStation();
    const ts = CONFIG.map.tileSize;
    this.setView({ camX: (at.tx + 0.5) * ts, camY: (at.ty + 0.5) * ts, zoomIndex: 0 });
    this.far = true;
    this.farT = 1;
    this.shipOffset = 0;
    this.stage = 'waiting';
    findSites(this.world);
  }

  /** The Deploy button: the ship moves over the new spot and drops a Command Center, if one is ready. */
  deploy() {
    if (this.stage !== 'waiting' || this.animating) return;
    const slot = takeFromRack(this.world);
    if (slot < 0) return;
    const at = this.world.landing ?? this.world.home;
    this.drop = { fromTx: at.tx, fromTy: at.ty, fromCamX: this.camX, fromTilt: this.globeTilt, t: 0, slot };
    this.world.landing = null;
    this.world.sites = [];
    // (Loaded now: cargo upgrades may have been bought since the spot was chosen.)
    loadCargo(this.world);
    this.room = null;
    this.stage = 'dropping';
    this.hudAt = 0;
    this.save();
  }

  /** A game step between expeditions: only the planet's turning and the ship's printing go on. */
  private updateLanding(dt: number) {
    this.clicks.length = 0;
    const i = this.input;
    if (i.wasPressed('KeyM')) this.sounds.toggle();
    if (i.wasPressed('KeyF')) this.fastForward = !this.fastForward;
    if (i.wasPressed('Escape')) {
      if (this.expeditionLogOpen) this.closeExpeditionLog();
      else this.leaveShip();
    }
    if (i.wasPressed('KeyC')) this.toggleCortex();
    i.clearPresses();
    const passed = this.expeditionLogOpen || this.posing ? 0 : dt * (this.fastForward ? CONFIG.devFastForward : 1);
    if (this.stage !== 'signal') turnWhileWaiting(this.world, passed);
    if (this.stage === 'waiting' || this.stage === 'dropping') printRack(this.world, passed);
    this.saveIn -= dt;
    if (this.saveIn <= 0) this.save();
  }

  /** Plays the stages between expeditions along (each frame). */
  private animateLanding(dt: number) {
    if (this.stage === 'leaving') {
      // Out at the ship.
      if (!this.far || this.animating) return;
      this.clearOldStation();
      this.stage = 'waiting';
      findSites(this.world);
      this.redraw.ask();
      this.save();
      const at = this.world.landing ?? this.world.home;
      this.flyOver(at.tx, at.ty);
    }
    if (this.stage === 'waiting') this.shipOffset = Math.max(0, this.shipOffset - dt / CONFIG.camera.orbitSeconds);
    const d = this.drop;
    if (this.stage !== 'dropping' || !d) return;
    d.t += dt;
    const c = CONFIG.globe.far.drop;
    // The camera follows the ship to the new spot, and the ship moves down to its place below it.
    const e = ease(clamp(d.t / Math.max(0.01, c.moveSeconds), 0, 1));
    const ts = CONFIG.map.tileSize;
    const { home } = this.world;
    const max = (CONFIG.globe.maxTilt * Math.PI) / 180;
    this.camX = wrapX(d.fromCamX + deltaX(d.fromCamX, (home.tx + 0.5) * ts, MAP_PX_W) * e, MAP_PX_W);
    this.globeTilt = d.fromTilt + (clamp(latitudeAt((home.ty + 0.5) * ts), -max, max) - d.fromTilt) * e;
    this.shipOffset = e;
    if (d.t < c.moveSeconds + c.fallSeconds + c.flashSeconds + c.holdSeconds) return;
    this.drop = null;
    this.stage = null;
    this.shipOffset = 1;
    this.redraw.ask();
    this.log({ kind: 'deployed' });
    this.centerOnCommand();
  }

  /** The new Command Center is down (its landing flash is still playing). */
  private get landed() {
    const c = CONFIG.globe.far.drop;
    return !!this.drop && this.drop.t >= c.moveSeconds + c.fallSeconds;
  }

  /** Whether an expedition is going on (from the moment its Command Center is sent down). */
  private get underway() {
    return !this.stage || this.stage === 'dropping';
  }

  private landingHud(): Hud['landing'] {
    if (!this.stage) return null;
    const rack = this.world.rack.filter((p) => p >= 1).length;
    const printing = printingSlot(this.world);
    const art = this.assets.get('ship.rack').frames[0];
    return {
      // (The button comes once the camera is over the ship.)
      stage: this.stage === 'waiting' && this.animating ? 'leaving' : this.stage,
      how: this.stageHow,
      ready: rack,
      nextIn: printing < 0 ? null : Math.ceil((1 - this.world.rack[printing]) * printSeconds(this.world)),
      below: ((art?.h ?? 0) / 2 - CONFIG.globe.far.ship.margin) * CONFIG.globe.far.ship.scale,
      award: this.award,
      sites: this.stage === 'waiting' ? this.sitesHud() : [],
    };
  }

  /** A past expedition's ruin: what stripping the rest of it does for the ship. ('': nothing.) */
  private recycles(s: Salvage) {
    if (!s.recycles || printingSlot(this.world) < 0) return '';
    const part = (s.recycles * s.metal) / s.full;
    return t('salvage.recycles', { minutes: Math.max(1, Math.round((part * printSeconds(this.world)) / 60)) });
  }

  /** What's around each landing site, in words (worked out again only when the sites change). */
  private sitesHud() {
    const w = this.world;
    if (w.sites.length < 2) return [];
    const key = JSON.stringify(w.sites);
    if (this.siteNotes.key !== key) {
      const tiles = (n: number) => Math.max(1, Math.round(n));
      this.siteNotes = {
        key,
        notes: w.sites.map((s) => {
          const d = describeSite(w, s.tx, s.ty);
          return [
            Number.isFinite(d.salvageAt) ? t('site.wreck', { wreck: salvageName(d.salvage!), tiles: tiles(d.salvageAt) }) : t('site.noWrecks'),
            Number.isFinite(d.vent) ? t('site.vent', { tiles: tiles(d.vent) }) : t('site.noVents'),
          ];
        }),
      };
    }
    return w.sites.map((s, i) => ({ notes: this.siteNotes.notes[i], chosen: s.tx === w.home.tx && s.ty === w.home.ty }));
  }

  private orbiterHud(): OrbiterHud {
    const w = this.world;
    return {
      ship: this.shipButton(),
      telemetry: w.orbiter.telemetry,
      canBuy: this.stage === 'waiting',
      earning: this.stage || !this.room ? null : awardFor(w),
      levels: { ...w.orbiter.levels },
      paid: { ...w.orbiter.paid },
      shotEnergy: levelsOf('laser').map((_, i) => shotEnergy(w, i + 1)),
      droneEnergy: droneEnergy(w),
      resonates: resonanceLevel(w.orbiter, 'slime') > 0,
      waits: Object.fromEntries(SPOKES.map((s) => [s, waitsFor(w.orbiter, s)])) as Record<Spoke, Waits | null>,
      icons: Object.fromEntries(SPOKES.map((s) => [s, this.fileFor(CONFIG.orbiter.spokes[s].icon)])) as Record<Spoke, string>,
      icon: this.fileFor('icon.telemetry'),
      slots: readyIn(w).map((s) => (s > 60 ? Math.ceil(s / 60) * 60 : Math.ceil(s))),
    };
  }

  /** Where the ship is on screen, while it can be clicked. */
  private shipButton(): OrbiterHud['ship'] {
    if (!this.globe || !this.far || this.animating || (this.stage && this.stage !== 'waiting')) return null;
    const ship = this.shipView();
    const art = this.assets.get('ship.rack').frames[0];
    if (!ship || !art) return null;
    const rect = this.canvas.getBoundingClientRect();
    const at = shipPoint(ship, rect.width, rect.height, this.camX, this.globeTilt, 1);
    if (at.z <= 0) return null;
    const { scale } = CONFIG.globe.far.ship;
    return { x: Math.round(at.x), y: Math.round(at.y), w: art.w * scale, h: art.h * scale };
  }

  /** A status card's picture is being drawn: the game itself waits, as they share what the drawing keeps. */
  private posing: Promise<unknown> | null = null;

  /** The pictures and numbers for a status card, as things are now. null: the player has left the Archive meanwhile. */
  async statusCard(design: CardDesign): Promise<{ data: CardData; pictures: CardPictures } | null> {
    while (this.posing) await this.posing;
    const w = this.world;
    const gone = () => this.room !== 'archive' || w !== this.world;
    if (gone()) return null;
    const data = cardData(w);
    const making = cardPictures(this.assets, w, hasStation(w) ? design : 'planet');
    // (Waited for by others too: a failure is only told to whoever asked.)
    this.posing = making.catch(() => null);
    try {
      const pictures = await making;
      return gone() ? null : { data, pictures };
    } finally {
      this.posing = null;
      this.redraw.ask();
    }
  }

  /** Draws a status card: finished, or `now` seconds after it began to appear. */
  drawStatusCard = (made: { data: CardData; pictures: CardPictures }, name: string, now?: number, onto?: HTMLCanvasElement) => drawCard(this.assets, made.data, made.pictures, name, now, onto);

  openExpeditionLog() {
    this.hudAt = 0;
    this.expeditions = loadExpeditions();
    this.expeditionLogOpen = true;
  }

  closeExpeditionLog() {
    this.hudAt = 0;
    this.expeditionLogOpen = false;
    this.justEnded = null;
  }

  /** Goes back to a backup (1 = newest). The game being left is kept as the newest backup. */
  restoreBackup(n: number) {
    this.hudAt = 0;
    const text = saves.readBackup(n);
    const loaded = text && fromSaveText(text);
    if (!loaded) return;
    saves.pushBackup(toSaveText(this.world, this.view, Date.now(), this.lastBackupAt));
    this.openGame(loaded);
  }

  /** Swaps in another game (a backup's, or an imported one). */
  private openGame(loaded: NonNullable<ReturnType<typeof fromSaveText>>) {
    this.replaceWorld(loaded.world);
    if (loaded.view) this.setView({ ...loaded.view, zoomIndex: 0 });
    if (loaded.world.landing) this.waitToDeploy();
    this.save();
  }

  /** The name of an exported file (game/saveFile.ts). */
  exportName = () => saveFileName(this.world);

  /** What the Archive shows (game/archive.ts), and whether there's something new. */
  archive = () => archiveOf(this.world);
  archiveStamp = () => archiveStamp(this.world);
  resourceIcons = () => Object.fromEntries(RESOURCES.map((r) => [r, this.fileFor(RESOURCE_ICONS[r])])) as Record<Resource, string>;

  /** The planet's history and the expeditions' numbers as text to copy (history.ts). */
  historyText = () => historyText(this.world, VERSION, loadExpeditions());

  /** The game as the text of a file (saveFile.ts). Null while an expedition is ending: the next planet may not be made yet. */
  exportGame(): string | null {
    if (this.stage === 'signal' || this.stage === 'leaving') return null;
    return makeSaveFile(this.world, this.view, this.lastBackupAt);
  }

  /** Plays on from an imported file. The game being left becomes the newest backup, and the two expedition logs are joined. Returns false (changing nothing) if there's no room for that backup. */
  importGame(game: ImportedGame): boolean {
    if (this.stage === 'signal' || this.stage === 'leaving') return false;
    this.hudAt = 0;
    if (!saves.pushBackup(toSaveText(this.world, this.view, Date.now(), this.lastBackupAt))) return false;
    mergeExpeditions(game.expeditions);
    this.finished = null;
    this.closeExpeditionLog();
    this.openGame(game.loaded);
    return true;
  }

  private replaceWorld(w: World) {
    this.world = w;
    this.forgetAlerts();
    forgetWires();
    this.stage = null;
    this.drop = null;
    this.shipOffset = 1;
    this.closePanels();
    this.saveNotice = '';
    this.backups = saves.listBackups();
  }

  // ---------- Each game step ----------

  /** Whether the Cortex's background has been made. */
  private loopMade = false;

  private update(dt: number) {
    if (this.held || this.posing) return;
    // Between expeditions (and before the first) the orbit's music; from the drop on, the expedition's.
    this.sounds.setStream(this.stage && this.stage !== 'dropping' ? 'music.orbit' : 'music.expedition');
    // In the Cortex, its own background, and the music through the orbiter's hull.
    const { volume, hull } = CONFIG.ui.cortex;
    const inside = this.room === 'cortex';
    // (That background is a long sound: only made once it's needed.)
    if (inside && !this.loopMade) {
      this.loopMade = true;
      void this.sounds.make({ 'loop.cortex': CORTEX_LOOP });
    }
    this.sounds.setLoop('loop.cortex', inside ? volume.background : 0, 1, 0.4);
    this.sounds.muffleMusic(inside ? hull : null);
    if (this.stage) return this.updateLanding(dt);
    if (this.welcome) {
      this.clicks.length = 0;
      this.input.clearPresses();
      return;
    }
    const i = this.input;
    // Clicks first: they happened before any key handled in this same step.
    this.handleMouse();
    if (i.wasPressed('KeyM')) this.sounds.toggle();
    // Shift shows the other tab of the build bar while it's held; the number keys build from the tab shown.
    const shift = i.isDown('ShiftLeft', 'ShiftRight');
    if (shift !== this.shiftHeld) {
      this.shiftHeld = shift;
      this.hudAt = 0;
    }
    this.shownBuildList().forEach((type, n) => {
      if (i.wasPressed(`Digit${n + 1}`) && !this.room && unlocked(this.world, type)) this.choose(type);
    });
    if (i.wasPressed('KeyL')) this.toggleLab();
    if (i.wasPressed('KeyC')) this.toggleCortex();
    if (i.wasPressed('Escape')) {
      if (this.expeditionLogOpen) this.closeExpeditionLog();
      else if (this.labOpen) this.labOpen = false;
      else if (this.room) this.leaveShip();
      else if (this.placing) this.placing = null;
      else this.selected = null;
    }
    if (i.wasPressed('MouseRight')) {
      if (this.placing) this.placing = null;
      else this.selected = null;
    }
    if (i.wasPressed('KeyU')) this.upgradeSelected();

    // Zoom with the mouse wheel, keeping the spot under the mouse in place.
    while (i.wasPressed('WheelUp')) this.zoom(1);
    while (i.wasPressed('WheelDown')) this.zoom(-1);

    // Scroll with the keyboard (on the globe: turn it round, and tip it up or down).
    const speed = this.animating ? 0 : CONFIG.camera.panSpeed * dt * this.worldPerCssPixel();
    const across = (Number(i.isDown('KeyD', 'ArrowRight')) - Number(i.isDown('KeyA', 'ArrowLeft'))) * speed;
    const upDown = Number(i.isDown('KeyS', 'ArrowDown')) - Number(i.isDown('KeyW', 'ArrowUp'));
    if (this.globe) {
      this.camX += across;
      // (Turning the globe by hand, like dragging.)
      this.dragX += across;
      this.tiltGlobe(this.animating ? 0 : -upDown * dt * 1.2, true);
    } else if (across || upDown) this.moveCamera(across, upDown * speed);

    this.keepCameraOnMap();

    this.saveIn -= dt;
    if (this.saveIn <= 0) this.save();

    // While developing, F switches fast-forward on and off (to test slow things like slime).
    // No time passes while the expedition log is open, or a status card is being drawn.
    if (i.wasPressed('KeyF')) this.fastForward = !this.fastForward;
    const steps = this.expeditionLogOpen || this.posing ? 0 : this.fastForward ? CONFIG.devFastForward : 1;
    for (let n = 0; n < steps; n++) updateWorld(this.world, dt);
    // The Command Center is lost: a new one on the same planet (see newExpedition in world.ts).
    if (!this.world.buildings.some((b) => b.type === CONFIG.startBuilding)) this.loseCommand();
    // A destroyed building, or a stripped wreck, can't stay selected.
    if (this.selected && !this.world.buildings.includes(this.selected)) this.selected = null;
    if (this.selectedSalvage && !this.world.salvage.includes(this.selectedSalvage)) this.selectedSalvage = null;
    if (!labOf(this.world)) this.labOpen = false;
    for (const name of this.world.sounds) this.sounds.play(name);
    this.world.sounds.length = 0;
    for (const notice of this.world.notices) {
      this.announce(notice);
      this.log(messageOf(this.world, notice));
    }
    if (this.owed.length && this.spinReading()) for (const message of this.owed.splice(0)) this.log(message);
    this.logRecovery();
    this.world.notices.length = 0;
    if (this.world.shutdowns.length) {
      const off = this.world.shutdowns;
      this.log({ kind: 'off', type: off[0].building.type, count: new Set(off.map((s) => s.building)).size, resources: [...new Set(off.map((s) => s.resource))] });
      this.shutdowns.push(...off);
      this.shutdownsUntil = performance.now() + CONFIG.upkeep.alertSeconds * 1000;
      this.upkeepAlertAt = 0;
      this.world.shutdowns.length = 0;
    }
  }

  /** Handles the taps and clicks noted since the last step (building or selecting). */
  private handleMouse() {
    for (const c of this.clicks) this.click(c);
    this.clicks.length = 0;
  }

  // Mouse, finger and pen events, handled the moment they happen (a quick tap can fall between two game steps):
  //   one finger (or the left mouse button): drag to move the map; tap to build or select
  //   two fingers: move together to move the map; pinch apart or together to zoom

  /** A pointer event's position in CSS pixels on the canvas. */
  private at(e: PointerEvent) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  private onDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return; // Right-click is handled by Input.
    this.pointerType = e.pointerType;
    // Keep getting this finger's events even if it slides off the map onto a menu.
    this.canvas.setPointerCapture?.(e.pointerId);
    this.pointers.set(e.pointerId, this.at(e));
    if (this.pointers.size === 1) {
      this.press = { ...this.at(e), dragging: false, viewOnly: this.viewOnly };
    } else if (this.pointers.size === 2) {
      // A second finger: this is a pinch, not a tap.
      if (this.press) this.press.dragging = true;
      const [a, b] = [...this.pointers.values()];
      this.pinchDistance = Math.hypot(a.x - b.x, a.y - b.y);
    }
  };

  private onMove = (e: PointerEvent) => {
    this.mouseOnMap = true;
    if (e.pointerType === 'mouse') this.pointerType = 'mouse';
    const old = this.pointers.get(e.pointerId);
    if (!old) return;
    const now = this.at(e);
    if (this.pointers.size === 1 && this.press) {
      // Fingers wobble more than a mouse, so a touch must move further to count as a drag.
      const threshold = CONFIG.camera.dragThreshold * (e.pointerType === 'mouse' ? 1 : 2);
      if (!this.press.dragging && Math.hypot(now.x - this.press.x, now.y - this.press.y) > threshold) {
        this.press.dragging = true;
        this.pan(now.x - this.press.x, now.y - this.press.y);
      } else if (this.press.dragging) {
        this.pan(now.x - old.x, now.y - old.y);
      }
    } else if (this.pointers.size === 2) {
      const other = [...this.pointers.entries()].find(([id]) => id !== e.pointerId)![1];
      // Move the map with the point between the two fingers...
      this.pan((now.x - old.x) / 2, (now.y - old.y) / 2);
      // ...and zoom one step each time they get 40% further apart (or that much closer together).
      const distance = Math.hypot(now.x - other.x, now.y - other.y);
      const middle = { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 };
      if (distance > this.pinchDistance * 1.4) {
        this.zoom(1, middle);
        this.pinchDistance = distance;
      } else if (distance < this.pinchDistance / 1.4) {
        this.zoom(-1, middle);
        this.pinchDistance = distance;
      }
    }
    this.pointers.set(e.pointerId, now);
  };

  private onUp = (e: PointerEvent) => {
    if (!this.pointers.has(e.pointerId)) return;
    const tap = e.type === 'pointerup' && this.pointers.size === 1 && this.press && !this.press.dragging && !this.press.viewOnly;
    if (tap && !this.carried) this.clicks.push(this.at(e));
    this.pointers.delete(e.pointerId);
    if (this.pointers.size === 0) this.press = null;
    if (e.pointerType !== 'mouse') this.mouseOnMap = false;
  };

  /** Moves the map by a drag of (dx, dy) CSS pixels. */
  private pan(dx: number, dy: number) {
    if (this.animating || this.stage === 'dropping') return;
    if (this.globe) {
      // Dragging turns the globe: across its radius turns it by about a radian.
      const { fw, fh } = this.frameSize();
      const radius = globeGeometry(fw, fh).r;
      const round = -((dx * this.framePerCss()) / radius) * (MAP_PX_W / (2 * Math.PI));
      this.camX += round;
      this.dragX += round;
      // Up and down tips it (dragging down brings the north pole toward you).
      this.tiltGlobe((dy * this.framePerCss()) / radius, true);
      this.keepCameraOnMap();
      return;
    }
    const k = this.worldPerCssPixel();
    this.moveCamera(-dx * k, -dy * k);
    this.keepCameraOnMap();
  }

  /** Moves the camera over the flat map (game pixels), also in the middle of a zoom. */
  private moveCamera(dx: number, dy: number) {
    this.camX += dx;
    this.camY += dy;
    const f = this.fly;
    if (!f) return;
    // (The zoom goes on from the new place: as far on screen as it was moved.)
    const k = this.flyZoom / f.from;
    f.offX += dx * k;
    f.offY += dy * k;
  }

  /** Tips the globe by `by` radians, no further than CONFIG.globe.maxTilt either way. `byHand`: the player did it (see dragTilt). */
  private tiltGlobe(by: number, byHand = false) {
    const max = (CONFIG.globe.maxTilt * Math.PI) / 180;
    const before = this.globeTilt;
    this.globeTilt = clamp(this.globeTilt + by, -max, max);
    if (byHand) this.dragTilt += this.globeTilt - before;
  }

  /**
   * Chooses the globe's camera (the buttons on the globe view). Choosing 'station' (even again)
   * flies it over the Command Center, unless `fly` is false (setting it at the start).
   */
  setGlobeCamera(mode: GlobeCamera, fly = true) {
    this.globeCamera = mode;
    if (mode === 'station' && fly && this.globe && !this.animating && !this.stage) this.flyOverStation();
    this.redraw.ask();
  }

  /** Flies the globe camera round to look straight down on the Command Center. */
  private flyOverStation() {
    const cc = this.world.buildings.find((b) => b.type === CONFIG.startBuilding);
    if (cc) this.flyOver(cc.tx, cc.ty);
  }

  /** Flies the globe camera round to look straight down on a tile. */
  private flyOver(tx: number, ty: number) {
    const ts = CONFIG.map.tileSize;
    const max = (CONFIG.globe.maxTilt * Math.PI) / 180;
    this.orbitFly = {
      t: 0,
      fromX: this.camX,
      dx: deltaX(this.camX, (tx + 0.5) * ts, MAP_PX_W),
      fromTilt: this.globeTilt,
      toTilt: clamp(latitudeAt((ty + 0.5) * ts), -max, max),
    };
  }

  /** Where the camera is in space, apart from its tip, for the sky and the sun (see SkyTurn in sky.ts). */
  private skyAngles(): SkyAngles {
    const ts = CONFIG.map.tileSize;
    return {
      // Its angle round from the sun: from the noon column to the column it's over.
      yaw: (2 * Math.PI * (this.turnX / ts - this.noonTurn)) / MAP_W,
      dragYaw: (2 * Math.PI * this.dragX) / MAP_PX_W,
      dragPitch: this.dragTilt,
    };
  }

  private click(at: { x: number; y: number }) {
    if (this.animating) return;
    if (this.globe) {
      // Clicking the planet zooms in on that spot (over the poles: the nearest edge of the map).
      const k = this.framePerCss();
      const { fw, fh } = this.frameSize();
      const spot = globeTileAt(at.x * k, at.y * k, fw, fh, this.camX, this.globeTilt);
      const ts = CONFIG.map.tileSize;
      if (spot) this.fromGlobe((spot.tx + 0.5) * ts, (spot.ty + 0.5) * ts);
      return;
    }
    const tile = this.tileAt(at.x, at.y);
    if (!tile) return;
    const there = buildingAt(this.world, tile.tx, tile.ty);
    const wreck = there ? undefined : salvageAt(this.world, tile.tx, tile.ty);
    // While building, tapping an empty tile builds; tapping a building stops building and selects it
    // (phones have no Esc key or right-click to stop building).
    if (this.placing && !there && !wreck) tryBuild(this.world, this.placing, tile.tx, tile.ty);
    else {
      this.placing = null;
      this.selected = there ?? null;
      this.selectedSalvage = wreck ?? null;
      // Zoomed far out, choosing a building zooms in on it.
      if (there && this.overview) {
        this.zoomWant = null;
        this.flyTo((tile.tx + 0.5) * CONFIG.map.tileSize, (tile.ty + 0.5) * CONFIG.map.tileSize, this.zoomForTilePx(CONFIG.camera.selectTilePx));
      }
      // Clicking the lab opens its window. (The Command Center's window has the way to the orbiter's rooms.)
      if (this.selected?.type === 'lab') this.toggleLab(true);
    }
  }

  /** Glides one step in (1) or out (-1), keeping the spot at `around` (CSS pixels; by default the mouse) in place. */
  private zoom(direction: number, around = { x: this.input.mouseX, y: this.input.mouseY }) {
    if (this.animating || this.stage) return;
    // Where it's heading already (turning the wheel again before it gets there goes on from that).
    const heading = this.zoomWant !== null && this.zoomWant <= 0 ? 0 : this.zoomIndex;
    // (The wheel takes over from the zoom list.)
    this.zoomWant = null;
    // Between the globe and far orbit, only the planet's size changes.
    if (this.globe && (direction < 0 || this.far)) {
      this.far = direction < 0;
      return;
    }
    const steps = CONFIG.camera.zoomSteps;
    let next = clamp(heading + direction, 0, steps.length - 1);
    if (!this.zoomsShown().includes(next)) next += direction;
    // To or from the globe: keep the same part of the planet facing you. (To it: once the zoom has got to the furthest step of the flat map.)
    if (next === 0) {
      this.zoomWant = 0;
      return;
    }
    if (this.zoomIndex === 0) return this.fromGlobe(this.camX, yAtLatitude(this.globeTilt));
    if (next === this.zoomIndex) return;
    const spot = this.mouseWorld(around.x, around.y);
    this.glideTo(next, spot.x, spot.y, CONFIG.camera.zoomSeconds);
  }

  /** Glides to a zoom step from wherever the zoom is now, while (x, y) game pixels stays where it is on screen. */
  private glideTo(zoomIndex: number, x: number, y: number, seconds: number) {
    const from = this.zoomNow();
    this.flyZoom = from;
    this.fly = { t: 0, from, to: zoomIndex, x, y, offX: this.camX - x, offY: this.camY - y, hold: true, seconds };
    this.zoomIndex = zoomIndex;
  }

  /** How close the view is right now, also halfway through a zoom (as the renderer really shows it, after its rounding: no jumps). */
  private zoomNow() {
    return this.fly ? this.flyZoom : this.renderer.exactStep(CONFIG.camera.zoomSteps[this.zoomIndex]);
  }

  /**
   * The zoom on the right (ZoomTether.tsx): go to this level of it (0 = far orbit, 1 = the globe ...), smoothly, around the middle of the view.
   * Can be called again and again while dragging along it: each new step takes
   * over from wherever the zoom has got to. To or from the globe, its animation plays first.
   */
  zoomTo(index: number) {
    if (this.stage) return;
    const shown = this.zoomsShown();
    const n = Math.min(Math.round(index) - 1, shown.length - 1);
    this.zoomWant = n < 0 ? -1 : shown[n];
  }

  /**
   * The zoom steps this screen can tell apart (places in CONFIG.camera.zoomSteps). From full size
   * up, art pixels are a whole number of screen pixels, so two steps can come out the same size:
   * then only the closer one is offered (on 1080-pixel-tall screens, 64px and not 48px).
   */
  private zoomsShown(): number[] {
    const sizes = CONFIG.camera.zoomSteps.map((s) => this.renderer.scaleForStep(s));
    return sizes.flatMap((size, i) => (size === sizes[i + 1] ? [] : [i]));
  }
  /** The zoom step the zoom list asked for (-1 = far orbit), until the view gets there (null: none). */
  private zoomWant: number | null = null;
  /** How close the zoom is during a fly (the renderer's zoom), so a new step can take over from it. */
  private flyZoom = 0;

  /** Heads for the step the zoom list asked for (each frame, from animate). */
  private followZoomList() {
    const want = this.zoomWant;
    if (want === null || this.morph || this.orbitFly || this.resizingGlobe) return;
    if (this.globe && want <= 0) {
      this.far = want < 0;
      this.zoomWant = null;
      return;
    }
    if (want === this.zoomIndex) {
      if (!this.fly) this.zoomWant = null;
      return;
    }
    if (want <= 0) {
      // Out to the furthest step of the flat map first, then the globe curls up from there.
      if (this.zoomIndex !== 1) this.glideTo(1, this.camX, this.camY, CONFIG.camera.flySeconds);
      else if (!this.fly) this.toGlobe();
      return;
    }
    if (this.zoomIndex === 0) return this.fromGlobe(this.camX, yAtLatitude(this.globeTilt));
    // A new fly from the zoom now, around the middle of the view.
    this.glideTo(want, this.camX, this.camY, CONFIG.camera.zoomSeconds);
  }

  /** The zoom levels: far orbit, the globe, then the flat map's; and which of them the view is at, or heading for. */
  private zoomHud(): Hud['zoom'] {
    const shown = this.zoomsShown();
    const levels = shown.map((i) => {
      if (i === 0) return { id: 'orbit', name: t('zoom.orbit') };
      const size = Math.round(CONFIG.camera.zoomSteps[i] * CONFIG.map.tileSize);
      const name = ZOOM_NAMES[size];
      return { id: `${size}px`, name: name ? t(name) : t('zoom.pixels', { size }) };
    });
    // (A step that isn't offered, after moving to another screen, counts as the next one: it looks the same.)
    const at = this.zoomWant ?? (this.far ? -1 : this.zoomIndex);
    return {
      levels: [{ id: 'far', name: t('zoom.far') }, ...levels],
      current: at < 0 ? 0 : shown.findIndex((i) => i >= at) + 1,
      icons: { orbiter: this.fileFor('ship.rack'), command: this.fileFor(defOf('command').sprite) },
    };
  }

  // ---------- Zoom animations ----------

  /** A zoom animation is playing that the map can't be moved or clicked during (gliding between the flat map's steps, it can). */
  private get animating() {
    return !!this.morph || !!this.orbitFly || (!!this.fly && !this.fly.hold) || this.resizingGlobe;
  }
  private get flying() {
    return !!this.morph || !!this.fly || !!this.orbitFly;
  }
  /** The planet is shrinking or growing, on the way to or from far orbit. */
  private get resizingGlobe() {
    return this.globe && this.farT !== (this.far ? 1 : 0);
  }

  /** From the flat map (at zoom step 1) to the globe: the map curls up into a ball. */
  private toGlobe() {
    this.zoomIndex = 0;
    // The globe ends up tipped so the latitude in the middle of the view still faces you.
    this.globeTilt = 0;
    this.tiltGlobe(latitudeAt(this.camY));
    this.morph = { toGlobe: true, t: 0, fromCamX: this.camX, fromTilt: this.globeTilt, then: null };
    // (The flat map stays at step 1 underneath while it plays.)
    this.renderer.setZoom(CONFIG.camera.zoomSteps[1], true);
  }

  /** From the globe to the flat map at zoom step 1, centred on (x, y) game pixels: the ball unrolls. `then`: what to do after. */
  private fromGlobe(x: number, y: number, then: (() => void) | null = null) {
    this.morph = { toGlobe: false, t: 0, fromCamX: this.camX, fromTilt: this.globeTilt, then };
    this.camX = x;
    this.camY = y;
    this.keepCameraOnMap();
    // (From far orbit, it unrolls straight from its small size: farT stays until it's flat.)
    this.far = false;
    this.zoomIndex = 1;
    this.renderer.setZoom(CONFIG.camera.zoomSteps[1], true);
  }

  /** Quickly zooms to a step, homing in on (x, y) game pixels (it ends in the middle of the view). */
  private flyTo(x: number, y: number, zoomIndex: number) {
    const from = this.zoomNow();
    this.flyZoom = from;
    this.fly = { t: 0, from, to: zoomIndex, x, y, offX: deltaX(x, this.camX, MAP_PX_W), offY: this.camY - y, hold: false, seconds: CONFIG.camera.flySeconds };
    this.zoomIndex = zoomIndex;
  }

  /** The card about what's selected, just opened (CSS pixels on the page): looked at once the camera is still. */
  private card: { left: number; right: number; top: number; bottom: number } | null = null;
  /** The map sliding up from behind the card: game pixels left to go. */
  private slide = 0;

  /** The card about the selected building (or wreck) has opened here: if it covers it, the map slides up until it's in view. */
  keepClearOf(card: { left: number; right: number; top: number; bottom: number }) {
    this.card = card;
  }

  private slideFromCard(dt: number) {
    if (this.card && !this.flying && !this.stage) {
      const card = this.card;
      this.card = null;
      this.slide = this.globe ? 0 : this.coveredBy(card);
    }
    // (Dragging the map, or another flight, takes over.)
    if (this.press?.dragging || this.flying) this.slide = 0;
    if (!this.slide) return;
    const step = Math.abs(this.slide) < 0.5 ? this.slide : this.slide * (1 - Math.exp(-dt * CONFIG.camera.slideSpeed));
    this.slide -= step;
    this.moveCamera(0, step);
    this.keepCameraOnMap();
  }

  /** How far (game pixels) the map has to slide up to bring what's selected out from behind the card (0: it isn't covered). */
  private coveredBy(card: { left: number; right: number; top: number; bottom: number }): number {
    const s = this.selected ?? this.selectedSalvage;
    if (!s) return 0;
    const size = this.selected ? { w: defOf(this.selected.type).tilesWide, h: defOf(this.selected.type).tilesHigh } : salvageSize(this.selectedSalvage!);
    const ts = CONFIG.map.tileSize;
    const k = this.worldPerCssPixel();
    const rect = this.canvas.getBoundingClientRect();
    const left = rect.left + rect.width / 2 + deltaX(this.camX, s.tx * ts, MAP_PX_W) / k;
    const top = rect.top + rect.height / 2 + (s.ty * ts - this.camY) / k;
    const bottom = top + (size.h * ts) / k;
    const gap = CONFIG.camera.slideGap;
    if (left > card.right || left + (size.w * ts) / k < card.left || top > card.bottom || bottom + gap <= card.top) return 0;
    // (Not so far that its top goes behind the bar along the top.)
    return Math.max(0, Math.min(bottom + gap - card.top, top - gap - this.topBar)) * k;
  }

  /** Plays the zoom animations along (`dt`: real seconds since the last frame). */
  private animate(dt: number) {
    this.slideFromCard(dt);
    const cam = CONFIG.camera;
    const m = this.morph;
    if (m) {
      m.t += dt / cam.globeSeconds;
      if (m.t >= 1) {
        this.morph = null;
        if (m.toGlobe) this.renderer.setZoom(cam.zoomSteps[0], true);
        else this.farT = 0;
        m.then?.();
      }
    }
    const o = this.orbitFly;
    if (o) {
      // Speeding up, then slowing down as it arrives.
      o.t = Math.min(1, o.t + dt / cam.orbitSeconds);
      const e = o.t < 0.5 ? 4 * o.t ** 3 : 1 - (-2 * o.t + 2) ** 3 / 2;
      this.camX = wrapX(o.fromX + o.dx * e, MAP_PX_W);
      this.globeTilt = o.fromTilt + (o.toTilt - o.fromTilt) * e;
      if (o.t >= 1) this.orbitFly = null;
    }
    const f = this.fly;
    if (f) {
      f.t = Math.min(1, f.t + dt / Math.max(0.01, f.seconds));
      // (The wheel and pinches answer at once, then settle.)
      const e = f.hold ? 1 - (1 - f.t) ** 3 : ease(f.t);
      const to = this.renderer.exactStep(cam.zoomSteps[f.to]);
      // Zoom at an even pace (each moment the same times closer), while the spot glides steadily to the middle of the view (or stays where it is on screen).
      const zoom = f.from * (to / f.from) ** e;
      const k = (f.hold ? 1 : 1 - e) * (f.from / zoom);
      this.camX = f.x + f.offX * k;
      this.camY = f.y + f.offY * k;
      this.keepCameraOnMap();
      this.flyZoom = zoom;
      if (f.t >= 1) {
        this.fly = null;
        this.renderer.setZoom(cam.zoomSteps[f.to], true);
      } else this.renderer.setZoom(zoom, true, true);
    }
    this.followZoomList();
    this.climb();
    if (this.resizingGlobe) {
      const step = dt / Math.max(0.01, CONFIG.globe.far.seconds);
      this.farT = clamp(this.farT + (this.far ? step : -step), 0, 1);
      // (Its last frame at rest has a picture of its own size.)
      this.redraw.ask();
    }
    setGlobeSize(1 + (CONFIG.globe.far.scale - 1) * ease(this.farT), this.resizingGlobe);
    this.animateLanding(dt);
    // The ship fades away with the interface, and back with it.
    // (Back quickly, like the rest of the interface.)
    this.shipShown = clamp(this.shipShown + (this.viewOnly ? -dt / Math.max(0.01, CONFIG.ui.idleHide.fadeSeconds) : dt / 0.3), 0, 1);
  }

  /** The ship in orbit as it is now (null: only seen in far orbit). */
  private shipView(): ShipView | null {
    if (!this.globe || this.farT === 0 || this.shipShown === 0) return null;
    const w = this.world;
    const at = w.landing ?? w.home;
    const ship: ShipView = { tx: at.tx, ty: at.ty, offset: this.shipOffset, rack: w.rack, alpha: ease(this.farT) * this.shipShown, screenWidth: this.canvas.getBoundingClientRect().width, drop: null };
    const d = this.drop;
    if (!d) return ship;
    const c = CONFIG.globe.far.drop;
    const share = (from: number, seconds: number) => clamp((d.t - from) / Math.max(0.01, seconds), 0, 1);
    // Gliding from over the old field station to over the new spot, the short way round.
    const e = ease(share(0, c.moveSeconds));
    const released = d.t >= c.moveSeconds;
    return {
      ...ship,
      tx: wrapX(d.fromTx + deltaX(d.fromTx, w.home.tx) * e),
      ty: d.fromTy + (w.home.ty - d.fromTy) * e,
      // (It's off the rack already by the rules, but still on it until it's let go.)
      rack: released ? w.rack : w.rack.map((p, i) => (i === d.slot ? 1 : p)),
      drop: released
        ? { tx: w.home.tx, ty: w.home.ty, slot: d.slot, fall: share(c.moveSeconds, c.fallSeconds), flash: share(c.moveSeconds + c.fallSeconds, c.flashSeconds) }
        : null,
    };
  }

  /** What's written round the planet in far orbit. */
  private orbitHud(): Hud['orbit'] {
    if (!this.globe || !this.far || this.animating) {
      this.current = null;
      return null;
    }
    if (!this.finished) {
      const expeditions = loadExpeditions();
      const all: ExpeditionStats = { time: 0, built: 0, lost: 0, highestTier: 0, peakRate: 0, gathered: 0, chips: 0 };
      for (const r of expeditions) addExpedition(all, r);
      const paid = expeditions.flatMap((r) => r.telemetry ?? []);
      this.finished = { expeditions: expeditions.length, last: expeditions[0] ?? null, previous: expeditions[1] ?? null, all, telemetry: paid.length ? paid.reduce((a, b) => a + b, 0) : null };
    }
    // (Only now and then, or at once for a new expedition: nothing in it needs to be to the second.)
    const now = performance.now();
    if (!this.underway) this.current = null;
    else if (!this.current || this.current.expeditionCount !== this.world.expeditionCount || now - this.current.at >= CONFIG.ui.orbitStats.updateSeconds * 1000) {
      this.current = { stats: expeditionStats(this.world), expeditionCount: this.world.expeditionCount, at: now };
    }
    const current = this.current?.stats ?? null;
    const all = { ...this.finished.all, expeditions: this.finished.expeditions + (current ? 1 : 0), telemetry: this.finished.telemetry };
    if (current) addExpedition(all, current);
    const rect = this.canvas.getBoundingClientRect();
    const g = globeGeometry(rect.width, rect.height);
    const art = this.assets.get('fx.drone');
    const drone = { file: this.fileFor('fx.drone'), w: art.frames[0]?.w ?? 1, h: art.frames[0]?.h ?? 1, frames: art.frames.length, fps: art.fps };
    return { x: g.cx, y: g.cy, r: g.r, current, last: this.finished.last, previous: this.finished.previous, all, drone };
  }

  /** What drawMorph shows now (null when no morph is playing). */
  private morphView(): MorphView | null {
    const m = this.morph;
    if (!m) return null;
    const e = ease(Math.min(1, m.t));
    const g = m.toGlobe ? e : 1 - e;
    return {
      g,
      // Leaving the globe for another spot: it turns there as it unrolls.
      camX: this.camX + deltaX(this.camX, m.fromCamX, MAP_PX_W) * (m.toGlobe ? 0 : 1 - e),
      camY: this.camY,
      tilePx: this.renderer.worldScaleForStep(CONFIG.camera.zoomSteps[1]) * CONFIG.map.tileSize,
      // (Faded in over the flat map at that end, so the sharper map doesn't snap away.)
      alpha: clamp(g / 0.15, 0, 1),
      // Leaving the globe: it untips to the latitude it unrolls onto, as it unrolls.
      tilt: m.toGlobe ? m.fromTilt : latitudeAt(this.camY) + (m.fromTilt - latitudeAt(this.camY)) * (1 - e),
      // Strongest halfway through.
      glitch: Math.sin(Math.PI * Math.min(1, m.t)),
      // (Filled in by render.)
      sky: this.skyAngles(),
    };
  }

  /** Left-right the camera goes round and round (the map wraps; zoomed far out, it shows side by side); up-down it stops at the edges. */
  private keepCameraOnMap() {
    this.camX = wrapX(this.camX, MAP_PX_W);
    this.camY = clamp(this.camY, 0, MAP_PX_H);
  }

  /** Whether zoomed out so far that tiles are tiny (CONFIG.camera.overviewTilePx or fewer pixels each). */
  /** The furthest zoom: the planet seen from space, as a globe. */
  private get globe() {
    return this.zoomIndex === 0;
  }

  /** Frame pixels per CSS pixel (the frame is the picture the game draws, before it's scaled to the screen). */
  private framePerCss() {
    const rect = this.canvas.getBoundingClientRect();
    return (this.renderer.view.w * this.renderer.worldScale) / Math.max(1, rect.width);
  }

  /** The frame's size, in frame pixels. */
  private frameSize() {
    const r = this.renderer;
    return { fw: r.view.w * r.worldScale, fh: r.view.h * r.worldScale };
  }

  private get overview() {
    return CONFIG.camera.zoomSteps[this.zoomIndex] * CONFIG.map.tileSize <= CONFIG.camera.overviewTilePx;
  }

  /** Puts the camera over a tile. */
  private lookAt(tx: number, ty: number) {
    const ts = CONFIG.map.tileSize;
    this.camX = (tx + 0.5) * ts;
    this.camY = (ty + 0.5) * ts;
  }

  /** The zoom step closest to this many pixels per tile. */
  private zoomForTilePx(px: number) {
    const steps = CONFIG.camera.zoomSteps;
    const want = px / CONFIG.map.tileSize;
    return this.zoomsShown().reduce((best, i) => (Math.abs(steps[i] - want) < Math.abs(steps[best] - want) ? i : best), 0);
  }

  /**
   * A look setting was changed live (the Look window, src/LookPanel.tsx): passes it on where
   * the game keeps its own copy (the nebula's shapes) and draws again.
   */
  lookChanged(path: string) {
    if (path.startsWith('sky.nebula.shape.')) remakeNebula();
    forgetCells();
    if (path.startsWith('ice.look.')) iceLookChanged(this.world);
    if (path.startsWith('terrain.waterLook.') || path.startsWith('terrain.pollutedWater.')) waterLookChanged(this.world);
    if (path.startsWith('slime.twigs.') || path.startsWith('slime.threads.') || path.startsWith('slime.far.')) slimeLookChanged(this.world);
    // (Thermal View's colours: its picture made again at once.)
    if (path.startsWith('thermal.')) this.temperature = null;
    this.redraw.ask();
  }

  /** Options → Sharpness: full (the screen's own) or lighter (CONFIG.lighterSharpness), for older phones. */
  setSharpness(full: boolean) {
    this.renderer.maxCanvasDpr = full ? Infinity : CONFIG.lighterSharpness;
    setGlobeLighter(!full);
    this.renderer.resize();
    this.redraw.ask();
  }

  /** Sets the most frames drawn per second. */
  setFrameCap(fps: number) {
    this.frameRate.cap = fps;
  }

  /** Frames per second and CPU use since the last reading, for the FPS meter. */
  readPerformance() {
    return this.meter.read();
  }

  /** The mouse wheel turned (or a touchpad pinch, `pinch`) over something on top of the map (the Command Center's icon or arrow): zoom as if over the map. `x`, `y`: where, in CSS pixels on the page. */
  wheelOver(deltaY: number, x: number, y: number, pinch = false) {
    const turn = this.input.wheelTurn(deltaY, pinch);
    if (turn === 0) return;
    const rect = this.canvas.getBoundingClientRect();
    this.zoom(turn > 0 ? -1 : 1, { x: x - rect.left, y: y - rect.top });
  }

  /** Moves the camera to the Command Center (when it still stands). Zoomed far out, it also zooms back in. */
  /** Real numbers for the boot console: the field station now, the last expedition, and all expeditions. */
  bootReport(): BootReport {
    const w = this.world;
    const expeditions = loadExpeditions();
    let slime = 0;
    let ice = 0;
    let water = 0;
    const size = Math.max(1, w.slime.length);
    for (let i = 0; i < w.slime.length; i++) {
      if (w.slime[i]) slime++;
      if (w.ice[i]) ice++;
      else if (w.pools[i] || isWater(w.terrain[i])) water++;
    }
    const underway = this.underway;
    const now = underway ? { expeditions: 1, time: expeditionStats(w).time, built: w.stats.built, gathered: w.stats.gathered } : { expeditions: 0, time: 0, built: 0, gathered: 0 };
    const total = expeditions.reduce(
      (t, r) => ({ expeditions: t.expeditions + 1, time: t.time + r.time, built: t.built + r.built, gathered: t.gathered + r.gathered }),
      now,
    );
    return {
      version: VERSION,
      underway,
      structures: w.buildings.length,
      kinds: [...new Set(w.buildings.map((b) => b.type))],
      slime: slime / size,
      ice: ice / size,
      water: water / size,
      land: (size - ice - water) / size,
      offline: w.buildings.filter((b) => b.status !== 'ok' || b.unpaid || b.cutOff === 0).length,
      slimeNear: slimeNear(w, this.alertRange()),
      lastExpedition: expeditions[0] ?? null,
      total,
    };
  }

  centerOnCommand() {
    const cc = this.world.buildings.find((b) => b.type === CONFIG.startBuilding);
    if (cc) this.goTo(cc.tx, cc.ty);
  }

  /** Clicking the notice about the sun: to orbit, where it can be seen (from far orbit, closer). */
  seeSun() {
    this.zoomTo(this.zoomHud().levels.findIndex((l) => l.id === 'orbit'));
  }

  /** Clicking a warning: goes to its spot. */
  goToAlert(which: 'slime' | 'weather' | 'upkeep' | 'storage') {
    const spot = which === 'slime' ? this.alert : which === 'weather' ? this.weatherSpot : which === 'upkeep' ? this.upkeepSpot : this.storage?.at;
    if (spot) this.goTo(spot.tx, spot.ty);
  }

  /** Goes up with each message, so the screen knows there's a new one. */
  private logVersion = 0;

  /** The Command Center's messages, oldest first. */
  get messages(): readonly LogEntry[] {
    return this.world.log;
  }

  /** Notes a message for the Command Center's console (between expeditions nobody's there to note it). */
  private log(what: Message) {
    const now = this.spinReading();
    if (!now) return;
    remember(this.world, { spin: now.day, time: now.time, what });
    this.logVersion++;
  }

  /** How many quarters of each part of the planet's recovery have been reached, and on which planet. */
  private quarters: { of: World; reached: number[] } | null = null;

  private quartersAt = 0;

  /** A message each time a part of the planet's recovery passes another quarter, or a goal is reached. Looked at once a second. */
  private logRecovery() {
    const at = performance.now();
    if (at < this.quartersAt) return;
    this.quartersAt = at + 1000;
    const w = this.world;
    const now = RECOVERY_PARTS.map((p) => Math.floor(recoveryOf(w, p) * 4));
    const before = this.quarters;
    if (before?.of === w)
      RECOVERY_PARTS.forEach((part, i) => {
        if (now[i] > before.reached[i]) this.log({ kind: 'recovered', part, percent: now[i] * 25 });
      });
    // Goals too (some are reached between expeditions: they're noted once there's a Command Center to note them).
    if (this.spinReading()) for (const goal of markGoals(w)) if (goal !== 'seal') this.log({ kind: 'goal', goal });
    // (After a setback, the same quarter isn't news again.)
    this.quarters = { of: w, reached: before?.of === w ? now.map((q, i) => Math.max(q, before.reached[i])) : now };
  }

  /** The announcements on screen, newest first (until: in ms). */
  private announced: { id: number; notice: Notice | UpdateMessage; until: number }[] = [];
  private nextAnnouncement = 1;

  private announce(notice: Notice | UpdateMessage) {
    this.announced.unshift({ id: this.nextAnnouncement++, notice, until: performance.now() + CONFIG.ui.announcements.seconds * 1000 });
  }

  private announcements(): Hud['announcements'] {
    const { seconds, most } = CONFIG.ui.announcements;
    const now = performance.now();
    // In far orbit they wait, and show once the view is back.
    if (this.globe && this.far) {
      for (const a of this.announced) a.until = now + seconds * 1000;
      return [];
    }
    // (The Command Center's advice stays until it's clicked, or out of date.)
    // (So does a newer build, and later ones don't push it out.)
    const stays = (a: { notice: Notice | UpdateMessage }) => a.notice.kind === 'newBuild';
    let room = Math.max(1, most) - this.announced.filter(stays).length;
    this.announced = this.announced.filter((a) => stays(a) || ((a.notice.kind === 'stalemate' ? a.notice.step === this.world.stats.advice : now < a.until) && room-- > 0));
    return this.announced.map(({ id, notice: n }) => {
      const words = messageWords(messageOf(this.world, n));
      if (n.kind === 'lake' && n.first) {
        const { biggest } = cleanLakes(this.world);
        if (biggest >= 0) words.text = t('notice.lake.ocean', { tiles: figure(n.size), ocean: figure(lakeSize(this.world, biggest)), count: figure(restorersFor(this.world, biggest)) });
      }
      return { id, ...words, ...this.announcementLook(n), protocol: n.kind === 'stalemate', update: n.kind === 'newBuild' };
    });
  }

  /** An announcement's picture, and what clicking it does. */
  private announcementLook(n: Notice | UpdateMessage): { icon: string; hint: string } {
    const { spokes } = CONFIG.orbiter;
    switch (n.kind) {
      case 'slot': return { icon: this.fileFor(defOf(n.type).sprite), hint: t('notice.slot.hint') };
      case 'resonance': return { icon: this.fileFor(spokes.laser.icon), hint: t('notice.resonance.hint') };
      case 'stalemate': return { icon: this.fileFor(defOf(CONFIG.startBuilding).sprite), hint: t('notice.stalemate.hint') };
      case 'tier': return { icon: this.fileFor(defOf(CONFIG.startBuilding).sprite), hint: t('notice.tier.hint') };
      case 'lake': return { icon: this.fileFor(defOf('lakeRestorer').sprite), hint: t('notice.sealed.hint') };
      case 'hungry': return { icon: this.fileFor('building.lab'), hint: t('notice.tier.hint') };
      case 'wither': return { icon: this.fileFor('building.lab'), hint: t('notice.sealed.hint') };
      case 'rescued': case 'cutOff': return { icon: this.fileFor(defOf(n.type).sprite), hint: t('notice.sealed.hint') };
      case 'sealed': return { icon: this.fileFor('icon.orbiter.targeting'), hint: t('notice.sealed.hint') };
      case 'tech': return { icon: this.fileFor(techDef(n.tech).sprite), hint: t('notice.tech.hint') };
      case 'chip': return { icon: this.chipPicture(n.chip), hint: t('notice.chip.hint') };
      case 'newBuild': return { icon: this.fileFor(defOf(CONFIG.startBuilding).sprite), hint: t('notice.newBuild.hint') };
      case 'desync': case 'resync': return { icon: this.fileFor(defOf(CONFIG.startBuilding).sprite), hint: t('notice.resync.hint') };
    }
  }

  /** Clicking an announcement: goes to the lab and opens it, up to the Cortex for a new slot, to the Command Center for Resonance (a stalemate's only goes away: its advice is in the restoration protocol), or to where a vent was sealed. */
  goToAnnouncement(id: number) {
    const found = this.announced.find((a) => a.id === id);
    if (!found || this.stage) return;
    this.hudAt = 0;
    this.announced = this.announced.filter((a) => a !== found);
    const { notice: n } = found;
    if (n.kind === 'newBuild' || n.kind === 'resync' || n.kind === 'desync') return;
    const w = this.world;
    if (n.kind === 'lake' || n.kind === 'sealed' || n.kind === 'wither' || n.kind === 'rescued' || n.kind === 'cutOff') return this.goTo(n.at.tx, n.at.ty);
    // (The advice is in the restoration protocol: App.tsx opens it. On phones a card would hide it.)
    if (n.kind === 'stalemate') return this.closeCard();
    const command = n.kind === 'resonance' || n.kind === 'tier' || n.kind === 'hungry';
    const b = command ? commandOf(w) : labOf(w);
    if (n.kind === 'slot') return this.openShip('cortex', { side: n.type });
    this.placing = null;
    this.selectedSalvage = null;
    if (b) {
      this.selected = b;
      this.goTo(b.tx, b.ty);
    }
    if (!command) this.toggleLab(true);
  }

  /** Moves the camera to a tile. Zoomed far out, it also zooms in. */
  private goTo(tx: number, ty: number) {
    if (this.animating || this.stage) return;
    this.zoomWant = null;
    // (A glide still going on ends here: it holds on to another spot.)
    const midway = !!this.fly;
    const ts = CONFIG.map.tileSize;
    const x = (tx + 0.5) * ts;
    const y = (ty + 0.5) * ts;
    // Zoomed far out: a quick, smooth zoom in on it (from the globe: it unrolls onto it first).
    const zoomIn = () => this.flyTo(x, y, CONFIG.camera.startZoom);
    if (this.globe) this.fromGlobe(x, y, zoomIn);
    else if (this.overview) zoomIn();
    else if (midway) this.flyTo(x, y, this.zoomIndex);
    else this.lookAt(tx, ty);
  }

  /**
   * The amounts on screen: they go up only when a resource's income cycle ends (salvage drones
   * bring metal in between), and down at once.
   */
  private shown = { of: '', amount: {} as Record<Resource, number>, elapsed: {} as Record<Resource, number> };
  private updateShown() {
    const w = this.world;
    const s = this.shown;
    // (Another planet or expedition: everything at once.)
    const of = `${w.coldSeed} ${w.expeditionCount} ${this.stage}`;
    for (const r of RESOURCES) {
      const { elapsed } = w.income[r];
      if (s.of !== of || elapsed < s.elapsed[r] || w.resources[r] < s.amount[r]) s.amount[r] = w.resources[r];
      s.elapsed[r] = elapsed;
    }
    s.of = of;
  }

  private incomePips(): Hud['incomePips'] {
    const cycle = cycleSeconds();
    const of = Math.max(1, Math.round(cycle));
    // (Every resource has the same cycle for now.)
    return { of, lit: Math.min(of, Math.floor((this.world.income[RESOURCES[0]].elapsed / cycle) * of) + 1) };
  }

  /** The time at the Command Center, in steps small enough to look smooth (so the screen isn't told of every tiny change). */
  private resonanceReading(): NonNullable<Hud['selected']>['resonance'] {
    const o = this.world.orbiter;
    const burned = o.resonance.slime;
    if (!burned && !fitted(this.world, 'laser')) return null;
    const level = resonanceLevel(o, 'slime');
    return { level, burned, next: CONFIG.resonance.levels[level + 1]?.from ?? null, energy: shotEnergy(this.world) };
  }

  private spinReading(): Hud['spin'] {
    return this.stage ? null : spinNow(this.world);
  }

  private clockReading(): Hud['clock'] {
    const w = this.world;
    const command = commandOf(w);
    const { steps, fromTilePx } = CONFIG.ui.clock;
    if (!command || CONFIG.camera.zoomSteps[this.zoomIndex] * CONFIG.map.tileSize < fromTilePx) return null;
    const time = timeAt(w.dayPhase, command.tx + defOf(command.type).tilesWide / 2);
    return { time: (Math.round(time * steps) % steps) / steps, icon: this.fileFor('icon.clock-station') };
  }

  /** Whether the amounts on screen are enough. */
  private affords(cost: Amounts) {
    return RESOURCES.every((r) => this.shown.amount[r] >= (cost[r] ?? 0));
  }

  /** Each resource there isn't enough of for a price: how much there is, and how long until there is. */
  private shortLines(cost: Amounts, rates: Record<Resource, number>, caps: Record<Resource, number>): ShortLine[] {
    return RESOURCES.filter((r) => (cost[r] ?? 0) > this.shown.amount[r]).map((r) => {
      const need = cost[r]!;
      const have = this.shown.amount[r];
      const overCap = need > caps[r];
      // Income arrives once per cycle: how many cycles it takes, less how far into this one it is.
      const cycle = cycleSeconds();
      const cycles = Math.ceil((need - have) / (rates[r] * cycle));
      const seconds = overCap || rates[r] <= 0 ? null : Math.max(0, Math.ceil(cycles * cycle - this.world.income[r].elapsed));
      return { resource: r, icon: this.fileFor(RESOURCE_ICONS[r]), have: Math.floor(have), need, seconds, overCap };
    });
  }

  /** What's missing to build what's being placed, shown beside the pointed tile (see Hud.placeShort). */
  private placeShort(hover: { tx: number; ty: number }, rates: Record<Resource, number>, caps: Record<Resource, number>): Hud['placeShort'] {
    if (!this.placing || this.globe) return null;
    const cost = buildCost(this.world, this.placing);
    const lines = this.shortLines(cost, rates, caps);
    if (!lines.length) return null;
    const ts = CONFIG.map.tileSize;
    const k = this.worldPerCssPixel();
    const rect = this.canvas.getBoundingClientRect();
    const x = rect.width / 2 + deltaX(this.camX, (hover.tx + 1) * ts, MAP_PX_W) / k;
    const y = rect.height / 2 + ((hover.ty + 0.5) * ts - this.camY) / k;
    return { x: Math.round(x), y: Math.round(y), lines };
  }

  /** Zoomed far out: where the Command Center is on screen (CSS pixels, its nearest copy), for its clickable icon. */
  private commandIcon(): Hud['commandIcon'] {
    const cc = this.world.buildings.find((b) => b.type === CONFIG.startBuilding);
    if (!cc || !this.overview || this.animating || (this.stage && !this.landed)) return null;
    if (this.globe) {
      // On the globe: where it is on the planet, unless it's round the far side.
      const { fw, fh } = this.frameSize();
      const at = globeFramePos(cc.tx, cc.ty, fw, fh, this.camX, this.globeTilt);
      if (!at) return null;
      const k = this.framePerCss();
      return { x: Math.round(at.x / k), y: Math.round(at.y / k), icon: this.fileFor(defOf(cc.type).sprite) };
    }
    const ts = CONFIG.map.tileSize;
    const k = this.worldPerCssPixel();
    const rect = this.canvas.getBoundingClientRect();
    const x = rect.width / 2 + deltaX(this.camX, (cc.tx + 0.5) * ts, MAP_PX_W) / k;
    const y = rect.height / 2 + ((cc.ty + 0.5) * ts - this.camY) / k;
    if (x < 0 || y < 0 || x > rect.width || y > rect.height) return null;
    return { x: Math.round(x), y: Math.round(y), icon: this.fileFor(defOf(cc.type).sprite) };
  }

  /**
   * The warning when slime grows within CONFIG.slime.alert.range tiles of a building: looks at
   * the tiles each patch grew since last time (threatNear decides whether it's worth another warning).
   */
  private slimeAlert(): Hud['slimeAlert'] {
    const w = this.world;
    const range = this.alertRange();
    w.vents.forEach((v, n) => {
      const from = Math.min(this.alertSeen.get(v) ?? v.patch.length, v.patch.length);
      this.alertSeen.set(v, v.patch.length);
      // Of the tiles it has grown since, the one nearest to a building.
      let best = Infinity;
      let at = -1;
      for (const i of v.patch.slice(from))
        for (const b of w.buildings) {
          const d = distance(b.tx, b.ty, i % MAP_W, Math.floor(i / MAP_W));
          if (d <= range && d < best) [best, at] = [d, i];
        }
      if (at >= 0) this.threatNear(`slime ${n}`, Math.max(1, Math.round(best)), at % MAP_W, Math.floor(at / MAP_W));
    });
    if (performance.now() >= this.alert.until) return null;
    return { text: t(laserPaused(w) ? 'alert.slime.paused' : 'alert.slime.text', { sectors: this.alert.tiles }), toward: this.toward(this.alert) };
  }

  /** How near each threat was when it was last warned about, and when (performance.now()). */
  private warned = new Map<string, { tiles: number; at: number }>();

  /**
   * Something dangerous is `tiles` from a building (`key`: which one, such as a slime patch; enemies later). It's only
   * warned about again once it's clearly closer, or after a while (CONFIG.ui.alerts).
   */
  private threatNear(key: string, tiles: number, tx: number, ty: number) {
    const { seconds, closer, remindSeconds } = CONFIG.ui.alerts;
    const now = performance.now();
    const last = this.warned.get(key);
    const again = !last || tiles <= last.tiles - closer || (tiles === 1 && last.tiles > 1) || now >= last.at + remindSeconds * 1000;
    if (!again) {
      // (Its warning is still up: it says how near it is now, for no longer.)
      if (this.alert.key === key && now < this.alert.until && tiles < this.alert.tiles) Object.assign(this.alert, { tiles, tx, ty });
      return;
    }
    this.warned.set(key, { tiles, at: now });
    this.log({ kind: 'slime', tiles, paused: laserPaused(this.world) });
    this.alert = { key, tiles, until: now + seconds * 1000, tx, ty };
    this.pointAt(key, tx, ty);
    if (now >= this.slimeHeard + CONFIG.slime.alert.soundEvery * 1000) {
      this.slimeHeard = now;
      this.sounds.play('sfx.slime');
    }
  }

  /** From the middle of the screen to a tile, the short way round (screen points), for the triangle in its warning. On the globe: only which way. */
  private toward({ tx, ty }: { tx: number; ty: number }): { x: number; y: number } {
    const ts = CONFIG.map.tileSize;
    const k = this.globe ? 0.001 : this.worldPerCssPixel();
    return { x: Math.round(deltaX(this.camX, (tx + 0.5) * ts, MAP_PX_W) / k), y: Math.round(((ty + 0.5) * ts - this.camY) / k) };
  }

  /**
   * The warning about the weather: the next event on its way that will harm buildings (how many,
   * as they're protected now), or how many are being harmed. Looked at once a second.
   */
  private weatherAlert(): Hud['weatherAlert'] {
    const now = performance.now();
    if (now < this.weatherAlertAt) return this.weatherShown;
    this.weatherAlertAt = now + 1000;
    this.weatherShown = null;
    if (this.stage) return null;
    const w = this.world;
    const c = CONFIG.weather;
    const list = w.buildings.filter((b) => b.status === 'ok');
    // Harm now comes first.
    const harm = list.map((b) => (b.buildLeft > 0 ? '' : suffersAt(b, temperatureAt(b))));
    const hot = harm.filter((s) => s === 'hot').length;
    const cold = harm.filter((s) => s === 'cold').length;
    // Its spot: the first building it harms.
    const spot = (key: string, b: Building | undefined, what: Message) => {
      const old = this.weatherSpot;
      // (The same warning, perhaps after a short break, isn't pointed at again.)
      if (old?.key === key && now - old.seenAt < 30_000) old.seenAt = now;
      else if (b) {
        this.weatherSpot = { key, tx: b.tx, ty: b.ty, seenAt: now };
        this.log(what);
        if (key !== 'rain') this.pointAt('weather', b.tx, b.ty);
      }
    };
    if (hot) spot('hot', list[harm.indexOf('hot')], { kind: 'heat', count: hot, seconds: 0 });
    if (hot) return (this.weatherShown = { kind: 'heat', title: t('alert.heat.title'), text: t('alert.heat.text', { count: hot }) });
    const lead = c.warnSeconds + (fitted(w, 'survey') ? c.surveyWarn : 0);
    const coming = w.weather.events.filter((e) => e.startedAt > w.time && e.startedAt - w.time <= lead).sort((a, b) => a.startedAt - b.startedAt);
    for (const e of coming) {
      const tiles = list.map((b) => tileIndex(b.tx, b.ty));
      const degrees = forecast(e, tiles);
      if (!degrees) continue;
      const harmed = list.filter((b, k) => suffersAt(b, temperatureWith(tiles[k], degrees[k])) === (e.kind === 'heat' ? 'hot' : 'cold'));
      const n = harmed.length;
      if (!n) continue;
      const left = Math.max(5, Math.ceil((e.startedAt - w.time) / 5) * 5);
      spot(`coming ${e.startedAt}`, harmed[0], { kind: e.kind, count: n, seconds: left });
      // (Once for each event, however often its warning comes and goes.)
      if (e.startedAt > this.weatherHeard) {
        this.weatherHeard = e.startedAt;
        this.sounds.play('sfx.weather');
      }
      return (this.weatherShown = { kind: e.kind, title: t(`alert.${e.kind}.coming`, { seconds: left }), text: t('alert.unprotected', { count: n }) });
    }
    if (cold) spot('cold', list[harm.indexOf('cold')], { kind: 'cold', count: cold, seconds: 0 });
    if (cold) return (this.weatherShown = { kind: 'cold', title: t('alert.cold.title'), text: t('alert.cold.text', { count: cold }) });
    const wet = list.find((b) => rainingOn(w, b));
    if (wet) spot('rain', wet, { kind: 'rain' });
    if (wet) return (this.weatherShown = { kind: 'rain', title: t('alert.rain.title'), text: t('alert.rain.text') });
    return null;
  }
  /** Which burst on the sun has been noticed, and until when that shows at least (performance.now). */
  private solar = { n: -1, until: 0 };
  /** The notice that the sun is about to burst: from a few seconds before, until it does. */
  private solarAlert(): boolean {
    if (this.stage) return false;
    const { n, since } = burstNow(this.world);
    const { warn } = CONFIG.aurora;
    // (Also a little late, for when time runs fast.)
    if (n !== this.solar.n && since >= -warn && since < (this.solar.n < 0 ? 0 : 30)) {
      this.solar = { n, until: performance.now() + 4000 };
      this.log({ kind: 'solar' });
    }
    return n === this.solar.n && ((since >= -warn && since < 0) || performance.now() < this.solar.until);
  }

  private weatherShown: Hud['weatherAlert'] = null;
  private weatherAlertAt = 0;
  /** The start of the latest weather event whose warning has sounded. */
  private weatherHeard = -Infinity;
  /** When the slime warning last sounded (performance.now()). */
  private slimeHeard = -Infinity;

  /** Buildings that switched off lately, and until when to say so (performance.now()). */
  private shutdowns: World['shutdowns'] = [];
  private shutdownsUntil = 0;
  private upkeepShown: Hud['upkeepAlert'] = null;
  private upkeepAlertAt = 0;
  /** The building it's about, and when it last sounded. */
  private upkeepSpot: Building | null = null;
  private upkeepHeard = -Infinity;

  /** The warning that buildings have switched off, or will once a resource runs out. Looked at once a second. */
  private upkeepAlert(): Hud['upkeepAlert'] {
    const now = performance.now();
    if (now < this.upkeepAlertAt) return this.upkeepShown;
    this.upkeepAlertAt = now + 1000;
    const before = this.upkeepShown;
    this.upkeepShown = this.upkeepSpot = null;
    if (this.stage) return null;
    const w = this.world;
    const c = CONFIG.upkeep;
    this.shutdowns = now < this.shutdownsUntil ? this.shutdowns.filter((s, i, all) => s.building.unpaid && w.buildings.includes(s.building) && all.findIndex((x) => x.building === s.building) === i) : [];
    const off = this.shutdowns;
    if (off.length) {
      this.upkeepSpot = off[0].building;
      const which = off.length === 1 ? t('alert.upkeep.offOne', { building: buildingName(off[0].building.type) }) : t('alert.upkeep.offMany', { count: off.length });
      this.upkeepShown = { title: t('alert.upkeep.short', { resources: anyOf([...new Set(off.map((s) => s.resource))]) }), text: which };
    } else {
      const next = nextShortage(w);
      if (!next || next.seconds > c.warnSeconds) return null;
      // (The newest building using it goes first.)
      const first = [...w.buildings].reverse().find((b) => upkeepOf(w, b)[next.resource]);
      if (!first) return null;
      this.upkeepSpot = first;
      const seconds = Math.max(5, Math.ceil(next.seconds / 5) * 5);
      this.upkeepShown = { title: t('alert.upkeep.runsOut', { resource: resourceName(next.resource), seconds }), text: t('alert.upkeep.first', { building: buildingName(first.type) }) };
      if (!before) this.log({ kind: 'runsOut', type: first.type, resource: next.resource, seconds });
    }
    if (!before) {
      this.pointAt('upkeep', this.upkeepSpot.tx, this.upkeepSpot.ty);
      if (now >= this.upkeepHeard + c.soundEvery * 1000) {
        this.upkeepHeard = now;
        this.sounds.play('sfx.weather');
      }
    }
    return this.upkeepShown;
  }

  /** What the popup about storage is saying, and until when (performance.now()). `at`: the building it's about. */
  private storage: { key: string; what: StorageUse; type: BuildingType; costs: Amounts; at: Building | null; until: number } | null = null;
  /** When each of these was last mentioned (performance.now()). */
  private storageTold = new Map<string, number>();
  private storageAt = 0;

  /** Says that something takes more than the station can store, unless it was said a short while ago (CONFIG.ui.storageAlert). `costs`: only what doesn't fit. */
  private storageShort(what: StorageUse, type: BuildingType, costs: Amounts, at: Building | null) {
    const { seconds, remindSeconds } = CONFIG.ui.storageAlert;
    const now = performance.now();
    const key = `${what} ${type} ${Object.keys(costs).join()}`;
    if (now < (this.storageTold.get(key) ?? -Infinity) + remindSeconds * 1000) return;
    this.storageTold.set(key, now);
    this.storage = { key, what, type, costs, at, until: now + seconds * 1000 };
  }

  /** The player wants something whose price can't be stored: says so. */
  private priceTooBig(what: 'build' | 'upgrade', type: BuildingType, cost: Amounts, at: Building | null = null) {
    const caps = capsOf(this.world);
    const big = RESOURCES.filter((r) => (cost[r] ?? 0) > caps[r] && this.world.resources[r] < cost[r]!);
    if (big.length) this.storageShort(what, type, Object.fromEntries(big.map((r) => [r, cost[r]])), at);
  }

  /** The popup about storage. Once a second it looks for a Siphon or the laser that can't fire for want of it. */
  private storageAlert(): Hud['storageAlert'] {
    const now = performance.now();
    if (this.stage) return null;
    if (this.storage && now >= this.storage.until) this.storage = null;
    if (!this.storage && now >= this.storageAt) {
      this.storageAt = now + 1000;
      const w = this.world;
      const siphon = w.buildings.find((b) => !b.paused && working(b) && !underOrbiter(w, b) && shotTooBig(w, b).length);
      const command = commandOf(w);
      if (siphon) this.storageShort('shot', siphon.type, Object.fromEntries(shotTooBig(w, siphon).map((r) => [r, shotUses(w, siphon)![r]])), siphon);
      else if (command && !command.laserOff && fitted(w, 'laser') && shotEnergy(w) > capsOf(w).energy) this.storageShort('laser', command.type, { energy: shotEnergy(w) }, command);
    }
    const s = this.storage;
    return s && { what: s.what, type: s.type, costs: RESOURCES.filter((r) => s.costs[r]).map((r) => ({ resource: r, icon: this.fileFor(RESOURCE_ICONS[r]), amount: figure(s.costs[r]!) })) };
  }

  /** The coming day, for the warnings before building or upgrading (worked out at most once a second). */
  private comingDay() {
    const now = performance.now();
    if (!this.day || now >= this.day.until || this.day.version !== this.world.version || this.day.world !== this.world)
      this.day = { until: now + 1000, version: this.world.version, world: this.world, flow: dayAhead(this.world, true) };
    return this.day.flow;
  }
  private day: { until: number; version: number; world: World; flow: ReturnType<typeof dayAhead> } | null = null;

  /** A warning with where its spot is just now. */
  private pointing<A extends object>(alert: A | null, spot: { tx: number; ty: number } | null) {
    return alert && { ...alert, ...(spot && { toward: this.toward(spot) }) };
  }

  /** How close to a building slime is reported (tiles). */
  private alertRange() {
    return CONFIG.slime.alert.range + (fitted(this.world, 'survey') ? CONFIG.orbiter.surveyAlert : 0);
  }

  /** Points an arrow at a warning's tile for a while (again, if there's one already). */
  private pointAt(key: string, tx: number, ty: number) {
    this.alertSpots.set(key, { tx, ty, until: performance.now() + CONFIG.ui.alertArrows.seconds * 1000 });
  }

  /** The arrows toward warnings' spots that are off screen (none on the globe). */
  private alertArrows(): Hud['alertArrows'] {
    const { fadeSeconds, inset } = CONFIG.ui.alertArrows;
    const now = performance.now();
    const list: Hud['alertArrows'] = [];
    for (const [key, s] of this.alertSpots) {
      if (now > s.until + fadeSeconds * 1000) this.alertSpots.delete(key);
      else if (!this.globe && !this.animating && !this.stage) {
        const at = this.edgeToward(s.tx, s.ty, inset, inset);
        if (at) list.push({ key, x: at.x, y: at.y, angle: at.angle, fading: now > s.until });
      }
    }
    return list;
  }

  /**
   * Where the arrow to the Command Center goes (CSS pixels, at the screen edge in its direction),
   * which way it points (degrees), and how many tiles away it is from the middle of the view.
   * Null while the Command Center is on screen, or gone.
   */
  private commandPointer(): Hud['commandPointer'] {
    if (this.globe || this.animating || this.stage) return null;
    const cc = this.world.buildings.find((b) => b.type === CONFIG.startBuilding);
    const at = cc && this.edgeToward(cc.tx, cc.ty, 56, 64);
    if (!at) return null;
    const ts = CONFIG.map.tileSize;
    return { ...at, tiles: Math.round(distance(this.camX / ts, this.camY / ts, cc.tx + 0.5, cc.ty + 0.5, MAP_PX_W / ts)) };
  }

  /** Where the line from the middle of the screen toward a tile meets a frame this far inside the edges (CSS pixels), and which way it goes (degrees). Null when the tile is on screen. */
  private edgeToward(tx: number, ty: number, insetX: number, insetY: number) {
    const ts = CONFIG.map.tileSize;
    // The short way round (the map wraps).
    const k = this.worldPerCssPixel();
    const sx = deltaX(this.camX, (tx + 0.5) * ts, MAP_PX_W) / k;
    const sy = ((ty + 0.5) * ts - this.camY) / k;
    const rect = this.canvas.getBoundingClientRect();
    const halfW = rect.width / 2;
    const halfH = rect.height / 2;
    const size = ts / 2 / k;
    if (Math.abs(sx) < halfW - size && Math.abs(sy) < halfH - size - (sy < 0 ? this.topBar : 0)) return null;
    const edgeX = Math.max(10, halfW - insetX);
    const edgeY = Math.max(10, halfH - insetY - (sy < 0 ? this.topBar : 0));
    const t = Math.min(edgeX / Math.max(1e-6, Math.abs(sx)), edgeY / Math.max(1e-6, Math.abs(sy)));
    return {
      x: Math.round(halfW + sx * t),
      y: Math.round(halfH + sy * t),
      angle: Math.round((Math.atan2(sy, sx) * 180) / Math.PI),
    };
  }

  /** Game pixels per CSS pixel at the current zoom. */
  private worldPerCssPixel() {
    const rect = this.canvas.getBoundingClientRect();
    return this.canvas.width / Math.max(1, rect.width) / this.renderer.scales.screen;
  }

  /** The game-pixel position at a point on the canvas (CSS pixels; by default where the mouse is). */
  private mouseWorld(cssX = this.input.mouseX, cssY = this.input.mouseY) {
    const rect = this.canvas.getBoundingClientRect();
    const k = this.worldPerCssPixel();
    return { x: this.camX + (cssX - rect.width / 2) * k, y: this.camY + (cssY - rect.height / 2) * k };
  }

  /** The tile under the mouse (or a building being dragged from the build bar), or null when it's off the map or over a menu. */
  private hoveredTile() {
    if (this.globe || this.animating) return null;
    if (this.carried) return this.carried.at && this.tileAt(this.carried.at.x, this.carried.at.y);
    // Touch screens have no hover: a finger only touches the map to tap or drag.
    if (!this.mouseOnMap || this.pointerType !== 'mouse') return null;
    return this.tileAt(this.input.mouseX, this.input.mouseY);
  }

  /** The temperature readout, worked out again only every CONFIG.ui.temperature.seconds. */
  private temperatureReading() {
    const c = CONFIG.ui.temperature;
    const now = performance.now();
    if (this.temperature && now - this.temperatureAt < c.seconds * 1000) return this.temperature;
    this.temperatureAt = now;
    this.temperature = { planet: averageTemperature(), icon: this.fileFor(TEMPERATURE_ICON), thermal: thermalOn() };
    // Thermal View's picture, made again at the same time.
    refreshThermal();
    return this.temperature;
  }

  /** The average temperature of the tiles around the mouse (null: it isn't over the planet). For the label beside the cursor in Thermal View. */
  localTemperature(): number | null {
    const tile = this.pointerTile();
    return tile ? temperatureAround(tile.tx, tile.ty, CONFIG.ui.temperature.around) : null;
  }

  /** The interface is hidden to admire the globe: dragging still turns it, but a click doesn't zoom in on the planet. */
  viewOnly = false;
  /** How much of the ship shows (0 to 1): it's hidden with the interface. */
  private shipShown = 1;

  /** Options → Sound. */
  setSound(kind: SoundKind, change: Partial<SoundLevel>) {
    this.sounds.setLevel(kind, change);
    this.hudAt = 0;
  }
  /** Plays a sound effect, to hear how loud they are now. */
  trySound() {
    this.sounds.play('sfx.upgrade');
  }

  /** Clicking the temperature readout: Thermal View on or off (thermal.ts). */
  toggleThermal() {
    setThermal(!thermalOn());
    // (Worked out again straight away, with the picture.)
    this.temperature = null;
    this.redraw.ask();
  }
  private temperature: Hud['temperature'] | null = null;
  private temperatureAt = 0;

  /** The tile under the mouse, on the map or on the globe (null: off the planet, over a menu, or a touch screen). */
  private pointerTile() {
    if (this.animating || !this.mouseOnMap || this.pointerType !== 'mouse') return null;
    if (!this.globe) return this.tileAt(this.input.mouseX, this.input.mouseY);
    const k = this.framePerCss();
    const { fw, fh } = this.frameSize();
    return globeTileAt(this.input.mouseX * k, this.input.mouseY * k, fw, fh, this.camX, this.globeTilt);
  }

  /** The tile at a point on the canvas (CSS pixels), or null when that's off the map. */
  private tileAt(cssX: number, cssY: number) {
    const m = this.mouseWorld(cssX, cssY);
    // Past the left or right edge is the other side of the map (it wraps).
    const tx = wrapX(Math.floor(m.x / CONFIG.map.tileSize));
    const ty = Math.floor(m.y / CONFIG.map.tileSize);
    return ty >= 0 && ty < MAP_H ? { tx, ty } : null;
  }

  // ---------- Drawing and the on-screen text ----------

  private render(frameDt: number) {
    if (this.welcome) {
      // (The planet appears in far orbit.)
      setGlobeSize(CONFIG.globe.far.scale, false);
      this.renderer.farFrame = CONFIG.globe.frameScale;
      getGlobeReady(this.assets, this.world, this.renderer.frameSize, this.camX, this.globeTilt, CONFIG.globe.readyMs);
      return this.updateHud(null);
    }
    // (The status card is being drawn: the last frame stays on screen for that moment.)
    if (this.posing) return;
    if (this.held) return this.renderHeld(this.held);
    this.drawFrame(frameDt);
  }

  private drawFrame(frameDt: number) {
    freeIdle(CONFIG.memory.idleSeconds);
    const w = this.world;
    this.animate(frameDt);
    // The planet's turning, as a running total.
    const noon = noonX(w.dayPhase);
    if (this.lastNoon === null) this.noonTurn = noon;
    else {
      const turned = deltaX(this.lastNoon, noon, MAP_W);
      this.noonTurn += turned;
      // Camera still in space: it turns back by as much as the planet turned, so the sun and
      // sky stay put and the planet spins under them.
      if (this.globe && this.globeCamera === 'space' && !this.flying) this.camX = wrapX(this.camX + turned * CONFIG.map.tileSize, MAP_PX_W);
    }
    this.lastNoon = noon;
    const morph = this.morphView();
    this.renderer.camX = morph ? morph.camX : this.camX;
    this.turnX += deltaX(this.shownX, this.renderer.camX, MAP_PX_W);
    this.shownX = this.renderer.camX;
    if (morph) morph.sky = this.skyAngles();
    this.renderer.camY = this.camY;
    const hover = this.press?.dragging && !this.carried ? null : this.hoveredTile();
    const pointer: Pointer = {
      hover,
      placing: this.placing,
      placeOk: !!hover && !!this.placing && canPlace(w, this.placing, hover.tx, hover.ty) && canAfford(w, buildCost(w, this.placing)),
      selected: this.selected,
      selectedSalvage: this.selectedSalvage,
    };
    // Only draw when something on screen has changed (an idle field station is mostly still).
    if (this.redraw.needed(this.frameSignature(pointer))) {
      const globe = this.globe && !morph ? { camX: this.camX, tilt: this.globeTilt, sky: this.skyAngles(), ship: this.shipView() } : null;
      // The globe view is drawn on a smaller frame, then enlarged (globe.frameScale).
      this.renderer.farFrame = globe ? CONFIG.globe.frameScale : 1;
      this.redraw.drawn(drawWorld(this.renderer, this.assets, w, pointer, frameDt, globe, morph ?? undefined).unfinished);
    }
    this.updateHud(hover);
  }

  /**
   * Everything a frame's picture depends on, in one string. The same string as last frame
   * means the picture would be the same, so it isn't drawn again. Null: something moves all the time.
   */
  private frameSignature(p: Pointer): string | null {
    const w = this.world;
    const r = this.renderer;
    if (this.animating || this.fly || this.drop) return null;
    if (this.globe) return ['globe', this.canvas.width, this.canvas.height, r.settled ? '' : Math.random(), globeSignature(w, this.camX, this.globeTilt)].join('|');
    let tick = 0;
    let fps = w.vents.length ? this.assets.get('slime.vent').fps : 0;
    let moving = 0;
    let modes = '';
    for (const b of w.buildings) {
      const def = defOf(b.type);
      // The Salvagers' lights.
      if (def.modeSprites) modes += modeLights(w, b)?.[0] ?? '-';
      const sprite = this.assets.get(def.sprite);
      if (isAnimated(sprite)) fps = Math.max(fps, sprite.fps);
      // Construction pies and health bars: change in small steps.
      if (b.buildLeft > 0) moving += Math.floor((b.buildLeft / def.buildTime) * 120);
      // Slime creeping over it: a step at a time.
      moving += overgrowthStep(b) * 1009;
      const fullHp = maxHp(w, b);
      if (b.status === 'ok' && b.hp < fullHp) moving += Math.floor((b.hp / fullHp) * 100) * 7;
    }
    if (p.placing) fps = Math.max(fps, isAnimated(this.assets.get(defOf(p.placing).sprite)) ? this.assets.get(defOf(p.placing).sprite).fps : 0);
    if (fps) tick = Math.floor(w.time * fps);
    return [
      this.camX,
      this.camY,
      r.settled ? r.worldScale : Math.random(),
      this.canvas.width,
      this.canvas.height,
      p.hover ? `${p.hover.tx},${p.hover.ty}` : '',
      p.placing,
      p.placeOk,
      p.selected ? w.buildings.indexOf(p.selected) : -1,
      p.selectedSalvage ? w.salvage.indexOf(p.selectedSalvage) : -1,
      // (The metal bars over wrecks and ruins go down as they're stripped.)
      w.cache.salvaging.size ? Math.floor(w.salvage.reduce((n, s) => n + s.metal, 0) / 5) : 0,
      w.version,
      w.buildings.length,
      nightSignature(r, w),
      sunlightSignature(r, w, buildingsOnScreen(r, w), this.assets),
      waterSignature(w),
      glitterSignature(w),
      // (Close up only.)
      farSlimeShown(r) > 0 ? '' : `${slimeSpillSignature(w)},${slimeSurgeSignature(CONFIG.map.tileSize * r.worldScale)}`,
      steamSignature(w),
      rainSignature(w),
      hazeSignature(w),
      droneSignature(w),
      laserSignature(w),
      siphonSignature(w),
      // (The labs' progress lines, 7 pixels each: they fill a pixel halfway through each seventh.)
      w.research.map((p) => `${p.line}:${Math.floor(projectProgress(p) * 14)}`).join(),
      wireSignature(),
      thermalStamp(),
      tick,
      moving,
      modes,
    ].join('|');
  }

  /** The on-screen panels: worked out about 10 times a second, or straight away after a button or a camera move. */
  private updateHud(hover: { tx: number; ty: number } | null) {
    const w = this.world;
    const now = performance.now();
    const state = [this.camX, this.camY, this.zoomIndex, this.fly ? this.flyZoom : 0, this.far, this.animating, this.stage, this.landed, this.placing, this.shownTab(), this.selected && w.buildings.indexOf(this.selected), this.selectedSalvage && w.salvage.indexOf(this.selectedSalvage), this.labOpen, this.room, this.expeditionLogOpen, w.version, hover?.tx, hover?.ty].join('|');
    if (now - this.hudAt < 100 && state === this.hudState) return;
    this.hudAt = now;
    this.hudState = state;

    const rates = productionRates(w);
    const caps = capsOf(w);
    this.updateShown();
    const price = (cost: Amounts): PriceLine[] =>
      RESOURCES.filter((r) => cost[r]).map((r) => ({
        resource: r,
        amount: cost[r]!,
        enough: this.shown.amount[r] >= cost[r]!,
        // (Not when there's enough anyway: a stopped depot lowers the cap, but what's stored stays.)
        overCap: cost[r]! > caps[r] && this.shown.amount[r] < cost[r]!,
        icon: this.fileFor(RESOURCE_ICONS[r]),
      }));
    const list = (a: Amounts) => RESOURCES.filter((r) => a[r]).map((r) => ({ resource: r, amount: Math.round(a[r]!) }));
    // (Rates are worked out per second; the screen shows them per income cycle, as whole numbers.)
    const cycle = cycleSeconds();
    const perCycle = (a: Amounts) => list(Object.fromEntries(RESOURCES.filter((r) => a[r]).map((r) => [r, a[r]! * cycle])));
    const s = this.selected;
    const up = s && upgradeCost(w, s);
    const hud: Hud = {
      // Rounded, so React only redraws when a shown number changes.
      resources: RESOURCES.map((r) => {
        const cycle = cycleSeconds();
        return {
          id: r,
          name: resourceName(r),
          icon: this.fileFor(RESOURCE_ICONS[r]),
          amount: Math.floor(this.shown.amount[r]),
          perCycle: Math.round(rates[r] * cycle),
          cycle,
          cap: caps[r],
        };
      }),
      incomePips: this.incomePips(),
      buildTab: this.shownTab(),
      restoring: RESTORING.some((type) => unlocked(w, type)),
      // (Buildings that need research show once it's done.)
      build: this.shownBuildList().flatMap((type, n) => {
        if (!unlocked(w, type)) return [];
        const cost = buildCost(w, type);
        return {
          type,
          name: buildingName(type),
          icon: this.fileFor(defOf(type).sprite),
          key: n + 1,
          price: price(cost),
          affordable: this.affords(cost),
          active: this.placing === type,
          limitReached: atLimit(w, type),
          most: mostOf(w, type),
          short: this.shortLines(cost, rates, caps),
          saved: savedShare(cost, this.shown.amount),
          hint: buildHint(w, type),
          upkeep: this.upkeepLines(defOf(type).upkeep ?? {}),
          shortage: this.stage || this.globe || atLimit(w, type) ? null : shortageLine(shortageIfBuilt(w, this.comingDay(), type, cost)),
        };
      }),
      selected: s && {
        key: `${s.tx},${s.ty}`,
        name: buildingName(s.type),
        isLab: s.type === 'lab',
        shot: shotView(w, s, (r) => this.fileFor(RESOURCE_ICONS[r])),
        isCommand: s.type === CONFIG.startBuilding,
        console: s.type === CONFIG.startBuilding ? { version: this.logVersion, icon: this.fileFor(defOf(s.type).sprite), stripes: this.fileFor('ui.crt-mask'), settings: this.fileFor('ui.settings') } : null,
        resonance: s.type === CONFIG.startBuilding ? this.resonanceReading() : null,
        laser: s.type === CONFIG.startBuilding && fitted(w, 'laser') ? { on: !s.laserOff, needs: shotEnergy(w) > capsOf(w).energy ? { icon: this.fileFor(RESOURCE_ICONS.energy), energy: shotEnergy(w) } : null } : null,
        tier: s.tier,
        maxTier: Math.max(s.tier, mostTiers(s.type)),
        nextTier: s.tier < mostTiers(s.type) && !up ? nextTierLine(w) : null,
        hp: Math.ceil(s.hp),
        maxHp: Math.ceil(maxHp(w, s)),
        status: s.status,
        statusLeft: Math.ceil(s.statusLeft),
        buildLeft: Math.ceil(s.buildLeft),
        output: perCycle(outputOf(w, s)),
        cycle,
        stores: list(storageOf(w, s)),
        terrain: [...terrainEffect(w, s.type, s.tx, s.ty).notes.map(groundNote), ...recoveryNote(w, s.type), ...chipNotes(w, s), ...(isIdle(s) ? [t('card.idle')] : [])],
        upkeep: this.upkeepLines(upkeepOf(w, s, true), cycle),
        unpaid: s.unpaid,
        cutOff: s.cutOff === undefined ? null : Math.ceil(s.cutOff),
        decays: fitted(w, 'standby', 1) > 0,
        climate: climateView(w, s),
        restores: restoringView(w, s),
        defend: this.defendView(s),
        weather: s.buildLeft > 0 || s.status !== 'ok' ? '' : harmTo(s) || (defOf(s.type).rainBonus && rainingOn(w, s) ? 'rain' : ''),
        salvaging: !droneCount(w, s.type) || defending(w, s)
          ? ''
          : w.cache.salvaging.get(s)
            ? t('card.stripping', { wreck: salvageName(w.cache.salvaging.get(s)!), metal: Math.round(salvageRate(w, s, w.cache.salvaging.get(s)!) * cycle) })
            : working(s) && w.cache.salvageFull
              ? t('card.storageFull')
              : working(s)
              ? t('card.noWrecks', { tiles: Math.floor(droneRange(w, s)) })
              : '',
        upgrade: up
          ? { price: price(up), affordable: this.affords(up), short: this.shortLines(up, rates, caps), changes: upgradeChanges(w, s, cycle, (r) => this.fileFor(RESOURCE_ICONS[r])), shortage: shortageLine(shortageIfUpgraded(w, this.comingDay(), s, up)) }
          : null,
      },
      salvage: this.selectedSalvage && {
        key: `wreck ${this.selectedSalvage.tx},${this.selectedSalvage.ty}`,
        name: salvageName(this.selectedSalvage),
        metal: Math.ceil(this.selectedSalvage.metal),
        full: this.selectedSalvage.full,
        salvagers: [...w.cache.salvaging].filter(([b, x]) => x === this.selectedSalvage && b.type !== CONFIG.startBuilding).length,
        command: [...w.cache.salvaging].some(([b, x]) => x === this.selectedSalvage && b.type === CONFIG.startBuilding),
        recycles: this.recycles(this.selectedSalvage),
      },
      hoverSlime: !!hover && !!w.slime[tileIndex(hover.tx, hover.ty)] && !buildingAt(w, hover.tx, hover.ty),
      placeTerrain:
        hover && this.placing && (defOf(this.placing).terrain || defOf(this.placing).climate || defOf(this.placing).draws)
          ? { name: buildingName(this.placing), notes: defOf(this.placing).climate ? [climateNote(this.placing, hover)] : defOf(this.placing).draws ? [siphonNote({ type: this.placing, ...hover })] : terrainEffect(w, this.placing, hover.tx, hover.ty).notes.map(groundNote) }
          : null,
      placeWarning: hover && this.placing ? placeProblem(w, this.placing, hover.tx, hover.ty) : null,
      placeShort: hover && this.placing ? this.placeShort(hover, rates, caps) : null,
      slimeAlert: this.slimeAlert(),
      announcements: this.announcements(),
      solarAlert: this.solarAlert(),
      weatherAlert: this.pointing(this.weatherAlert(), this.weatherSpot),
      upkeepAlert: this.pointing(this.upkeepAlert(), this.upkeepSpot),
      storageAlert: this.pointing(this.storageAlert(), this.storage?.at ?? null),
      commandPointer: this.commandPointer(),
      alertArrows: this.alertArrows(),
      commandIcon: this.commandIcon(),
      zoom: this.zoomHud(),
      orbit: this.orbitHud(),
      landing: this.landingHud(),
      orbiter: this.orbiterHud(),
      globeCamera: this.globe
        ? { mode: this.globeCamera, icons: { station: this.fileFor('icon.camera.geostationary'), space: this.fileFor('icon.camera.orbit') } }
        : null,
      boot: this.globe && revealPlaying(),
      welcome: this.welcome && { first: this.welcome.first, base: !this.stage, time: Math.round(this.localTime * 1000) / 1000 },
      protocol: this.protocolView(),
      temperature: this.temperatureReading(),
      recovery: {
        index: tenths(recoveryIndex(w) * 100),
        icon: this.fileFor(RECOVERY_ICON),
        parts: RECOVERY_PARTS.map((part) => ({ part, share: tenths(recoveryOf(w, part) * 100) })),
        advice: adviceOn(w),
      },
      spin: this.spinReading(),
      clock: this.clockReading(),
      lab: this.labHud(price),
      room: this.room,
      chips: this.chipsHud(),
      save: {
        savedAgo: this.lastSavedAt === null ? null : Math.max(0, Math.floor((Date.now() - this.lastSavedAt) / 1000)),
        failed: this.saveFailed,
        notice: this.saveNotice,
        backups: this.backups,
      },
      expeditionLog: { open: this.expeditionLogOpen, expeditions: this.expeditionLogOpen ? this.expeditions : [], justEnded: this.justEnded },
      sound: { effects: { ...this.sounds.levels.effects }, music: { ...this.sounds.levels.music } },
      fastForward: this.fastForward,
      problems: [...this.assets.problems, ...this.sounds.problems],
    };
    // Only tell React when something it shows has changed.
    const key = JSON.stringify(hud);
    if (key !== this.lastHud) this.onHud(hud);
    this.lastHud = key;
  }

  /** The web address of a sprite's picture (for the on-screen panels), by manifest name. */
  private fileFor(sprite: string): string {
    const file = this.assets.fileOf(sprite);
    return file ? ASSET_ROOT + file : '';
  }

  /** A chip's picture, from the chosen set (or another, to show it in Options). */
  chipPicture(kind: ChipKind, set = this.chipPictures): string {
    return this.fileFor(`chip.${set}.${kind}`);
  }

  /** Whether the player has seen cut-off slime wither (for the tips). */
  get sawWither() {
    return this.world.orbiter.sawWither;
  }

  setChipPictures(set: ChipPictures) {
    this.chipPictures = set;
    saveSetting('chipPictures', set);
    this.hudAt = 0;
  }

  /** Upkeep per income cycle, as icons and amounts (`k`: seconds, when `up` is per second). */
  private upkeepLines(up: Amounts, k = 1): UpkeepLine[] {
    const caps = capsOf(this.world);
    return RESOURCES.filter((r) => up[r]).map((r) => ({ resource: r, icon: this.fileFor(RESOURCE_ICONS[r]), amount: tenths(up[r]! * k), overCap: up[r]! * k > caps[r] }));
  }

  /** What the Command Center has to say about a stalemate (stalemate.ts), in words. */
  private protocolView(): Hud['protocol'] {
    const w = this.world;
    const waiting = this.stage === 'waiting';
    // (A new player's first landing has a welcome of its own.)
    if (this.stage && (!waiting || w.expeditionCount === 1)) return null;
    const stage = goalStage(w);
    const isStep = (g: Goal): g is ProtocolStep => (PROTOCOL_STEPS as Goal[]).includes(g);
    return {
      stage,
      // (The assessment isn't a line of its own: its scans are.)
      goals: GOAL_STAGES[stage].filter((g) => g !== 'assess').map((id: Goal) => ({
        id,
        done: goalDone(w, id),
        count: isStep(id) ? stepCount(w, id) : 0,
        most: isStep(id) ? CONFIG.protocol.steps[id] : 1,
        share: id in CONFIG.protocol.marks ? Math.floor(lowestPart(w) * 100) : null,
      })),
      scans: SCANS.map((id) => ({ id, share: scanShare(w, id) })),
      advice: waiting ? null : this.adviceView(),
      discoveries: DISCOVERIES.filter((d) => discovered(w, d)),
      telemetry: waiting ? w.orbiter.telemetry : 0,
    };
  }

  private adviceView(): Advice | null {
    const w = this.world;
    const { advice } = w.stats;
    if (advice === ADVICE.observed) return { ends: false, title: t('notice.wither.title'), lines: [t('advice.observed', { share: Math.round(shotShare(w) * 100) }), t('advice.wayOut')] };
    if (advice !== ADVICE.recommended) return null;
    const foe = t('foe.slime');
    // (Another thought each expedition.)
    const thoughts = [() => t('advice.stubborn', { foe }), () => t('advice.farAway'), () => t('advice.data'), () => t('advice.learned')];
    const thought = thoughts[(w.orbiter.expeditions + w.expeditionCount - 1) % thoughts.length]();
    return { ends: true, title: t('notice.stalemate.title'), lines: [t('advice.stalemate', { foe }), t('advice.ending', { telemetry: awardFor(w).total, ready: w.rack.filter((p) => p >= 1).length }), t('advice.allocate'), thought] };
  }

  private defendView(b: Building): NonNullable<Hud['selected']>['defend'] {
    const w = this.world;
    if (!canDefend(w, b.type)) return null;
    if (!defending(w, b)) return { on: false, does: '' };
    const energy = droneEnergy(w);
    if (working(b) && w.resources.energy < energy) return { on: true, does: t('card.defend.noEnergy', { energy: price(energy) }) };
    if (working(b) && w.cache.defending.get(b)?.any === false) return { on: true, does: t('card.defend.waiting', { tiles: Math.floor(droneRange(w, b)) }) };
    return { on: true, does: t('card.defend.does', { shots: droneShots(w, b.type), energy: price(energy) }) };
  }

  private labHud(price: (cost: Amounts) => PriceLine[]): LabHud {
    const w = this.world;
    const icon = (kind: ChipKind) => this.chipPicture(kind);
    const working = workingLabs(w).length;
    const techIcon = (kind: TechKind) => this.fileFor(techDef(kind).sprite);
    return {
      open: this.labOpen,
      labs: w.buildings.filter((b) => b.type === 'lab').length,
      works: working,
      stopped: working ? null : whyLabsStopped(w),
      free: labFree(w),
      research: w.research.map((p, i) => ({
        kind: p.kind,
        icon: isTech(p.kind) ? techIcon(p.kind) : icon(p.kind),
        left: Math.ceil(p.left),
        total: researchTime(p.kind),
        line: p.line,
        waits: i >= working,
      })),
      // (Not done or under way yet, and any it needs done first.)
      techs: TECH_KINDS.filter((kind) => !techDef(kind).later && !w.techs.includes(kind) && !w.research.some((p) => p.kind === kind) && (!techDef(kind).needs || w.techs.includes(techDef(kind).needs!))).map((kind) => {
        const def = techDef(kind);
        return { kind, icon: techIcon(kind), time: def.researchTime, price: price(def.researchCost), affordable: this.affords(def.researchCost) };
      }),
      learned: [
        ...[...w.techs].reverse().map((kind) => ({ kind, icon: techIcon(kind), strength: 0 })),
        ...CHIP_KINDS.filter((kind) => enoughOf(w, kind) && w.researched[kind] > 0 && !w.research.some((p) => p.kind === kind)).map((kind) => ({ kind, icon: icon(kind), strength: chipDef(kind).strength })),
      ],
      options: CHIP_KINDS.filter((kind) => !enoughOf(w, kind)).map((kind) => {
        const cost = researchCost(w, kind);
        const def = chipDef(kind);
        return { kind, icon: icon(kind), strength: def.strength, time: def.researchTime, price: price(cost), affordable: this.affords(cost), needs: chipNeeds(w, kind) };
      }),
    };
  }

  /** (In whole percents, so the screen isn't told of every tiny change.) */
  private chipTotalsOf(type: BuildingType): ChipTotals {
    const totals = chipTotals(this.world, type);
    for (const k of CHIP_TOTALS) totals[k] = Math.round(totals[k] * 100) / 100;
    return totals;
  }

  private chipsHud(): ChipsHud {
    const w = this.world;
    const view = (c: Chip, fitted = false): ChipView => ({ id: c.id, kind: c.kind, icon: this.chipPicture(c.kind), strength: c.strength, ...(fitted && { learned: wholePct(c.learned ?? 0) }), charge: fitted && this.room ? clockStep(chipCharge(c)) : null });
    return {
      at: this.chipsAt,
      store: w.chips.map((c) => view(c)),
      slots: CHIP_TYPES.map((type) => ({
        type,
        icon: this.fileFor(defOf(type).sprite),
        totals: this.chipTotalsOf(type),
        slots: Array.from({ length: CONFIG.chipSlots.shown }, (_, i) => {
          const c = w.sockets[type]?.[i];
          const chip = c ? view(c, true) : null;
          const locked = slotLock(w, type, i);
          // (made: short, so the screen isn't told of every tiny change.)
          return { chip, locked, made: locked === 'made' ? fmt(w.madeBy[type] ?? 0) : '', progress: locked && this.room ? clockStep(slotProgress(w, type, i)) : 0 };
        }),
      })),
    };
  }

  destroy() {
    this.save();
    this.stopLoop();
    this.input.destroy();
    this.cleanup.forEach((fn) => fn());
    window.removeEventListener('resize', this.onResize);
  }
}

/** How chips that depend on the building change its output, in words (for its panel). */
function chipNotes(w: World, b: World['buildings'][number]): string[] {
  const notes: string[] = [];
  const cluster = chipSum(w, b.type, 'cluster');
  if (cluster) {
    const n = clusterOf(w, b);
    notes.push(t('chips.clusterNote', { share: cluster * n, count: n }));
  }
  const learning = chipsOf(w, b.type, 'learning');
  if (learning.length) notes.push(t('chips.learningNote', { share: learning.reduce((sum, c) => sum + wholePct(c.learned ?? 0), 0), upkeep: wholePct(learningUpkeep(w, b.type)) }));
  for (const kind of WEATHER_CHIPS) {
    const share = weatherBonus(w, b, kind);
    if (share) notes.push(t(`chips.${kind}Note`, { share }));
  }
  return notes;
}

/** Smooth start and end: 0 -> 1 as t goes 0 -> 1. */
function ease(t: number) {
  return t * t * (3 - 2 * t);
}

/** A clock's share (0 to 1) in steps of a second on a minute's clock, so the screen isn't told of every tiny change. Any progress at all shows. */
function clockStep<T extends number | null>(share: T): T {
  return (share === null ? share : Math.min(1, share > 0 && share < 1 / 60 ? 1 / 60 : Math.floor(share * 60 + 1e-6) / 60)) as T;
}

/** What a Learning chip has learned (a share), in whole percents: it goes up as its clock comes round. */
const wholePct = (share: number) => Math.floor(share * 100 + 1e-6) / 100;

const hundredths = (n: number) => Math.round(n * 100) / 100;

/** To one decimal place at most (upkeep is small: 1.3 mustn't show as 1). */
const tenths = (n: number) => Math.round(n * 10) / 10;

/** How much a building adds to the storage limits while it works, with storage research. */
function storageOf(w: World, b: Building): Amounts {
  const bonus = storageBonus(w);
  const s = storedBy({ ...b, buildLeft: 0, status: 'ok', unpaid: false });
  return Object.fromEntries(Object.entries(s).map(([r, v]) => [r, v * bonus]));
}

/** One resource a building uses up, per income cycle. */
/** A resource there isn't enough of. seconds: until income covers it (null: never at this income); overCap: it needs more storage first. */
export interface ShortLine {
  resource: Resource;
  icon: string;
  have: number;
  need: number;
  seconds: number | null;
  overCap: boolean;
}

/** How much of a price there is, all its resources together, in whole percent. */
function savedShare(cost: Amounts, have: Record<Resource, number>): number {
  let all = 0;
  let there = 0;
  for (const r of RESOURCES) {
    const n = cost[r] ?? 0;
    all += n;
    there += Math.min(n, Math.max(0, have[r]));
  }
  return all > 0 ? Math.floor((there / all) * 100) : 100;
}

/** A resource that would run out, for the warnings (rounded, so it changes less often). */
export interface ShortageLine {
  resource: Resource;
  seconds: number;
  /** How it would change per income cycle now (above 0: it's the night that uses it up). */
  perCycle: number;
}

function shortageLine(s: Shortage | null): ShortageLine | null {
  if (!s) return null;
  const to = s.seconds > 60 ? 60 : 10;
  return { resource: s.resource, seconds: Math.max(to, Math.round(s.seconds / to) * to), perCycle: Math.round(s.rate * cycleSeconds()) };
}

export interface UpkeepLine {
  resource: Resource;
  icon: string;
  amount: number;
  /** More than the station can store. */
  overCap: boolean;
}

/** One thing an upgrade changes, as shown: only the difference. */
export interface UpgradeChange {
  /** What it adds to an income cycle, what more it uses up in one, or anything else. */
  kind: 'income' | 'upkeep' | 'other';
  /** The resource's picture (income and upkeep; '' for other things). */
  icon: string;
  name: string;
  /** Better for the player: +5.5. Worse (more upkeep): (5.5), like a loss in a ledger. */
  change: string;
  better: boolean;
}

/** What the temperature does to a building, for its card. (A Climate Regulator makes nothing the cold could slow down.) */
function harmTo(b: Building) {
  const harm = suffersAt(b, temperatureAt(b));
  return harm === 'cold' && defOf(b.type).climate ? '' : harm;
}

/** What a Climate Regulator would use at a spot, for the tip while it's being placed. */
function climateNote(type: BuildingType, at: { tx: number; ty: number }): string {
  return t('place.climate', { now: Math.round(climateOutside(at)), target: defOf(type).climate!.target, energy: plain(tenths(climateEnergy({ type, ...at, tier: 1 }))), seconds: cycleSeconds() });
}

/** How strong a Thermal Siphon would be at a spot, for the tip while it's being placed. */
function siphonNote(at: Pick<Building, 'type' | 'tx' | 'ty'>): string {
  const now = temperatureAt(at);
  return t('place.siphon', { now: Math.round(now), strength: percent(Math.round(warmth(now) * 100)) });
}

/** A Climate Regulator's setting, for its card (null: another kind of building). */
function climateView(w: World, b: Building) {
  const mode = climateMode(b);
  const next = nextClimate(w, b);
  if (!mode || !next) return null;
  const now = Math.round(climateOutside(b));
  const tiles = plain(climateRadius(b));
  const { hotFrom, coldBelow } = CONFIG.weather.harm;
  const does = climateRuns(b)
    ? t('card.climate.on', { tiles, target: defOf(b.type).climate!.target, now })
    : mode === 'auto' ? t('card.climate.standby', { tiles, hot: hotFrom, cold: coldBelow, now }) : t('card.climate.off', { now });
  return { mode, next, does };
}

/** How the planet's recovery changes what a building makes, for its card (nothing to say below 1%). */
function recoveryNote(w: World, type: BuildingType): string[] {
  const share = Math.floor(recoveryBonus(w, type) * 100);
  const part = defOf(type).recoveryBonus?.part;
  return share && (part === 'air' || part === 'soil' || part === 'water') ? [t(`recovery.bonus.${part}`, { share: percent(share) })] : [];
}

/** A share as a percentage with up to 2 decimals, and how recovered a part is, with 1. */
const smallShare = (share: number) => percent(plain(hundredths(share * 100)));
const recovered = (share: number) => percent(plain(tenths(share * 100)));

/** What a building that restores the planet does, for its card (null: another kind). */
function restoringView(w: World, b: Building): string[] | null {
  const def = defOf(b.type);
  const rest = resting(w, b) ? [t('card.resting')] : [];
  if (def.scrubs) return [t('card.scrubber.does', { share: smallShare(scrubs(b)) }), t('card.scrubber.limit', { now: recovered(recoveryOf(w, 'air')), limit: percent(Math.floor(airLimit(w) * 100)) }), ...rest];
  if (def.heals) return [t('card.soil.does', { share: smallShare(heals(b) * soilPace(w)) }), t('card.soil.now', { now: recovered(recoveryOf(w, 'soil')), slow: percent(Math.round((1 - soilPace(w)) * 100)) }), ...rest];
  if (def.draws) {
    const now = temperatureAt(b);
    return [
      t('card.siphon.does', { share: smallShare(draws(b)) }),
      ...(underOrbiter(w, b) ? [t('card.siphon.unsafe', { tiles: def.orbiterRadius ?? 0 })] : []),
      t('card.siphon.ground', { now: Math.round(now), strength: percent(Math.round(warmth(now) * 100)) }),
      t('card.siphon.limit', { now: recovered(recoveryOf(w, 'heat')), limit: percent(Math.floor(heatLimit(w) * 100)) }),
      ...rest,
    ];
  }
  if (!def.restores) return null;
  const lake = lakeBeside(w, b.tx, b.ty);
  if (lake < 0) return rest;
  const size = lakeSize(w, lake);
  const left = w.pollution.water[lake];
  const effort = lakeEffort(w, lake);
  return [
    t('card.lake.does', { tiles: figure(restores(b) * waterPace(w) * (size / waterWork(w, size))) }),
    t('card.lake.now', { tiles: figure(size), now: recovered(1 - left) }),
    ...(left > 0 && effort > 0 ? [t('card.lake.left', { spins: Math.ceil((left * waterWork(w, size)) / effort) })] : rest),
  ];
}

/** What opens the next tier: how far the planet has to recover. */
function nextTierLine(w: World): string | null {
  const next = nextTierLimit(w);
  // (Rounded down, so it never says the goal is reached before it is.)
  return next && t('card.nextTier', { tier: next.tier, percent: percent(Math.round(next.from * 100)), now: percent(plain(Math.floor(recoveryIndex(w) * 1000) / 10)) });
}

/** A Thermal Siphon's shots, for its card (null: another kind of building, or it can't fire where it is). */
/** The resources a shot takes more of than the station can store (and still leave what the rest needs). */
function shotTooBig(w: World, b: Building): Resource[] {
  const uses = shotUses(w, b);
  if (!uses) return [];
  const { leaves } = defOf(b.type).shot!;
  const caps = capsOf(w);
  return RESOURCES.filter((r) => (uses[r] ?? 0) > caps[r] * (1 - (leaves[r] ?? 0)));
}

function shotView(w: World, b: Building, iconOf: (r: Resource) => string): ShotView | null {
  const uses = shotUses(w, b);
  if (!uses || underOrbiter(w, b)) return null;
  const { every } = defOf(b.type).shot!;
  const big = shotTooBig(w, b);
  const costs = RESOURCES.filter((r) => uses[r]).map((r) => ({ resource: r, icon: iconOf(r), amount: figure(uses[r]!), tooMuch: big.includes(r) }));
  const build = big.length > 0;
  const paused = !!b.paused;
  if (resting(w, b) || !working(b)) return { costs, paused, build, waits: null, timer: null };
  const wait = b.wait ?? every;
  const { open, on, close } = CONFIG.siphonBeam.seconds;
  const beam = open + on + close;
  const firing = b.firedAt !== undefined && w.time - b.firedAt < beam;
  // (It fills from the end of one beam to the start of the next.)
  const span = b.firedAt === undefined ? every : every - beam;
  const share = firing ? 1 : Math.min(1, Math.max(0, (span - wait) / span));
  return { costs, paused, build, waits: wait <= 0 && !build && !paused ? shotLacks(w, b) : null, timer: { firing, share: Math.round(share * 200) / 200, seconds: Math.ceil(wait) } };
}

/** What the Command Center would do next to restore the planet, in words. */
function adviceOn(w: World): string {
  const kind = recoveryAdvice(w);
  const { biggest } = cleanLakes(w);
  const tiles = biggest < 0 ? '' : figure(lakeSize(w, biggest));
  return t('recovery.advice', { advice: t(`recovery.advice.${kind}`, { tiles, count: biggest < 0 ? '' : figure(restorersFor(w, biggest)) }) });
}

/** Everything the next tier changes about a building. When a tier gets a new effect in world.ts, add it here. */
function upgradeChanges(w: World, b: Building, cycle: number, iconOf: (r: Resource) => string): UpgradeChange[] {
  const next = { ...b, tier: b.tier + 1 };
  const def = defOf(b.type);
  const out: UpgradeChange[] = [];
  // (The difference is between the rounded numbers, so it fits those shown before and after.)
  const add = (name: string, before: number, after: number, round: (n: number) => number, show: (n: number) => string = figure, kind: UpgradeChange['kind'] = 'other', icon = '') => {
    const by = round(round(after) - round(before)) * (kind === 'upkeep' ? -1 : 1);
    if (by) out.push({ kind, icon, name, change: by > 0 ? `+${show(by)}` : `(${show(-by)})`, better: by > 0 });
  };
  const each = (name: (r: Resource) => string, before: Amounts, after: Amounts, k: number, round: (n: number) => number, kind: UpgradeChange['kind'] = 'other') => {
    for (const r of RESOURCES) add(name(r), (before[r] ?? 0) * k, (after[r] ?? 0) * k, round, figure, kind, kind === 'other' ? '' : iconOf(r));
  };
  each((r) => t(def.needsSun ? 'upgrade.madeInSun' : 'upgrade.made', { resource: resourceName(r), seconds: cycle }), outputOf(w, b, true), outputOf(w, next, true), cycle, Math.round, 'income');
  each((r) => t('upgrade.storage', { resource: resourceName(r) }), storageOf(w, b), storageOf(w, next), 1, Math.round);
  if (def.climate) add(t('upgrade.radius'), climateRadius(b), climateRadius(next), tenths, (n) => t('common.tiles', { number: figure(n) }));
  add(t('upgrade.scrubs'), (scrubs(b) + heals(b)) * 100, (scrubs(next) + heals(next)) * 100, hundredths, (n) => percent(plain(hundredths(n))));
  add(t('upgrade.draws'), draws(b) * 100, draws(next) * 100, hundredths, (n) => percent(plain(hundredths(n))));
  add(t('upgrade.restores'), restores(b), restores(next), tenths, (n) => t('common.tiles', { number: figure(n) }));
  add(t('upgrade.hp'), maxHp(w, b), maxHp(w, next), Math.ceil, String);
  // (The type's third chip slot opens at a certain tier: openChipSlots in world.ts.)
  if (w.sockets[b.type]?.length === 2 && next.tier >= CONFIG.chipSlots.tierFor3rd) add(t('chips.buildingSlots', { building: buildingName(b.type) }), 2, 3, Math.round);
  // (What its shots take, as an average.)
  if (def.shot) each((r) => t('upgrade.upkeep', { resource: resourceName(r), seconds: cycle }), shotUses(w, b)!, shotUses(w, next)!, cycle / def.shot.every, tenths, 'upkeep');
  // (A Climate Regulator that's off or standing by, or an idle Salvager, uses nothing: what it would use when working.)
  const running = (x: Building): Building => ({ ...x, mode: climateMode(x) ? 'on' : x.mode, idle: 0 });
  each((r) => t('upgrade.upkeep', { resource: resourceName(r), seconds: cycle }), upkeepOf(w, running(b), true), upkeepOf(w, running(next), true), cycle, tenths, 'upkeep');
  return out;
}

type BuildTab = 'make' | 'store' | 'restore';

type Stage = 'signal' | 'leaving' | 'waiting' | 'dropping';

/** Adds an expedition to a total (the highest tier and output: the best of them). */
function addExpedition(total: ExpeditionStats, r: ExpeditionStats) {
  total.time += r.time;
  total.built += r.built;
  total.lost += r.lost;
  total.gathered += r.gathered;
  total.highestTier = Math.max(total.highestTier, r.highestTier);
  total.peakRate = Math.max(total.peakRate, r.peakRate);
}

/** A line about what a building does, for its build button's tooltip ('' when its name says it all). */
function buildHint(w: World, type: BuildingType): string {
  const def = defOf(type);
  if (def.onVent) return t('build.hint.vent');
  if (def.salvageRange) return t('build.hint.salvager', { tiles: Math.floor(droneRange(w, type)) });
  if (def.scrubs) return t('build.hint.scrubber', { share: smallShare(def.scrubs * paceOf('air')) });
  if (def.heals) return t('build.hint.soilRemediator', { share: smallShare(def.heals * paceOf('soil')) });
  if (def.restores) return t('build.hint.lakeRestorer', { tiles: figure(Math.round(def.restores * paceOf('water'))) });
  if (def.draws) return t('build.hint.siphon', { share: smallShare(def.draws * paceOf('heat')), water: figure(def.shot?.uses.water ?? 0), seconds: def.shot?.every ?? 0, tiles: def.orbiterRadius ?? 0 });
  if (def.climate) {
    const c = def.climate;
    return t('build.hint.climate', { tiles: plain(c.radius), seconds: cycleSeconds(), energy: plain(c.energyPerDegree), target: c.target });
  }
  return '';
}
