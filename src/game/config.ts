// Every tuning number in one place. Describe each one, so it's easy to find and change.

export type Resource = 'energy' | 'metal' | 'water' | 'food';
/** The resources, in the order the screen shows them. */
export const RESOURCES: Resource[] = ['energy', 'metal', 'water', 'food'];

/** Each resource's icon, by manifest name. */
export const RESOURCE_ICONS: Record<Resource, string> = {
  energy: 'icon.energy',
  metal: 'icon.metal',
  water: 'icon.water',
  food: 'icon.food',
};

/** The planet being restored (the first: the one with slime). */
export const PLANET_NAME = 'Plasmodia';

/** The thermometer beside the planet's temperature, by manifest name (same size and style as the resource icons). */
export const TEMPERATURE_ICON = 'icon.temperature';
/** The planet beside the Recovery Index. */
export const RECOVERY_ICON = 'icon.recovery';

/** An amount of some resources, e.g. { metal: 10, energy: 5 }. */
export type Amounts = Partial<Record<Resource, number>>;

/** A tall cone on a building, for its shadow (art pixels): see `light` below. */
export interface Tower {
  at: [number, number];
  radius: [number, number];
  arms: [number, number][];
  armWidth: number;
  armHeights: [number, number];
  low: number;
  /** Its shadow falls at least this far south, per pixel of height (at noon other shadows are shorter: sunlight.northSun). */
  south: number;
}

export interface BuildingDef {
  /** Art, by manifest name. */
  sprite: string;
  /** Size in grid tiles (separate from the image size). */
  tilesWide: number;
  tilesHigh: number;
  /** Made per income cycle (CONFIG.income.cycleSeconds) at tier 1. */
  produces: Amounts;
  /** Cost of the first one. Each further one costs more (buildCostGrowth). 0 = can't be built (only given at the start). */
  cost: Amounts;
  /** Cost of the upgrade from tier 1 to 2. Each later upgrade costs more (upgradeCostGrowth). */
  upgradeCost: Amounts;
  /** Highest tier. 1 = can't be upgraded. */
  maxTier: number;
  /** How much damage it takes before slime overgrows it. */
  hitPoints: number;
  /** Seconds it takes to build. It makes nothing until it's finished. */
  buildTime: number;
  /** At most this many in the field station (leave out for no limit). */
  maxCount?: number;
  /** Makes this much more while rain falls on it (0.5 = 50%). */
  rainBonus?: number;
  /** Only works in sunlight (makes less in the dusk band, nothing at night). */
  needsSun?: boolean;
  /**
   * How the ground it stands on changes what it makes (shares: 0.15 = 15% more).
   * perMountain: for each mountain tile next to it (at most maxMountains count).
   * perStepUp: for each land height step above the lowest (negative = less the higher it is).
   * nextToWater: when a lake or river is next to it.
   */
  terrain?: { perMountain?: number; maxMountains?: number; perStepUp?: number; nextToWater?: number };
  /**
   * How the sun lights it (see buildingLight.ts). Positions are in art pixels from the
   * picture's top-left corner: update them if the art changes.
   * height: how tall it stands, in art pixels (longer shadows).
   * pole: it stands up high on a single pole: its shadow is its shape moved away, joined back by the pole's shadow.
   * highlights: domes and glass ([x, y, radius]): a soft patch of light on the side facing the sun.
   * tower: a tall cone in the middle of a low building, for its shadow. at: its middle. radius: at the ground and at the top. arms: parts
   *   that stick out of it to these spots, as wide as armWidth, between the two armHeights. low: how high the rest of the picture stands.
   * glints: spots of metal or glass ([x, y]) that glint for a few seconds around noon.
   */
  light?: { height: number; pole?: boolean; tower?: Tower; highlights?: [number, number, number][]; glints?: [number, number][] };
  /**
   * What it uses up per income cycle while it works, at tier 1 (each tier uses CONFIG.upkeep.growth times more).
   * When the field station can't pay, the newest buildings switch off (see CONFIG.upkeep).
   */
  upkeep?: Amounts;
  /** New buildings may go this many tiles from this one (instead of buildRange.radius; research adds to both). */
  buildRange?: number;
  /** Can only be built on a steaming geothermal vent. */
  onVent?: boolean;
  /**
   * A Salvager: its drones strip metal from the nearest wreck or ruin within this many tiles
   * (before range research; see CONFIG.drones), until that one is empty.
   */
  salvageRange?: number;
  /** A storage building: how much more of each resource the field station can hold, at tier 1 (each tier holds outputGrowth times more). */
  stores?: Amounts;
  /**
   * Bars in its picture that fill up with research progress, one after another ([x, y, width,
   * height] in art pixels from the picture's top-left; the Research Lab's three vents), and
   * their colour.
   */
  progressBars?: [number, number, number, number][];
  progressColor?: string;
  /** Each tier above 1 adds this much storage (a Salvager's upgrades). */
  storesPerTier?: Amounts;
  /** Each tier above 1 adds this share of its hit points (0.25 = 25% more each). */
  hitPointsPerTier?: number;
  /** Each further one costs this much times the last (instead of buildCostGrowth). */
  costGrowth?: number;
  /** Each upgrade costs this much times the last (instead of upgradeCostGrowth). */
  upgradeGrowth?: number;
  /** Has to be researched in the lab before it can be built (a key of CONFIG.techs). */
  tech?: TechKind;
  /** A scrubber: the share of the pollution left in the air that it takes out in a day, at tier 1 (recovery.ts; each tier recovery.tierGrowth times more). */
  scrubs?: number;
  /** A soil remediator: the share of the pollution left in the soil that it takes out in a day, at tier 1. */
  heals?: number;
  /** A thermal siphon: the share of the planet's surplus heat that it beams into space in a day, at tier 1 on warm ground (recovery.heat.warmth). */
  draws?: number;
  /**
   * It works in shots instead of all the time (a thermal siphon). every: seconds between them. uses: what each takes at tier 1 (higher
   * tiers more, like upkeep). leaves: it waits unless this share of the station's storage would still be there after the shot (0.2 = 20%).
   */
  shot?: { every: number; uses: Amounts; leaves: Amounts };
  /** Its shots could hit the orbiter, which hangs over the Command Center: it can't be placed within this many tiles of it, and never fires there. */
  orbiterRadius?: number;
  /** A lake restorer (it has to touch a lake or an ocean): how many tiles of water it cleans in a day, at tier 1. */
  restores?: number;
  /** Makes more as a part of the planet recovers: up to `most` more (0.5 = 50%) once that part is at 100%. */
  recoveryBonus?: { part: RecoveryPart; most: number };
  /**
   * While it works, keeps everything within `radius` tiles at `target` degrees, whatever the weather (so
   * buildings there are safe, and ice melts away). Each tier above the first adds radiusPerTier tiles.
   * edge: tiles beyond that over which the temperature goes back to what it is outside.
   * energyPerDegree: its upkeep, instead of `upkeep`: energy per income cycle for each degree its spot
   * would be away from the target without it, so it rises and falls with the weather. Each tier above
   * the first saves savesPerTier of that (0.05 = 5%).
   * Its usual picture is for warming; coolSprite and offSprite: for cooling, and for off or nothing to do.
   */
  climate?: { target: number; radius: number; radiusPerTier: number; edge: number; energyPerDegree: number; savesPerTier: number; coolSprite: string; offSprite: string };
  /** A Salvager's pictures while it works: its lights on, in each mode's colour. (Its usual picture is for when it doesn't: lights off.) */
  modeSprites?: { salvage: string; defend: string };
}

/** The parts of the planet's Recovery Index (recovery.ts). */
export type RecoveryPart = 'air' | 'soil' | 'water' | 'heat' | 'life';

/** What a Climate Regulator is set to. */
export type ClimateMode = 'on' | 'off' | 'auto';

/** One-off research in the lab that unlocks something (CONFIG.techs). */
export type TechKind =
  | 'storage1' | 'geothermal' | 'storage2' | 'storage3' | 'storage4' | 'polar1' | 'polar2'
  | 'droneRange1' | 'droneRange2' | 'droneRange3' | 'droneSpeed1' | 'droneSpeed2' | 'droneCarry1' | 'droneCarry2'
  | 'climate' | 'airChemistry' | 'soilEcology' | 'waterTreatment' | 'circulation' | 'planetaryClimate';

export interface TechDef {
  /** Picture for the lab (manifest name). */
  sprite: string;
  researchCost: Amounts;
  /** Seconds the lab takes. */
  researchTime: number;
  /** Only offered once this one is done. */
  needs?: TechKind;
  /** Not offered in the lab for now (stations that already have it keep it). */
  later?: boolean;
  /** The field station holds this much more of every resource (0.5 = 50% more; added to other such research). */
  storageBonus?: number;
  /** New buildings may go this many tiles further from a working one (added to buildRange.radius). */
  buildRangeBonus?: number;
  /** Building may reach this much further into the cold (added to cold.reach; see cold.ts for the scale). */
  coldBonus?: number;
  /** A step of salvage drone range for every Salvager (see drones.rangeGrowth). */
  droneRange?: boolean;
  /** Salvage drones fly this much faster (0.3 = 30% faster; added to other such research). */
  droneSpeed?: number;
  /** Salvage drones carry this much more each trip (0.5 = 50% more; added to other such research). */
  droneCarry?: number;
}

/** What Resonance is kept for, each on its own (enemies later). */
export type Lifeform = 'slime';

/** (The two that saves call something else than players do: see ChipDef.strength.) */
export type ChipKind = 'cluster' | 'learning' | 'armoured' | 'efficient' | 'insulated' | 'heatshield' | 'capacitor' | 'sentinel';

/** The sets of pictures the chips can have. */
export type ChipPictures = 'molecules' | 'icons' | 'curves';

export interface ChipDef {
  /**
   * How strong a researched chip is. cluster: more output for each neighbour (0.03 = 3%);
   * learning: the most it can learn (0.3 = 30% more output); armoured: more hit points (1 =
   * twice as many); efficient: upkeep saved (0.3 = 30%); heatshield, insulated: more output
   * while it's hot or cold (0.3 = 30%). (Chips found later can be stronger.)
   * The last two keep the ids they had when they protected against the weather, because saves and
   * picture files use them: players see Thermophile and Cryophile. Only a Climate Regulator protects.
   */
  strength: number;
  /** Its price in output (0.2 = 20% less). */
  lessOutput?: number;
  /** heatshield, insulated: they work where it's hotter than `above`, or colder than `below` (degrees). */
  above?: number;
  below?: number;
  /** cluster: at most this many neighbours count. */
  most?: number;
  /** learning: more output for each minute it's been fitted, while one of its buildings works (0.01 = 1%). */
  perMinute?: number;
  /** learning: how much more upkeep it costs once it has learned everything, and less before (0.2 = 20%). */
  moreUpkeep?: number;
  /** capacitor: how much faster its drones fly (0.15 = 15% faster; its strength is shots added to each sortie). */
  flight?: number;
  /** The only building types it fits (none: all of them), and how many one type can have. */
  only?: BuildingType[];
  limit?: number;
  /** What it takes before the lab can make it: slime sectors burned in all, and expeditions finished that lasted at least a spin. */
  needs?: { burned: number; expeditions: number };
  /** Price of the first one. Each further one of this kind costs more (researchCostGrowth). */
  researchCost: Amounts;
  /** Seconds the lab takes to make one. */
  researchTime: number;
}

export const CONFIG = {
  /** Overall sound volume, 0-1. */
  masterVolume: 0.6,

  map: {
    /** The map is this many tiles across. It wraps: going off the right edge comes back on the left. (A multiple of 16.) */
    width: 800,
    /** The map is this many tiles down, pole to pole (half the width: the planet is round). The top and bottom are the poles. (A multiple of 16.) */
    height: 400,
    /** Game pixels per tile (the ground and building art are this size). */
    tileSize: 32,
  },

  /** The planet's surface, made new for each field station. */
  terrain: {
    /** Share of the map covered by mountains (0.1 = 10%). */
    mountainShare: 0.3,
    /** How many of the 5 mountain steps, from the lowest, can be built on (and crossed by slime). The rest block both. */
    buildableMountain: 2,
    /** Share of the map covered by lakes. Nothing can be built on them; slime can't cross them. */
    lakeShare: 0.5,
    /** How deep the bowls in the land are (where lakes collect). Higher = more, rounder lakes in the low ground. */
    basinDepth: 1.2,
    /** How many rivers try to start (at the foot of mountains). Those that reach a lake are rivers; those that end in a hollow dry up. */
    rivers: 280,
    /** Longest river, in tiles. */
    riverLength: 160,
    /** Shorter dry riverbeds than this are left out. */
    riverbedMin: 10,
    /** How much rivers wander across flat ground (0 = always straight down the slope). */
    riverWander: 0.02,
    /** Smallest and largest dry lake at the end of a dried-up river, in tiles. */
    dryLakeSize: [4, 14] as [number, number],
    /** Rows round the equator that are warm; the cold starts beyond them (with a wobbly edge) and grows toward the poles. */
    warmRows: 128,
    /** Roughly how many tiles across a mountain range or lake is. */
    featureSize: 36,
    /** Tiles around the Command Center kept free of mountains, lakes and riverbeds. */
    clearRadius: 7,
    /** Small craters (just looks), scattered anywhere off the grid: chance of one in each 4x4-tile area (tried twice per area). */
    craterChance: 0.45,
    /** Small pebbles, rocks, cracks and specks (just looks), scattered anywhere off the grid: chance of one in each 2x2-tile area (tried 3 times per area). */
    rockChance: 0.35,
    /**
     * The master colours (muted dusk). Each height step changes them a little (stepShift), and
     * the texture art adds its light and dark detail on top. Shore: the rim of water along land.
     */
    colors: { land: '#33262c', mountain: '#4e3c44', water: '#2a4452', snow: '#bfc5d1', shore: '#4b3c39' },
    /**
     * All the water (lakes and rivers, at every zoom and on the globe), changed from its usual colour:
     * - hue: turned this far round the colour wheel, in degrees (0 = as it is; minus goes toward
     *   green, plus toward purple). light: how light it is (1 = as it is, 0.5 = half, 2 = twice).
     */
    waterLook: { hue: 0, light: 1 },
    /** Polluted water (recovery.ts): its colour at the worst, and how many steps it takes from there to clean (each repaints the land round that lake). */
    pollutedWater: { color: '#5a2b22', steps: 8 },
    /** How much each height step changes the colour: 0.07 = 7% lighter per step up (water: per step less deep). */
    stepShift: { land: 0.15, mountain: 0.15, water: 0.14 },
    /** How strongly the texture art shows (0 = flat colour, 1 = as drawn). */
    detail: 1,
    /** How rounded the corners of each terrace are (share of a tile, 0 = square). */
    cornerRound: 0.4,
    /** Each terrace's shadow on the ground below it (bottom-right): how much darker (0-1). */
    edgeShadow: 0.3,
    /** Each terrace's lit top-left rim: how much lighter. */
    edgeLight: 0.12,
    /**
     * The land zoomed out: one flat colour per tile (landFar.ts).
     * - ridges: how strongly slopes are lit and shaded (0 = not at all, 1 = as strong as
     *   edgeShadow and edgeLight). Never under water.
     * - fade: only this land shows up to the first zoom (pixels per tile, as in the zoom list),
     *   only the detailed land from the second; in between they fade.
     */
    far: { ridges: 0.5, fade: [8, 12] },
  },

  /** Water moving on lakes (drawn over open water, away from shores, only when zoomed in). */
  water: {
    /** Only drawn when a tile is at least this many screen pixels across. */
    minTilePx: 24,
    /** Frames per second of the ripples (low, for a calm, low-fi look). */
    rippleFps: 2.5,
    /** Sparkles on the water when the sun is high: how many tiles either side of noon. */
    sparkleTiles: 30,
    /** Share of open-water tiles with a sparkle. */
    sparkleShare: 0.3,
  },

  /**
   * Restoring the planet (recovery.ts). Pollution is an amount: 1 = all there was when the first expedition arrived.
   * - tierGrowth: each tier of a restoring building does this much times the tier below.
   * - givenBack: how dirty the soil and water keep the air: with both as bad as at first, it can't get below this.
   * - airSlowsSoil, soilSlowsWater: how much slower soil and water recover while the one before is as dirty as at first (0.5 = half).
   * - finish: below this much left, pollution goes at the pace it had there (or the last bit would take forever).
   * - pond: bodies of water smaller than this many tiles clear by themselves with the air and the soil, clean once those
   *   are down to pondsClearAt on average.
   * - ocean: from this many tiles, a body of water never clears by itself. Lakes do, by up to lakesClear of what's left each day.
   * - sizeWeight: how much a body's size counts in the Water reading (1 = by its size, 0 = all the same).
   * - circulation: with that research, a body bigger than `from` tiles takes only from x (size / from) ^ power of work.
   * - lakesBeforeOcean: clean lakes before the Command Center recommends that research.
   * - speed: how much every restoring building does, times what's in its definition. Set with the Pace page (previews/pace/) so
   *   that a typical station restores the whole planet in 240 spins.
   * - tiers: the highest tier buildings can be upgraded to, from this much of the Recovery Index (0.25 = 25%). The last one is the most
   *   on this planet. (A building's own maxTier still counts; ones that are higher already stay as they are.)
   * - work: how much work each part takes (1 = as on Plasmodia, 2 = twice as much), for planets that are harder in one way.
   * - heat: surplus heat. trapped: how much of it the air keeps in while it's as dirty as at first. warmth: how strong a siphon is by the
   *   temperature of its ground, as [degrees, strength] (in between: in between). extremes: how much weaker heatwaves and cold
   *   snaps get by 100% (0.5 = half). shift: degrees the whole planet's temperature changes by 100% (below 0: colder).
   */
  recovery: {
    speed: 1.18,
    work: { air: 1, soil: 1, water: 1, heat: 1, life: 1 } as Record<RecoveryPart, number>,
    tiers: [{ from: 0, tier: 3 }, { from: 0.25, tier: 4 }, { from: 0.6, tier: 5 }],
    heat: { trapped: 0.5, warmth: [[5, 0.3], [30, 1], [75, 1.5]] as [number, number][], extremes: 0.5, shift: 0 },
    tierGrowth: 1.35, givenBack: 0.6, airSlowsSoil: 0.5, soilSlowsWater: 0.5, finish: 0.15,
    pond: 20, pondsClearAt: 0.2, ocean: 2000, lakesClear: 0.02, sizeWeight: 0.5,
    circulation: { from: 100, power: 0.35 },
    lakesBeforeOcean: 2,
  },

  /**
   * Memory (matters most on phones):
   * - idleSeconds: big pictures used only now and then (the globe's sky, the zoom to the globe,
   *   lens effects, the night layer) are let go after this long unused, and made again when needed.
   */
  memory: { idleSeconds: 5 },
  /**
   * Options → Sharpness, on very sharp screens (most phones are 3x): "Lighter" draws at most
   * this many canvas pixels per screen point, which uses much less memory and battery.
   */
  lighterSharpness: 2,

  camera: {
    /** Zoom levels the mouse wheel steps through (screen pixels per art pixel on a 1080-pixel-tall monitor). */
    zoomSteps: [0.03125, 0.125, 0.25, 0.5, 1, 1.5, 2, 3],
    /** Which of zoomSteps the game starts at (counting from 0). */
    startZoom: 6,
    /** Zoomed out this far or more (screen pixels per tile, on a 1080-pixel-tall monitor), the Command Center shows as a clickable icon. */
    overviewTilePx: 4,
    /** Selecting a building while zoomed out that far zooms in to this many pixels per tile. */
    selectTilePx: 8,
    /** Seconds the zoom between the flat map and the globe takes (the map curls up into a ball, or unrolls). */
    globeSeconds: 0.7,
    /** Seconds the globe camera takes to fly over the field station (switching to "Geostationary"): it speeds up, then slows down. */
    orbitSeconds: 1.6,
    /** How much touchpad pinching zooms one step (higher = pinch further for each step). */
    pinchStep: 40,
    /** Seconds the quick zoom in on the Command Center takes (clicking its icon when zoomed far out). */
    flySeconds: 0.6,
    /** When the card about a building just chosen covers it, the map slides up: how quickly (higher = quicker), and how much space is left between them (pixels). */
    slideSpeed: 9,
    slideGap: 12,
    /** Seconds each step of the mouse wheel, a pinch or the zoom on the right takes to glide in or out (quick at first, then settling). */
    zoomSeconds: 0.4,
    /** Keyboard scrolling speed, in screen pixels per second (so it feels the same at every zoom). */
    panSpeed: 700,
    /** The mouse must move this many screen pixels while held to count as dragging the map instead of a click. */
    dragThreshold: 5,
  },

  /** What the field station starts with. */
  startResources: { energy: 300, metal: 300, water: 200, food: 200 } as Record<Resource, number>,

  /** Income: what buildings make is paid out once per cycle, not every moment. */
  income: {
    /** Seconds per cycle, for every resource. (Chips and unlocks will be able to shorten it: see cycleSeconds in world.ts.) */
    cycleSeconds: 5,
  },

  /**
   * How much of each resource the field station can hold before any storage (income past that is
   * lost). Storage buildings and storage research add to it.
   */
  baseCaps: { energy: 1000, metal: 1000, water: 800, food: 800 } as Record<Resource, number>,

  /** Each new building costs this much times the previous one of its kind (1.15 = 15% more). */
  buildCostGrowth: 1.66,
  /** Each upgrade costs this much times the previous upgrade of that building. */
  upgradeCostGrowth: 2.5,
  /** Each tier makes this much times the tier below. Lower than upgradeCostGrowth, so upgrades get pricier for what they give. */
  outputGrowth: 1.5,

  day: {
    /** Seconds for one full day and night. */
    length: 300,
    /**
     * A new planet's first Command Center arrives at the end of the night: the sky there starts to lighten this many
     * seconds after the planet appears (about as long as the startup log, deploying and the drop take together).
     */
    lightAfter: 25,
    /** Width of the dusk band between day and night, in tiles (the light fades across it). */
    duskTiles: 60,
    /** How dark the night side is: 0.8 = covered 80% in the night colour. */
    nightStrength: 0.8,
    /** The night colour (dark purple). */
    nightColor: '#1b0a30',
  },

  /** Buildings in sunlight: their shadows, highlights and glints (see light in each building). */
  sunlight: {
    /** How dark building shadows are (0-1), in full daylight. */
    shadowDarkness: 0.4,
    /** How far north the sun sits: at noon, shadows point south this many pixels per pixel of height. */
    northSun: 0.35,
    /** Longest shadow, as times the building's height (when the sun is low). */
    maxLength: 3,
    /** The most kept shadow shapes may hold together (pixels; 4 bytes each). Tall buildings' are large. */
    keptPixels: 6_000_000,
    /** Width of a pole's shadow (solar panels), in art pixels. */
    poleWidth: 3,
    /** A shadow falling on higher ground moves back toward the building by this many art pixels per height step. */
    terraceHeight: 4,
    /** The sun's direction moves in this many steps a day (fewer = the screen is redrawn less often). */
    steps: 256,
    /** How bright the highlights on domes and glass are (0-1). */
    highlight: 0.35,
    /** Highlight size, as a share of its dome's radius. */
    highlightSize: 0.5,
    /** Glints show this many seconds before and after noon (where the building is), fading in and out; steady, not twinkling. */
    glintSeconds: 4,
    /** Which picture of the sparkle animation (terrain.sparkle) a glint shows, held still (0 = the first). */
    glintFrame: 6,
    /** Shadows, highlights and glints only show at this many screen pixels per tile or more. */
    minTilePx: 8,
    /** Shadows falling on other buildings only show from this zoom step in (one of camera.zoomSteps; 1 = Station): too small to notice further out. */
    onBuildingsZoom: 1,
  },

  /** Building lights at night. */
  lights: {
    /** The Command Center lights up the ground around it all night. */
    command: {
      /** How many tiles around it are lit up. */
      glowTiles: 2,
    },
    /** Bioreactors: a bright round light in the middle that lights up the tiles around it. */
    bio: {
      /** Width of the light, in art pixels. */
      size: 6,
      color: '#e8ffb0',
      /** How many tiles around it are lit up (the tech tree will raise this). */
      glowTiles: 1,
      /** Each one switches on when the daylight drops below a level between these two (so they don't all come on at once; 1 = full day). */
      onFrom: 0.1,
      onTo: 0.6,
    },
    /** Solar Panels: one small red light that slowly pulses, from when the dusk band reaches them. */
    solar: {
      /** Where the light is, in art pixels from the middle of the building. */
      offsetX: 0,
      offsetY: 0,
      color: '#ff3030',
      /** Width of the soft glow around it, in art pixels. */
      glowSize: 5,
      /** Seconds per pulse. */
      pulseSeconds: 2.5,
      /** Switches on when the daylight drops below this (1 = full day). */
      onBelow: 0.3,
    },
    /**
     * The lights painted in the Salvagers' and drones' pictures, bright at night (lightRender.ts). They come on when the daylight
     * drops below onFrom, over `fade` (both 1 = full day). differs: how much a pixel must differ between the lit and
     * unlit pictures to count as light (of 255).
     */
    painted: { onFrom: 0.98, fade: 0.4, differs: 20 },
  },

  /** The planet seen from space, at the furthest zoom. */
  /**
   * The haze of polluted air (haze.ts): from orbit, a layer just outside the planet; close up, a tint over the land.
   * It clears in patches as the air recovers, and slowly drifts round.
   * - thick: how much it hides at the worst, from orbit (0.5 = half). tint: the same, close up.
   * - patchy: 1 = clears patch by patch, 0 = evenly everywhere. driftSeconds: once round the planet.
   * - reach: how far it reaches past the planet's edge, in planet radiuses. shades: steps of thickness. pixel: its pixels' size on screen, from orbit.
   */
  haze: { color: '#b0714a', thick: 0.5, tint: 0.6, patchy: 1, driftSeconds: 120, reach: 0.08, shades: 16, pixel: 2 },

  /**
   * Aurorae (auroraRender.ts; its preview page is in private/previews/aurorae): now and then the sun bursts, and some minutes later curtains of light stand
   * round both poles, seen from orbit. Only looks.
   * - every: one burst in each stretch of this many spins, at another moment each time.
   * - warn: seconds before the burst that the field station notices the sun is more active.
   * - burst: on the sun (skySun.ts). particles: how many more flares rise off it, and how wild they are (1 = as on the preview page);
   *   glow: how much its banded glow swells (the same); calm: seconds until it's calm again.
   * - wait: minutes from the burst to the first light, with the sun at size 1 (a sun that looks half as large is twice as far: twice
   *   the wait). rise: seconds to grow; stay: minutes; fade: seconds.
   * - colors: of a ray, from the ground up. bright: 1 = as strong as the preview page's 100%. height: of the tallest rays, about, in planet
   *   radiuses. gap: how far above the ground they begin, in planet radiuses (never less than sun.rim.width, the planet's sunlit edge: 0 = exactly that).
   *   soft: over how much of its height a ray fades in from below (0 = a hard edge). ring: degrees from the pole. speed: how fast they move. day: how much still shows on the day side (0 to 1).
   * - shades: steps of strength. pixel: the size of its pixels, in sky pixels. fps: how many times a second it moves.
   * - hold: for tuning: keeps them on, this strong, all the time (0 = only after a burst).
   */
  aurora: {
    every: 8,
    warn: 10,
    burst: { particles: 1, glow: 0.1, calm: 90 },
    wait: 4,
    rise: 15,
    stay: 3,
    fade: 120,
    colors: ['#46ff96', '#7300ff', '#fb00ff'],
    bright: 0.4,
    height: 0.15,
    gap: 0.03,
    soft: 0.25,
    ring: 17,
    speed: 1,
    day: 0.2,
    shades: 7,
    pixel: 0.5,
    fps: 30,
    hold: 0,
  },

  globe: {
    /** Size on screen: radius as a share of the screen's shorter side. */
    radius: 0.42,
    /** Most degrees the globe can be tipped by dragging up or down (90 = looking straight at a pole). */
    maxTilt: 80,
    /** Most pixels across the globe picture is worked out at (it's smoothed up to full size): lower is faster. */
    detail: 440,
    /** The same with Options → Sharpness "Lighter" (for older phones). */
    lighterDetail: 300,
    /**
     * The globe view is drawn this many times smaller than the screen, then enlarged (1 = full
     * size). Its sky pixels are sky.pixel screen pixels already, and the planet picture is at most
     * `detail` across, so 2 loses next to nothing while every full-screen cost drops to a quarter.
     */
    frameScale: 2,
    /**
     * How often a still globe is redrawn (times a second), for the sky slowly turning behind it,
     * its twinkling stars and the sun's flicker (fewer: less smooth, but lighter on phones); busyFps while the reveal plays or the lens shows a flare, frost or glints.
     * Turning or tipping it redraws it at once anyway.
     */
    idleFps: 20,
    busyFps: 30,
    /**
     * The planet's surface (slime, ice, clouds, water, Thermal View's colours) is brought up to date at most once every
     * `seconds`, in `parts` strips, one a frame, so no single frame has all the work.
     */
    surface: { seconds: 1, parts: 8 },
    /**
     * Far orbit, one zoom step further out: the planet is drawn at `scale` of its usual size (the
     * sky and sun don't change: they're very far away), reached over `seconds`.
     */
    far: {
      scale: 0.5,
      seconds: 0.6,
      /**
       * The ship the Command Centers come from, parked over the newest one (art: ship.rack; the
       * Command Centers on it are cut out of building.command, so they always match).
       * - offset: how far below the Command Center it's drawn (screen points). altitude: its height
       *   above the ground, in planet radiuses (it goes round behind the planet with its spot).
       * - scale: screen points per art pixel. margin: empty art pixels above and below the hull
       *   in its picture (so things can be placed from the hull itself).
       * - pod: which part of the Command Center's picture is carried: the middle `size` pixels,
       *   and of those the ones within `radius` of its middle (so not the four arms).
       * - slots: where each one sits, in art pixels from the middle of the rack. The last is dropped first.
       * - printShades: a new one is printed pixel by pixel: the foundation, walls and
       *   infrastructure in these colours, then the dome, then its lights, clockwise.
       */
      ship: {
        offset: 50,
        altitude: 0.15,
        scale: 1,
        margin: 1,
        pod: { size: 18, radius: 10 },
        slots: [[-21, -10.5], [0, -10.5], [21, -10.5], [-21, 10.5], [0, 10.5], [21, 10.5]] as [number, number][],
        printShades: ['#20303c', '#3c5a6c', '#6f93a6'],
      },
      /**
       * Deploying after an expedition: the ship moves over the new spot (moveSeconds), drops a new
       * one (fallSeconds), it lands with a flash (flashSeconds), and after holdSeconds the view
       * zooms in on it. colors: the falling pod's trail, hottest first (the first is also the flash).
       */
      drop: { moveSeconds: 2.5, fallSeconds: 1.8, flashSeconds: 0.6, holdSeconds: 0.8, colors: ['#fff2c0', '#ffb040', '#d85a28'] },
    },
    /** What the planet's first frame needs is made beforehand, on the welcome screen and while it paints in: for this many milliseconds a frame. */
    readyMs: 4,
    /**
     * The reveal when the game loads at the globe zoom (it hides the detailed picture loading):
     * a black globe for blackSeconds; chunky stand-in pixels (size: how many round the planet)
     * paint in over paintSeconds, row by row: the equator first (going round from the far side),
     * then the rows above and below it, out to the poles. Once the detailed picture is ready, they
     * clear away in the same order over clearSeconds. As each row finishes painting in, it pulses
     * brighter for a moment: pulse (how much brighter: 0.6 = 60%) over pulseSeconds. glitch: how strong the glitch is while it paints and clears
     * (0 to 1; the zoom's glitch is 1).
     */
    reveal: { size: 256, blackSeconds: 0.3, paintSeconds: 6, clearSeconds: 6, pulse: 0.6, pulseSeconds: 0.15, glitch: 0.15 },
  },

  /**
   * The sky behind the globe: four balls of sky round the planet, one inside the next. The
   * furthest is black, with the nebula, faint galaxies and the faintest stars; the three
   * nearer ones are see-through, with brighter stars. Nearer balls turn faster as the planet
   * turns, so they seem closer.
   */
  sky: {
    /** Degrees of sky seen across the screen's wider side (more = more curved, like a wide lens). */
    fieldOfView: 90,
    /** How far the nearest ball turns when the planet turns (1 = as far as the planet). */
    nearSpeed: 0.7,
    /** Each ball further out turns this share of the one in front of it (lower = more depth). */
    layerSlowdown: 0.7,
    /** Size of one pixel of the sky, in screen pixels: the stars, galaxies and nebula are drawn in these chunky pixels. */
    pixel: 2,
    /**
     * The nebula on the furthest ball, after the Flame Nebula: glowing violet gas, dark lanes
     * of brown dust in front of it, and orange-gold glow inside the dust. A few flat colours,
     * no blur.
     */
    nebula: {
      /** How bright it all is (1 = the colours as given, 0 = black). */
      brightness: 1,
      /** Empty space. */
      space: '#05030c',
      /**
       * The glowing gas: its brightest colour, how many shades it's drawn in (from faint to that
       * colour), and how dark the faintest shade is (0.13 = 13% as bright as the colour).
       */
      gas: { color: '#6136a3', shades: 6, darkest: 0.13 },
      /** Dust: its thinnest colour (where the gas behind shows through), how many shades down to the thickest, and how dark that is. */
      dust: { color: '#5a2814', shades: 4, darkest: 0.09 },
      /** The glow inside the dust: orange, then gold. */
      hot: ['#9a4a1c', '#d48636'],
      /** How much gas there is: below the first, empty space; from the second up, the brightest gas. */
      gasRange: [0.42, 0.68] as [number, number],
      /** How hot it must be (0 to 1) to glow orange, then gold. */
      hotFrom: [0.64, 0.71] as [number, number],
      /**
       * The shapes (made in the background: a change shows a few seconds later).
       * - cloudScale: how many clouds round the sky (higher = more, smaller clouds).
       * - swirl: how much the shapes flow and curl (0 = plain blobs).
       * - laneScale: the dust lanes' size, against the clouds (higher = more, narrower lanes).
       * - laneFrom: how thick dust must be to show (higher = fewer, thinner lanes); laneSoftness:
       *   how gradually a lane's edge thins out.
       * - wispScale: the fine wisps' size (higher = finer); wisps: how strong they are (0 = none);
       *   wispSharpness: how thin each wisp is (higher = thinner).
       * - hotScale: the size of the hot patches (higher = more, smaller patches).
       * - seed: a different whole number gives a different nebula with the same settings.
       */
      shape: { cloudScale: 1.4, swirl: 1.1, laneScale: 1.8, laneFrom: 0.5, laneSoftness: 0.12, wispScale: 5, wisps: 0.6, wispSharpness: 4, hotScale: 2.5, seed: 0 },
    },
    /** Faint galaxies on the furthest ball. */
    galaxies: 14,
    /** Their brightness (0 to 1). */
    galaxyBrightness: 0.3,
    /** Their length, in sky pixels: smallest and largest. */
    galaxySize: [3, 8] as [number, number],
    /**
     * The four balls, furthest first. stars: how many on the whole ball (about a twelfth are
     * on screen at once). brightness: faintest and brightest (0 to 1). maxSize: biggest star,
     * in sky pixels (a few at most, so they look far away; 3 is a small cross). twinkle: how
     * much they twinkle (0 to 1).
     */
    layers: [
      { stars: 6000, brightness: [0.12, 0.4], maxSize: 1, twinkle: 0.1 },
      { stars: 2000, brightness: [0.3, 0.65], maxSize: 1, twinkle: 0.2 },
      { stars: 800, brightness: [0.45, 0.85], maxSize: 2, twinkle: 0.3 },
      { stars: 300, brightness: [0.6, 1], maxSize: 3, twinkle: 0.3 },
    ] as { stars: number; brightness: [number, number]; maxSize: number; twinkle: number }[],
  },

  /**
   * The sun, seen from space (the globe). It stays still in space: the planet turning makes day
   * and night. Its disc is the art sky.sun (in the manifest), drawn in sky pixels.
   */
  sun: {
    /**
     * size: how many times bigger the sun's picture (sky.sun) is drawn; its glow and flares
     * grow with it. Whole numbers keep its pixels even. hue: a colour shift for the sun and its
     * light (glow, flares, the planet's lit rim, the light from the screen's edge), in degrees
     * round the colour wheel (0 = as painted; 180 = the opposite colour), for stranger suns on
     * other planets.
     */
    size: 1,
    hue: 0,
    /** The glow round it: radius in sky pixels, strength at the middle (0 to 1), how quickly it fades (higher = tighter), how many bands it's drawn in (pixel art), and its colour. */
    glow: { radius: 90, strength: 0.9, falloff: 2.2, bands: 7, color: '#ffcf78' },
    /**
     * Once the sun's middle is out past the planet's edge, its glow also shines over the planet
     * (the sun no longer hidden, its light spills over the edge): fading in over this many pixels
     * (of a 1080-pixel-tall screen) past the edge.
     */
    glowOverFade: 12,
    /** Small flares rising off its surface: how many start each second, most at once, how long each lasts (seconds), how fast it rises (sky pixels a second), how much it curls (radians a second), and their colours (hottest first). */
    flares: {
      perSecond: 4,
      most: 40,
      life: [1.2, 3.5] as [number, number],
      speed: [1.5, 5] as [number, number],
      curl: 0.5,
      colors: ['#fff2b8', '#ffbc55', '#ff7a32'],
    },
    /** The planet's edge lit by the sun: strength (0 to 1; brightest with the sun right behind the planet), width in sky pixels, colour. */
    rim: { strength: 0.75, width: 3, color: '#ffc27a' },
    /** Light from the edge of the screen when the sun is just out of view: strength (0 to 1), how far past the edge it still shows (degrees), colour. */
    edgeGlow: { strength: 0.35, reach: 50, color: '#ffcf80' },
    /**
     * The camera's lens flare, while the sun is near the planet's edge (sizes in pixels of a
     * 1080-pixel-tall screen; they scale with it). An eight-point star on the sun, and a line of
     * faint green ghosts from the sun through the middle of the screen.
     */
    lensFlare: {
      /** Shows while the sun is this close to the planet's edge; strongest right at it. */
      range: 415,
      /** Overall strength (0 to 1). */
      strength: 1,
      /**
       * A burst as the sun's middle comes out from behind the planet: the flare jumps to `grow`
       * times its size (rays and ghosts) and shrinks back over `burstSeconds`, while the whole
       * scene's contrast is boosted by `contrast` (0 none ... 1 strong), fading at the same rate,
       * like a camera adjusting after being dazzled.
       */
      grow: 4,
      burstSeconds: 1.5,
      contrast: 0.5,
      /** The star: its four long points and four short ones (diagonals), in sky pixels; colour. */
      longRay: 175,
      shortRay: 93,
      rayColor: '#fff4d0',
      /** The ghosts: where along the line (0 = the sun, 1 = the middle of the screen, past 1 = beyond it), radius in sky pixels, and strength (0 to 1). */
      ghosts: [
        { at: 0.35, size: 8, strength: 0.25 },
        { at: 0.6, size: 12, strength: 0.12 },
        { at: 0.82, size: 4, strength: 0.08 },
        { at: 1.25, size: 14, strength: 0.08 },
        { at: 1.5, size: 6, strength: 0.16 },
        { at: 1.85, size: 20, strength: 0.06 },
      ],
      /** Their colours (in turn). */
      ghostColors: ['#6cff9a', '#3fd48a', '#e20aff'],
    },
    /**
     * Ice crystals on the camera's lens, lit for a moment as the sun passes the planet's edge:
     * a narrow band of the picture fx.lensfrost (scattered pale octagons), along the planet's
     * edge where the sun is, shimmering. Sizes in pixels of a 1080-pixel-tall screen.
     */
    lensFrost: {
      /**
       * The frost picture is a small tile, repeated over the screen in two layers so the
       * repeat doesn't show: tileScale is how big a tile is drawn (1 = 256 pixels on a
       * 1080-pixel-tall screen, bigger on taller ones); the second layer is drawn secondScale
       * times bigger and turned a quarter.
       */
      tileScale: 1,
      secondScale: 1.3,
      /**
       * The lens is a dome, not flat: how much the frost bends round it, from the middle of the
       * screen out (0 = flat, 1 = strongly: a ball half as wide as the screen from corner to corner).
       */
      dome: 0.8,
      /** Shows while the sun is this close to the planet's edge; strongest right at it. */
      range: 40,
      /** Overall strength: 1 = the crystals as painted; above 1 shines them extra bright (up to 3). */
      strength: 2,
      /** The band: how wide (across) and how long (along the planet's edge). */
      bandWidth: 99,
      bandLength: 800,
      /** How much it shimmers (0 = steady, 1 = flickers right down), and how fast (higher = quicker flicker). */
      shimmer: 0.75,
      shimmerSpeed: 7,
      /** A random flicker on top, changing every frame (0 = none, 1 = strong). */
      sparkle: 0.5,
      /** A bright glint sweeping back and forth along the band, so different crystals catch the light: its strength (0 to 1, added on top), length, and sweeps per second. */
      glint: 0.9,
      glintLength: 380,
      glintSpeed: 1.1,
      /**
       * While the sun is just out of view: a column of frost on the far side of the screen, lying
       * across the line to the sun, that sweeps in from the opposite edge as the sun gets closer
       * (where the flare's ghosts would point). It shimmers like the band.
       * - strength: 1 = the crystals as painted; above 1 extra bright (up to 3).
       * - reach: how far past the screen's edge the sun can be for it to show (degrees).
       * - width: how wide the column is (pixels of a 1080-tall screen).
       * - fade: how soft its sides are (share of the width on each side; 0.5 = no flat middle).
       * - travel: how far in from the opposite edge it is when the sun reaches the screen's edge
       *   (share of the screen across).
       * - fadeOut: once the sun is on screen, it fades out over this many degrees.
       */
      offScreen: { strength: 2.12, reach: 30, width: 445, fade: 0.5, travel: 0.25, fadeOut: 4 },
      /**
       * Glints in the lit frost: tiny eight-point flare bursts (like the sun's star), each once
       * at a random spot, as bright as the frost there. How many start each second (at full
       * strength), most at once; each starts with points `from` sky pixels long, shrinking to
       * `to` while fading out over `seconds`.
       */
      glints: { perSecond: 7, most: 30, from: 15, to: 3, seconds: 0.3 },
    },
  },

  /** The glitch over the picture (not the buttons and panels) while zooming between the flat map and the globe. */
  glitch: {
    /** Overall strength (0 = off, 1 = full). It is strongest halfway through the zoom. */
    strength: 1,
    /** Most strips of the picture pushed sideways at once. */
    bands: 10,
    /** Furthest a strip is pushed, as a share of the screen's width. */
    maxShift: 0.06,
    /** Most strips tinted cyan or magenta at once. */
    tints: 4,
    /** Most small blocks copied from elsewhere at once. */
    blocks: 8,
    /** Times a second the pattern changes. */
    rate: 24,
  },

  /**
   * Wrecks and ruins: what's left of old industry and wars, and of a lost field station's buildings.
   * Salvagers strip metal from them; once empty they're gone and the ground is free again.
   */
  salvage: {
    /**
     * The kinds of wreck scattered over each planet: size in tiles (before turning) and metal.
     * Metal is 3 per visible pixel of its picture, rounded to 100. How many of each there are
     * comes from `totalMetal` and `skew` below, unless a kind sets its own `count`.
     * jitter: it's laid at a random quarter turn, plus up to this many degrees either way
     * (default `jitter` below). chain: this many more laid end to end in line with it (a
     * random number between the two), a tile apart.
     */
    wrecks: {
      ship: { sprite: 'wreck.ship', tilesWide: 3, tilesHigh: 2, metal: 4600 },
      mech: { sprite: 'wreck.mech', tilesWide: 2, tilesHigh: 2, metal: 3100 },
      factory: { sprite: 'wreck.factory', tilesWide: 3, tilesHigh: 3, metal: 21300 },
      dropship: { sprite: 'wreck.dropship', tilesWide: 3, tilesHigh: 2, metal: 6100 },
      satellite: { sprite: 'wreck.satellite', tilesWide: 2, tilesHigh: 2, metal: 2500 },
      fighter: { sprite: 'wreck.fighter', tilesWide: 2, tilesHigh: 2, metal: 1900 },
      reactor: { sprite: 'wreck.reactor', tilesWide: 3, tilesHigh: 3, metal: 14400 },
      containers: { sprite: 'wreck.containers', tilesWide: 2, tilesHigh: 2, metal: 2900 },
      pod: { sprite: 'wreck.pod', tilesWide: 2, tilesHigh: 2, metal: 4600 },
      gun: { sprite: 'wreck.gun', tilesWide: 2, tilesHigh: 2, metal: 6600 },
      excavator: { sprite: 'wreck.excavator', tilesWide: 3, tilesHigh: 3, metal: 5200 },
      radar: { sprite: 'wreck.radar', tilesWide: 2, tilesHigh: 2, metal: 2600 },
      pipeline: { sprite: 'wreck.pipeline', tilesWide: 3, tilesHigh: 1, metal: 3600, jitter: 0, chain: [1, 2] },
    } satisfies Record<WreckKind, WreckDef> as Record<WreckKind, WreckDef>,
    /** All the metal in a planet's wrecks together (near enough: counts are whole numbers). */
    totalMetal: 850000,
    /**
     * How much more common small wrecks are than big ones: each kind's count goes as
     * 1 / metal^skew (0 = every kind holds the same count; 1 = every kind holds the same metal
     * in all). A kind with its own `count` keeps it, and the rest share what metal is left.
     */
    skew: 0.75,
    /** Wrecks lie turned at random: a quarter turn plus up to this many degrees either way. */
    jitter: 25,
    /** Wrecks are low and half buried: their shadows are this many art pixels tall (buildings: 6-14). */
    shadowHeight: 2,
    /**
     * Wrecks and ruins zoomed out, on the simple land (terrain.far; they fade into the full pictures
     * with it): made of flat square blocks, `detail` of them across each tile (1, 2, 4 and 8 come out
     * even at those zooms).
     */
    far: { detail: 4 },
    /** At least this many wrecks lie close to where the field station starts (within nearStartTiles, but not closer than minFromStart). */
    nearStart: 4,
    nearStartTiles: 14,
    minFromStart: 3,
    /** Wrecks are at least this many tiles apart. */
    minSpacing: 6,
    /** A ruined building holds this share of the metal spent building and upgrading it (so failing on purpose never pays). */
    ruinShare: 0.5,
  },

  /**
   * Salvage drones (rules in world.ts updateDrones; drawn by droneRender.ts; art fx.drone, fx.drone.defend).
   * Each working Salvager has `perSalvager` little quadcopters that fly round trips to the
   * nearest wreck or ruin in range: a gently curved path (`curve`: how far it bows sideways, a
   * share of the distance), speeding up and slowing down (`speed`: top speed, game pixels a
   * second; research raises it), lifting to `height` game pixels and landing. Each cuts for
   * workSeconds (throwing sparks), flies home and drops its load straight into metal storage, so
   * far wrecks give less metal over time. While metal is full they wait at home. Hidden when
   * zoomed out past `minTilePx` (screen pixels per tile).
   * sparks: bursts per second per drone, sparks per burst, speed out (game px/s), how fast they
   * fly up, gravity, how much of their bounce they keep, life in seconds, and their colours from
   * hot to cold (they dim through these, then fade).
   */
  drones: {
    perSalvager: 2,
    speed: 40,
    /** Metal each drone brings back from a trip (research raises it), seconds it spends cutting, and seconds it rests at home between trips. */
    carry: 120,
    workSeconds: 2.5,
    restSeconds: 1,
    /** A Salvager goes idle once its drones have been home this long with nothing to do (seconds): lights off, no upkeep. */
    idleAfter: 5,
    /**
     * Range research (TechDef.droneRange): the first step adds rangeGrowth (0.8 = 80%) to the
     * Salvager's salvageRange; each step after adds rangeFalloff times what the one before added.
     */
    rangeGrowth: 0.8,
    rangeFalloff: 0.8,
    curve: 0.25,
    height: 10,
    minTilePx: 8,
    /**
     * Defending (a Salvager switched to it; it takes a Sentinel chip): each drone flies to the slime nearest any
     * building in its range, fires, and flies home to recharge. A shot costs and does what the laser's does (resonance).
     * - shots: how many on one charge (each Capacitor chip adds one). aimSeconds: before each shot.
     * - reach: further shots of a charge hit slime within this many tiles of the last one.
     * - standOff: how far from its target it hovers (tiles).
     * - sealBefore (the laser too): once vents can be sealed, one in range comes first, unless slime is this near a building (tiles).
     */
    defend: { shots: 1, aimSeconds: 1.2, reach: 3, standOff: 1.2, sealBefore: 3 },
    sparks: {
      perSecond: 1.2,
      count: [4, 10] as [number, number],
      speed: [12, 35] as [number, number],
      rise: [20, 45] as [number, number],
      gravity: 140,
      bounce: 0.45,
      life: [0.5, 1.1] as [number, number],
      colors: ['#fffbe0', '#ffd36a', '#ff8a2a', '#a8321a', '#000000'],
      /** At night, a hot spark lights a tiny patch of ground: radius (game pixels) and strength (0 to 1), fading as it cools. */
      light: { radius: 5, strength: 0.35 },
    },
  },

  /**
   * Where new buildings may go: within `radius` tiles of a working building (1 = right next
   * to one, corners too; a building's own buildRange instead, if it has one: the Command
   * Center's is 3). Research will raise it (TechDef.buildRangeBonus). The Command Center is set
   * down on its own.
   */
  buildRange: {
    radius: 1,
    /** While placing, the tiles this many tiles round the pointer are tinted: green where the building can go, red where it can't. */
    hintTiles: 2,
    /** How solid that tint is (0.15 = mostly see-through). */
    hintAlpha: 0.15,
    okColor: '#7dff8a',
    badColor: '#ff6060',
  },

  /**
   * The circle round a Climate Regulator while it's being placed or selected, as wide as the land
   * it protects: on (or being placed), or not (off, being built, or not working).
   * fillAlpha, lineAlpha: how solid the circle and its edge are.
   */
  climateCircle: { on: '#4fe0b0', off: '#5a5e66', fillAlpha: 0.14, lineAlpha: 0.9 },
  /** The circle round the Command Center while a Thermal Siphon is being placed or selected: too close to the orbiter above it (orbiterRadius). */
  orbiterCircle: { color: '#ff6a5a', fillAlpha: 0.08, lineAlpha: 0.9 },

  /** Dragging a building from the build bar with a finger: it shows this far above the fingertip (CSS pixels), so the finger doesn't cover it. */
  dragLift: 56,

  /**
   * Wires along the ground joining the buildings into one network (each to its nearest
   * neighbour within build range), in gentle S curves (wireRender.ts).
   */
  wires: {
    color: '#5a7a8a',
    /** Between buildings with no route to the Command Center. */
    cutColor: '#ff5040',
    /** Width in art pixels (32 to a tile). */
    width: 1.5,
    /** Width of the red ones. */
    cutWidth: 2.5,
    /** How solid they are. */
    alpha: 0.8,
    /** How solid the red ones are. */
    cutAlpha: 1,
    /** The "no connection" mark in the top-right corner of a cut-off building (the picture `icon.cut-off`). */
    cutMark: {
      /** Its size: 1 = as drawn, about half a sector. */
      size: 1,
      /** Zoomed out, when a sector is this many pixels or fewer, it's drawn twice as large so it can still be seen. */
      doubleBelow: 16,
    },
    /** How far each S curve bends to the side, as a share of the wire's length. */
    curve: 0.18,
    /** Seconds a wire takes to fade out when the network changes (a building lost). */
    fadeSeconds: 1.5,
  },

  /**
   * Upkeep (each building's `upkeep`): what buildings use up while they work. When a resource
   * would run out, the newest buildings using it switch off until income covers the rest.
   */
  upkeep: {
    /** Each tier uses this much times the tier below. Above outputGrowth, so upkeep weighs more the higher the tier. */
    growth: 1.7,
    /** A building type's chips save this much of its upkeep at most, all together (0.75 = 75%), so running one is never free. */
    mostSaved: 0.75,
    /** A switched-off building loses this many hit points a second (it rots and corrodes); at 0 it's a ruin. */
    decayPerSecond: 1,
    /** A working building with no slime touching it mends this many hit points a second, up to full. */
    repairPerSecond: 0.5,
    /** A warning shows when a resource will run out within this many seconds. */
    warnSeconds: 60,
    /** How long the alert that buildings have switched off stays, in seconds (it goes sooner if they're all back on), and the least time between its sounds. */
    alertSeconds: 20,
    soundEvery: 60,
    /** A switched-off building switches back on when the field station makes enough to pay it, or has this many seconds of its upkeep saved up. */
    switchOnReserve: 30,
  },

  /** When the Command Center is lost, a new one is set down on a random safe spot on the same planet. */
  newCommand: {
    /** Within this many tiles of a wreck or ruin with metal left (so there's salvage to start with). */
    nearSalvage: 20,
  },

  /**
   * The polar regions: how cold a tile is, 0 where the cold starts (the edge of terrain.warmRows,
   * wobbly) up to 1 at the poles (see cold.ts). Nothing can be built colder than `reach` until
   * research (TechDef.coldBonus) pushes it further.
   */
  cold: {
    reach: 0,
    /** The polar slime starts at least this many tiles from any ice: ground nearer than that was frozen for too long. */
    slimeFromIce: 8,
    /** Growing patches of slime started in the polar slime at the start (they grow like vents' patches). */
    polarVents: 10,
    /** Polar patches only start this cold or colder. */
    polarVentsFrom: 0.25,
  },

  /**
   * Weather (weather.ts): heatwaves and cold snaps, big areas much hotter or colder for a while.
   * Their air settles on the low ground like a liquid, a few height levels deep.
   * - firstAfter: seconds before a new planet's first is on its way; every: seconds from one to the next
   *   (fewest, most); most: how many at once.
   * - nearShare: how many start near the Command Center (0.5 = half), within nearRange tiles of
   *   it; the rest start anywhere on the planet. heatShare: how many are heatwaves.
   * - size: tiles covered (fewest, most; 4000 is about 70 across). heat, cold: degrees where
   *   it's deepest (from, to).
   * - riseSeconds: how long it takes to come, and to go; hold: seconds at full strength between.
   *   steps: the temperatures change this many times on the way (more = smoother, but more work).
   * - depth: height levels under the air's top where it's felt in full (less above that).
   *   spread: height levels each tile further from the middle counts as (higher = rounder, lower =
   *   further along the valleys); ragged: random unevenness, in height levels.
   *   floor: everything lower than this many levels above the shore counts as this high, sea
   *   included (0 = most of it runs out to sea).
   * - warnSeconds: how long before it arrives the field station is warned, if it will be hit; surveyWarn:
   *   this much longer with the orbiter's Survey upgrade.
   * - tilesPerStep: an event's shape is worked out this many tiles at a time (4 times a second),
   *   while it's on its way, so it never holds up a frame.
   * - harm: buildings hotter than hotFrom lose heatDamage hit points a second (and don't mend);
   *   ones colder than coldBelow work at coldPace of their speed (0.5 = half). Only Climate Regulators protect them.
   */
  weather: {
    enabled: true,
    firstAfter: 120,
    every: [150, 300] as [number, number],
    most: 4,
    nearShare: 0.5,
    nearRange: 30,
    heatShare: 0.5,
    size: [1500, 6000] as [number, number],
    heat: [45, 60] as [number, number],
    cold: [-45, -30] as [number, number],
    riseSeconds: 40,
    hold: [120, 240] as [number, number],
    steps: 10,
    depth: 1.5,
    spread: 0.12,
    ragged: 2,
    floor: 2,
    warnSeconds: 60,
    surveyWarn: 60,
    tilesPerStep: 150,
    harm: { hotFrom: 75, heatDamage: 0.2, coldBelow: 0, coldPace: 0.5 },
    /**
     * Rainstorms (rain.ts): clouds drifting on the wind. Water Generators under one make more
     * (their rainBonus), slime washes away at its edges and doesn't grow, and heatwaves break.
     * - firstAfter, every, most: as above, but for storms (nearShare and nearRange count too).
     * - seconds: how long one lasts; gatherSeconds: of those, how long it takes to gather, and to
     *   clear. radius: tiles from its middle to its edge; speed: tiles it drifts a second.
     * - cools: degrees cooler in its middle (never below freezing).
     * - fallsFrom: how thick the cloud must be for rain to fall (0 to 1).
     * - wash: the chance of each slime tile at the edge washing away, each second.
     * - look: the cloud from far away, its shadow, the raindrops (colours, and how solid: 0 to 1).
     *   dropEvery: screen pixels between drops (more = fewer, lighter on phones); dropSeconds: from
     *   one drop to the next in a spot; fall, length: how far a drop is seen falling, and how long
     *   its stroke is (pixels); fps: how many times a second the rain moves.
     */
    rain: {
      firstAfter: 300,
      every: [240, 480] as [number, number],
      most: 3,
      seconds: [180, 300] as [number, number],
      gatherSeconds: 25,
      radius: [18, 32] as [number, number],
      speed: [0.15, 0.35] as [number, number],
      cools: 5,
      fallsFrom: 0.3,
      wash: 0.02,
      look: { cloudColor: '#c3ccd8', cloud: 0.8, shadowColor: '#0c1a30', shadow: 0.35, dropColor: '#a9d4f5', drop: 0.7, dropEvery: 44, dropSeconds: 0.7, fall: 30, length: 7, fps: 20 },
    },
  },

  /**
   * Ice and snow (ice.ts, drawn by iceRender.ts): on the cold poles and the highest peaks, with
   * glaciers flowing down into the valleys. Every tile has a coldness, in degrees: colder toward
   * the poles and higher up. Ice forms where that's more than `freezeAt` above the planet's
   * temperature (or a Climate Regulator's target, inside its circle). When it warms, ice melts back from its
   * edges, a tile at a time, sometimes leaving meltwater pools in hollows; when it cools, ice
   * grows back the same way. Nothing can be built on ice or pools, and slime can't cross them.
   * - temperature: the planet's at the start (later, terraforming raises it). shift: added to
   *   it, to try out a warmer (more) or colder (less) planet live in Look settings → Ice.
   * - poleCold: degrees colder at the poles than at the equator; polePower: how that rises
   *   toward the poles (higher = only near the poles; so a hot planet keeps its polar caps).
   * - peakCold: degrees colder on the highest mountain tops than at the shore. airMix: how much
   *   the air mixes: 0 = each tile's cold comes from its own height, 1 = from the average height
   *   of the land around it (so a mountain beside warm lowland is warmed by it).
   * - roughness: random unevenness in coldness (degrees either way), so edges aren't smooth bands.
   * - freezeAt: ice forms where the coldness is above temperature + freezeAt.
   * - glacier: ice flows from the snow's edge the steepest way downhill (so the flows from a
   *   snowfield gather in the valleys, like water), `length` tiles for each degree colder than
   *   freezing the snow it came from is, until the ground levels out. `reach`: it can flow onto
   *   ground up to this many degrees too warm to freeze. `width`: how wide it starts (tiles
   *   either side of its middle; it narrows toward its tip).
   * - seconds: how often ice grows and melts a step (its edges move a tile at most each time);
   *   growChance, meltChance: of each edge tile changing each time, at full speed. Full speed
   *   is for ground `fastAt` degrees or more past freezing (inside a Climate Regulator's circle, or after
   *   a big change in the planet's temperature); just past freezing it's only `slowest` of
   *   that (a slow creep over minutes), and in between in proportion. Glaciers always creep.
   * - pools: chance a melting tile in a hollow leaves a meltwater pool; they dry up on land
   *   warmer than `dryAt` degrees above freezing (a few at a time: dryChance).
   */
  ice: {
    temperature: 0,
    shift: 0,
    poleCold: 60,
    polePower: 1.6,
    peakCold: 16,
    airMix: 0.7,
    roughness: 5,
    freezeAt: 34,
    glacier: { length: 2.5, reach: 12, width: 1.5 },
    seconds: 2,
    growChance: 0.3,
    meltChance: 0.3,
    fastAt: 15,
    slowest: 0.01,
    pools: { chance: 0.6, dryAt: 18, dryChance: 0.02 },
    /**
     * How it looks: snow where it forms, glacier ice where it has flowed (bluer, greyer),
     * meltwater pools (edge, middle). shade: how much darker slopes facing away from the light
     * are (0 = flat); mottle: how uneven its colour is; rim: how much darker its very edge is
     * (close up); roughness: how ragged its edges are. tones: light and shade come in steps of
     * this much (flat tones, like pixel art; 0 = smooth).
     */
    look: {
      snow: '#e9eff5',
      glacier: '#b3c6d4',
      poolEdge: '#5fa8c4',
      pool: '#2f7aa0',
      shade: 0.16,
      mottle: 0.06,
      rim: 0.18,
      roughness: 0.6,
      tones: 0.05,
      /**
       * On lakes it's clear, with snow blown onto it from the snowy land it's frozen to (lakeIce.ts; chosen in previews/frozen-lakes/).
       * colour: the ice's own; seen: how much of the water's colour shows through (0 to 1); cracks: how strong the pale cracks are, size:
       * how far apart (1 = about 5 sectors); wind: how much its direction turns from place to place (0 = the same everywhere); reach: how
       * far the snow goes (sectors: more where the wind blows off the land), snow: how white it is there (0 = none).
       * edgeLight, edgeShade: beside open water its very edge is this much brighter at the top left, and darker at the bottom right (the light
       * doesn't turn with the sun, like the land's: turning it would mean painting the ice again all day).
       * polar: snow covers it wholly within `full` degrees of a pole, thinning out until `gone` (seen from orbit, lakes squeezed together
       * there would look like spokes).
       */
      lake: { colour: '#6e9ab4', seen: 0.7, cracks: 0.3, size: 0.8, wind: 0.7, reach: 2, snow: 1, edgeLight: 0.1, edgeShade: 0.14, polar: { full: 20, gone: 35 } },
    },
    /**
     * Glitter: single pixels flashing on the lit edge of lake ice as noon passes over (iceGlitter.ts; at the same zooms as the water's
     * sparkles). tiles: how far either side of noon; perTile: how many glints each sector of the edge has; share: how many of them
     * flash at each turn, right at noon (0 to 1); every: seconds between a glint's turns; fade: seconds a flash lasts, in `steps` steps; strength: how bright it starts (0 to 1).
     */
    glitter: { tiles: 20, perTile: 3, share: 0.6, every: 0.8, fade: 0.5, steps: 4, strength: 0.7, colour: '#ffffff' },
  },

  /**
   * Geothermal vents: hot springs on the map. Steaming (awake) ones are food for the slime: it
   * senses their heat and grows toward them (slime.seek). Dormant ones are quiet until they
   * wake: as the noon line passes over one, it may wake (wakeChance), at most wakesPerDay a day.
   * A Geothermal Generator can be built on an awake one.
   */
  geothermal: {
    /** Awake at the start, and dormant (can wake later). */
    startAwake: 10,
    dormant: 20,
    /** Never closer than this many tiles to the Command Center, nor to each other. */
    minTilesFromStart: 15,
    minSpacing: 18,
    wakeChance: 0.2,
    wakesPerDay: 2,
  },

  /**
   * The steam from awake geothermal vents (and Geothermal Generators): see-through puffs that
   * rise, spread and drift with the wind (steamRender.ts).
   * - perSecond: puffs a second; the rate wanders between these, in surges of surgeSeconds.
   * - life: seconds a puff lasts (shortest, longest). size: game pixels across (new, old).
   * - spread: how fast a puff drifts out on its own (game pixels a second). windFollow: how
   *   much of the wind it takes on (it takes it on as it rises).
   * - alpha: how solid a new puff is. color.
   */
  steam: { perSecond: [3, 14], surgeSeconds: 3, life: [1.5, 3.5], size: [3, 12], spread: 6, windFollow: 1, alpha: 0.35, color: '#e6eef6' },

  /**
   * The Thermal Siphon's laser, which carries heat up into space each time it fires, and the steam it vents to cool down (siphonRender.ts).
   * Only looks: when it fires is in its `shot`.
   * - seconds: how long the beam takes to open, stays on, and takes to close. steps: how many steps it opens and closes in (while it's
   *   simply on, nothing changes, so no new frames are needed).
   * - wide: how thick it is at tier 1, and how much thicker each tier makes it (game pixels). bright: the same for how solid it is (1 = fully).
   * - layers: what it's made of, outside first: how wide (1 = `wide`), how solid (times `bright`) and which of `colors`.
   * - opening: where it leaves the building (game pixels from the tile's top-left corner). colors: middle first.
   * - glow: its light on the ground around it. reach: sectors. alpha: how strong (times `bright`). grain: the size of its pixels (game
   *   pixels). most: how many are drawn at once (each is a see-through layer).
   * - steam: three jets, from the ports between the legs. after: seconds after the shot starts. seconds: how long it shows. fps: pictures a second. from,
   *   to: where a jet starts and ends (game pixels from the opening). blast: how long it's pushed out (of its time). puffs: in each jet.
   *   size: of a puff, new and old. alpha: how solid. color.
   * - orbit: the perspective, and how they look from space. wide: as above, in the ship's art pixels. glow: how much larger than its true
   *   scale the light on the ground is. camera: how far away you are from the globe (planet radiuses from its middle): nearer makes
   *   beams widen more toward you, and narrow sooner going away. widest: at most this many times as wide as at the ground (on the map too).
   */
  siphonBeam: {
    seconds: { open: 0.2, on: 4.3, close: 0.5 }, steps: 6,
    wide: [4, 2] as [number, number], bright: [0.55, 0.05] as [number, number],
    layers: [{ wide: 3, alpha: 0.14, color: 2 }, { wide: 2, alpha: 0.3, color: 2 }, { wide: 1, alpha: 0.85, color: 1 }, { wide: 0.5, alpha: 1, color: 0 }],
    opening: [32, 29] as [number, number], colors: ['#fff0e8', '#ff7a5a', '#d8304a'],
    glow: { reach: 5, alpha: 0.75, grain: 2, most: 6 },
    steam: { after: 4.7, seconds: 1.4, fps: 15, from: 26, to: 66, blast: 0.45, puffs: 48, size: [4, 14] as [number, number], alpha: 0.5, color: '#e6eef6' },
    orbit: { wide: [1, 0.35] as [number, number], glow: 1.5, camera: 1.6, widest: 14 },
  },

  /**
   * Wind across the map, in three bands from top to bottom: the top and bottom thirds blow
   * east to west, the middle third west to east (wind.ts).
   * - speed: game pixels a second (it varies by up to `gusts` of it either way).
   * - wander: how far the direction drifts from the band's own (radians), over wanderSeconds.
   * - shiftChance: chance each shiftEvery seconds that a band's direction suddenly swings, by up
   *   to shiftSize (radians); it settles back over settleSeconds.
   * - blend: tiles over which neighbouring bands blend into each other.
   */
  wind: { speed: 14, gusts: 0.4, wander: 0.5, wanderSeconds: 40, shiftChance: 0.25, shiftEvery: 30, shiftSize: 1.2, settleSeconds: 25, blend: 6 },

  /**
   * Early pressure (pressure.ts, easy to remove): each of a planet's first Command Centers gets
   * one extra slime vent close by, so early expeditions end soon.
   * - enabled: false switches it off.
   * - distances: tiles from the Command Center (as the slime has to go), first expedition first.
   * Simulated with nothing built (30 to 46 tries each; half end sooner, half later): 7 tiles 4:50,
   * 9 6:40, 12 7:40, 16 10:10, 19 13:40, 21 15:10. So the distances
   * below should give about 7:40 for the first, then 6:40 for the second to 9:30 for the sixth (estimated, not simulated).
   * The first is further than the second so that the biological scan (protocol.ts) can introduce the slime before it's near.
   * It varies a lot: daylight stops the slime spreading, and each landing has its own time of day.
   */
  pressure: { enabled: true, distances: [12, 9, 11, 12, 14, 15] },

  slime: {
    /** Slime vents on the map at the start. */
    startVents: 4,
    /** A new vent appears this often, in seconds. */
    newVentEvery: 600,
    /** Vents never appear closer than this many tiles to the Command Center. */
    minTilesFromStart: 20,
    /** Each vent's patch spreads by one tile this often, in seconds. Only into tiles in the dark: sunlight stops it spreading. */
    secondsPerTile: 1,
    /** The cold slows it: below `slowsFrom` degrees each move takes longer, and it stops at `stopsAt` (and never grows right up to ice). */
    cold: { slowsFrom: 12, stopsAt: 3 },
    /** Spreading uphill: each height step up makes the move take this many times longer on top (1 step up = 1 + 4 = 5 times as long). */
    uphillCost: 4,
    /** Spreading downhill takes this share of the time on flat ground (it also prefers going downhill). */
    downhillCost: 0.3,
    /**
     * How the slime looks on the map (slimeRender.ts): tubes along each patch's growth tree,
     * a solid band along its growing edge, and fine threads behind it (`threads`). Sizes are in tiles.
     * - vein, core: the tubes' colour, and the bright middle of thick ones; band: the growing
     *   edge (how deep it reaches in: bandDepth, 0 to 0.5); fill: a faint tint under it all (fillAlpha). (Zoomed out: `far`.)
     * - tubeWidth: the thickest trunk; minWidth: the finest tube. A tube is as thick as the
     *   tiles beyond it, full thickness from flowFull tiles.
     * - starve: tubes carrying fewer tiles than this vanish once starveAge tiles have grown
     *   since.
     * - jitter: how far each tile's point is shifted off its middle; smooth: how many times
     *   the points are smoothed (more = gentler bends).
     * - creepSeconds: how long a newly grown tile takes to fill in. reshapeEvery: the tubes are
     *   worked out again each time a patch has grown this many tiles.
     * - roughness: how ragged the slime's edge is. coldWidth, coldSpacing, twigEvery,
     *   twigLength: the tubes coming in from the cold poles.
     */
    look: {
      vein: '#c8d84a',
      core: '#eef39a',
      band: '#b6c944',
      bandDepth: 0.22,
      fill: '#6f8a26',
      fillAlpha: 0.18,
      tubeWidth: 0.42,
      minWidth: 0.05,
      flowFull: 300,
      starve: 3,
      starveAge: 150,
      jitter: 0.3,
      smooth: 3,
      creepSeconds: 4,
      reshapeEvery: 20,
      roughness: 0.5,
      coldWidth: 0.12,
      coldSpacing: 3,
      wobble: 0.14,
      pull: 0.06,
      twigEvery: 1.3,
      twigLength: [0.3, 0.9],
    },
    /**
     * The slime zoomed out (up to 16 screen pixels per tile): a stain in the ground, the tubes
     * as lines over it, and a faint light along the growing edge (seen best at night).
     * - stain, glow: how strong (0 to 1); stainColor, glowColor.
     * - branches: at the first zoom (pixels per tile, as in the zoom list) only trunks show, at
     *   the second every branch; in between they fade. trunk: how thick a tube must be to count
     *   as a trunk (tiles).
     * - globe: on the globe the tubes are too small to draw, so slime is the same stain with this
     *   much of their colour mixed in (0 = none, 1 = only it).
     */
    far: { stain: 0.3, stainColor: '#808e3a', glow: 0.1, glowColor: '#c8e254', branches: [4, 8], trunk: 0.2, globe: 0.12 },
    /**
     * A tile the slime has just grown onto: the slime's edge pushes forward onto it, like a
     * pool of liquid spreading (over look.creepSeconds). ease: how much it slows as it settles
     * (1 = an even pace); fps: how many times a second the edge moves.
     */
    spill: { ease: 1.6, fps: 20 },
    /**
     * Fine see-through threads growing out of the tubes and branches near the growing edge,
     * bending toward it, to show where the slime is moving (close up only; painted into the
     * pictures, so they cost nothing to draw).
     * - perTile: how many grow from each tile's length of tube right at the edge; fewer
     *   further back, down to none `reach` tiles behind it. length: tiles (shortest, longest).
     * - angle: degrees a thread turns off its tube (fewest, most). lean: how strongly it then
     *   bends toward the edge (0 = not at all, 1 = most). wobble: how much it wanders.
     * - color; alpha: how solid (0 to 1). most: about the most pieces a patch gets (a quarter
     *   tile each); over that, there are fewer everywhere.
     */
    threads: { perTile: 1.5, reach: 4, length: [0.6, 1.8], angle: [25, 60], lean: 0.5, wobble: 0.3, color: '#93a83a', alpha: 0.6, most: 12000 },
    /**
     * Smaller tubes branching off the tubes, and off those again (like a tree, or lightning):
     * worked out with the tubes, so they cost nothing to draw.
     * - chance: of a branch starting at each tile along a tube (near the growing edge; in the
     *   older slime only oldShare of that, past frontAge tiles grown since).
     * - depth: how many times branches fork again (1 = no forks). length: tiles, the first
     *   branch (shortest, longest); each fork is `shrink` as long and `thin` as thick.
     * - angle: degrees a branch turns away from the tube it grows out of (fewest, most); it
     *   leans `lean` of the way back toward the way the tube was going (0 = not at all).
     * - wobble: how much it wanders as it goes. width: the first branch's thickness, as a share
     *   of its tube's (never thinner than look.minWidth). most: the most pieces a patch gets.
     */
    twigs: { chance: 0.55, oldShare: 0.15, frontAge: 200, depth: 3, length: [1.2, 2.6], shrink: 1, thin: 0.8, angle: [31, 66], lean: 0.9, wobble: 0.3, width: 0.3, most: 15000 },
    /**
     * Surges of fluid along the tubes, like a heartbeat: a bulge of brighter, fatter tube runs
     * out from each vent (close up only, 32 pixels per tile or more).
     * - speed: tiles a second; every: tiles between one surge and the next along a tube;
     *   length: tiles a surge is long. bulge: how much fatter at its peak (0.8 = 80%);
     *   strength: how bright (0 to 1); color.
     * - minWidth: only tubes at least this thick (tiles) surge, so the finest stay still.
     * - fps: how many times a second it moves (drawing costs: lower is lighter). 0 = off.
     */
    surge: { speed: 1.1, every: 30, length: 6, bulge: 0.7, strength: 0.55, color: '#f6fab8', minWidth: 0.06, fps: 15 },
    /**
     * The on-screen warning when slime grows within `range` tiles of a building (the field station's
     * sensors); how long it shows, and how often it comes back: ui.alerts. Its sound plays at most once every
     * `soundEvery` seconds.
     */
    alert: { range: 8, soundEvery: 60 },
    /**
     * Slime senses heat and grows toward it (world.ts):
     * - reach: tiles out from a steaming geothermal vent that its heat can be sensed (around
     *   mountains and lakes, the way slime has to go).
     * - pull: how strongly growth is drawn toward that heat (0 = not at all).
     * - generatorBonus: a Geothermal Generator smells this many tiles closer than a bare vent.
     * - stationPull: a weak, map-wide pull toward the nearest building.
     * - feedBoost: a slime vent's patch grows this much faster for each geothermal vent it has
     *   covered (0.5 = 50%). A covered vent stops drawing other slime but keeps feeding its patch.
     * - feedFlow: how much thicker the tubes on the way to a covered vent are drawn.
     * - tries: how many spots of the patch it looks at each time it grows.
     */
    seek: { reach: 60, pull: 4, generatorBonus: 25, stationPull: 1.2, feedBoost: 0.5, feedFlow: 200, tries: 30 },
    /**
     * The slime lives off what pollutes the soil: the cleaner the soil, the hungrier it gets, and the straighter and faster it goes for
     * steaming vents and the station (`hunger` in recovery.ts).
     * - from: how clean the soil is when it starts (0.1 = 10%); at its most when the soil is all clean.
     * - pull, stationPull: what those of `seek` become by then. speed: how many times faster it grows by then.
     * - tip: the hungrier, the more often it looks for a way on from this many of its newest tiles, so it grows in fingers. tipShare: how
     *   often by then (below 1, or fingers in a dead end would never find another way).
     */
    hunger: { from: 0.1, pull: 12, stationPull: 20, speed: 2, tip: 40, tipShare: 0.7 },
    /** Hit points a building loses per second for each slime tile touching one of its sides. */
    damagePerSecond: 0.25,
    /** Seconds a building at 0 hit points stays overgrown (switched off; the Command Center is lost at once instead) before it starts being consumed. */
    overgrownTime: 300,
    /**
     * Slime cut off from every vent dies (wither.ts). perSecond: tiles each piece loses a second, from the cut
     * outward. rescuedHp: a building no living slime touches any more works again, with this share of its hit points.
     */
    wither: { perSecond: 2, rescuedHp: 0.25 },
    /** Seconds of being consumed before the building is destroyed for good. */
    consumeTime: 300,
    /**
     * How the slime over an overgrown building looks (overgrowth.ts; looks only, nothing here changes
     * the rules). Its tubes and bright edge have the colours in `look`.
     * - start: how much of the building is covered right away (0 to 1); all of it once overgrownTime is up.
     * - steps: how many times it's drawn a little further in that time, and again while being consumed.
     * - edge: how deep the bright edge is (pixels). tube: how thick its tubes are (tiles).
     * - film: the colour over the building; filmAlpha: how solid. Both: when overgrown, and when nearly consumed.
     * - thicken: how much thicker the tubes get by then (1 = twice as thick).
     */
    overgrowth: { start: 0.12, steps: 24, edge: 1.5, tube: 0.07, film: ['#6f8a26', '#3a4612'], filmAlpha: [0.3, 0.85] as [number, number], thicken: 0.8 },
  },

  /** Computer chips (their names and words are in src/lang/en.json, by id; so are those of techs, buildings and wrecks). Several of a kind on a building type add up; what they take off its output is multiplied (0.8 x 0.8), and what they save in upkeep stops at upkeep.mostSaved. */
  chips: {
    cluster: {
      strength: 0.03,
      most: 8,
      researchCost: { energy: 600, metal: 1200, water: 3400 },
      researchTime: 60,
    },
    learning: {
      strength: 0.3,
      perMinute: 0.01,
      moreUpkeep: 0.2,
      researchCost: { energy: 1200, water: 600, food: 3400 },
      researchTime: 60,
    },
    armoured: {
      strength: 1,
      lessOutput: 0.2,
      researchCost: { energy: 1200, metal: 3400, food: 600 },
      researchTime: 60,
    },
    efficient: {
      strength: 0.3,
      lessOutput: 0.1,
      researchCost: { metal: 800, water: 3400, food: 1200 },
      researchTime: 60,
    },
    // (Cryophile. Twice the heat one's: the cold itself halves a building's speed, so each is worth 30% too.)
    insulated: {
      strength: 0.6,
      below: 0,
      researchCost: { metal: 700, food: 500 },
      researchTime: 60,
    },
    // (Thermophile. Over weather.harm.hotFrom the building also loses hit points.)
    heatshield: {
      strength: 0.4,
      above: 30,
      researchCost: { metal: 2400, food: 600 },
      researchTime: 60,
    },
    // (For anything that flies or works by itself: only the Salvagers' drones so far.)
    capacitor: {
      strength: 1,
      flight: 0.15,
      only: ['salvager'],
      researchCost: { energy: 900, metal: 800 },
      researchTime: 60,
    },
    // (Lets each Salvager switch its drones to defending: drones.defend.)
    sentinel: {
      strength: 1,
      only: ['salvager'],
      limit: 1,
      needs: { burned: 300, expeditions: 6 },
      researchCost: { energy: 25000, food: 12500 },
      researchTime: 240,
    },
  } satisfies Record<ChipKind, ChipDef>,
  /** One-off research in the lab that unlocks things. */
  techs: {
    storage1: {
      sprite: 'building.depot',
      researchCost: { metal: 700, energy: 600 },
      researchTime: 60,
      storageBonus: 0.5,
    },
    geothermal: {
      sprite: 'building.geo',
      researchCost: { metal: 3200, energy: 800, water: 2400 },
      researchTime: 90,
    },
    storage2: {
      sprite: 'building.tank',
      researchCost: { metal: 4200, energy: 2800, water: 1800 },
      researchTime: 120,
      needs: 'storage1',
      storageBonus: 0.5,
    },
    storage3: {
      sprite: 'building.silo',
      researchCost: { metal: 8400, energy: 5600, water: 3600 },
      researchTime: 240,
      needs: 'storage2',
      storageBonus: 1,
    },
    // (The two polar ones come back with Biomass.)
    polar1: {
      later: true,
      sprite: 'building.tank',
      researchCost: { metal: 30000, energy: 30000, water: 10000 },
      researchTime: 600,
      needs: 'storage2',
      coldBonus: 0.3,
    },
    polar2: {
      later: true,
      sprite: 'building.tank',
      researchCost: { metal: 20000, energy: 20000, water: 8000, food: 4000 },
      researchTime: 360,
      needs: 'polar1',
      coldBonus: 2,
    },
    storage4: {
      sprite: 'building.battery',
      researchCost: { metal: 50000, energy: 50000, water: 24000, food: 24000 },
      researchTime: 480,
      needs: 'storage3',
      storageBonus: 1.5,
    },
    climate: {
      sprite: 'building.climate',
      researchCost: { metal: 2500, energy: 2500, water: 800 },
      researchTime: 150,
      needs: 'geothermal',
    },
    airChemistry: {
      sprite: 'building.scrubber',
      researchCost: { metal: 2500, energy: 2500, water: 1000 },
      researchTime: 150,
      needs: 'geothermal',
    },
    soilEcology: {
      sprite: 'building.soilRemediator',
      researchCost: { metal: 3000, water: 2500, food: 2500 },
      researchTime: 180,
      needs: 'airChemistry',
    },
    waterTreatment: {
      sprite: 'building.lakeRestorer',
      researchCost: { metal: 35000, energy: 25000, water: 2500, food: 80000 },
      researchTime: 280,
      needs: 'geothermal',
    },
    planetaryClimate: {
      sprite: 'building.siphon',
      researchCost: { metal: 20000, energy: 80000, water: 24000, food: 120000 },
      researchTime: 480,
      needs: 'climate',
    },
    circulation: {
      sprite: 'building.lakeRestorer',
      researchCost: { metal: 30000, energy: 30000, water: 15000, food: 10000 },
      researchTime: 480,
      needs: 'waterTreatment',
    },
    droneRange1: {
      sprite: 'building.salvager',
      researchCost: { metal: 900, energy: 700 },
      researchTime: 60,
      droneRange: true,
    },
    droneRange2: {
      sprite: 'building.salvager',
      researchCost: { metal: 3000, energy: 2400, water: 600 },
      researchTime: 150,
      needs: 'droneRange1',
      droneRange: true,
    },
    droneRange3: {
      sprite: 'building.salvager',
      researchCost: { metal: 9000, energy: 7000, water: 2000, food: 1500 },
      researchTime: 300,
      needs: 'droneRange2',
      droneRange: true,
    },
    droneSpeed1: {
      sprite: 'building.salvager',
      researchCost: { metal: 1400, energy: 1400 },
      researchTime: 90,
      droneSpeed: 0.3,
    },
    droneSpeed2: {
      sprite: 'building.salvager',
      researchCost: { metal: 6000, energy: 6000, water: 1500 },
      researchTime: 240,
      needs: 'droneSpeed1',
      droneSpeed: 0.3,
    },
    droneCarry1: {
      sprite: 'building.salvager',
      researchCost: { metal: 1000, energy: 900 },
      researchTime: 75,
      droneCarry: 0.5,
    },
    droneCarry2: {
      sprite: 'building.salvager',
      researchCost: { metal: 4500, energy: 4000, water: 1000 },
      researchTime: 210,
      needs: 'droneCarry1',
      droneCarry: 0.5,
    },
  } satisfies Record<TechKind, TechDef>,

  /** Each chip researched makes the next one of the same kind cost this much times more. */
  researchCostGrowth: 1.5,
  /** Chip slots each building type starts with. */
  startChipSlots: 1,
  /**
   * More chip slots for a building type (kept from one expedition to the next, like chips):
   * shown: how many slots each type shows in the Cortex (those not open yet are dark).
   * resourcesFor2nd: the 2nd opens once that type has made this many resources in all (any kind
   * together, in all expeditions; not what's lost to full storage).
   * tierFor3rd: the 3rd opens the first time one of that type is upgraded to this tier. The rest have no way to open yet.
   */
  chipSlots: { shown: 5, resourcesFor2nd: 250000, tierFor3rd: 5 },

  save: {
    /** Seconds between automatic saves (it also saves when the tab is closed or hidden). */
    autosaveEvery: 180,
    /** Minutes between backups: the previous save is copied into a backup. */
    backupEveryMinutes: 30,
    /** How many backups to keep (the oldest is dropped). */
    backupsKept: 3,
  },

  /** The planet's history for graphs (history.ts): a row each spin. most: rows kept; past that, every other older one is left out (600 rows take about 60 KB in each save). opensAfter: expeditions to finish before the Archive shows it (until then: how many so far); cardAfter: the same for its status card. */
  history: { most: 600, opensAfter: 6, cardAfter: 1 },

  newBuild: {
    /** Minutes between looks for a newer published build (it also looks when the player comes back to the page). */
    lookEveryMinutes: 5,
    /** Seconds between saving and loading the new build: long enough to read that it's saving. */
    waitSeconds: 1,
    /**
     * This build is too old to go on with safely (critical-update.json): the game is saved and stands still behind the
     * "connection lost" screen (ConnectionLost.tsx), then restarts. countdown: seconds until it does by itself. dark: how
     * black the layer over the game is (0 to 1). warnSeconds: how long the warning shows first, over the game. The rings, how long the button is held (returningSeconds), the glitch
     * and the orange pulse are those of ui.welcome, globe.reveal.glitch and ui.resourceBar (glow, pulseSeconds).
     */
    critical: { countdown: 30, dark: 0.9, warnSeconds: 4 },
    /**
     * A newer build, but this one is still safe: an announcement that stays, and opens the same screen without the glitch,
     * with a button to go on. low, high: how well the rings line up (0 to 1; within 0.6 to 0.85 only the notes of
     * modem.ts are heard), drifting to somewhere new every driftSeconds or so.
     */
    optional: { dark: 0.7, low: 0.68, high: 0.82, driftSeconds: 1.2 },
  },

  /** The sets of chip pictures offered in Options, the usual one first. Each picture's manifest name is chip.<set>.<kind>. */
  chipPictures: ['molecules', 'icons', 'curves'] as ChipPictures[],

  /** The interface sizes offered in Options (1 = 100%, the default). */
  uiScales: [0.5, 0.75, 1, 1.25],

  /**
   * Frame rate limits offered in Options (frames drawn per second). The first is the default,
   * except on touch screens (phones and tablets): touchFrameCap, to save battery.
   * (They divide evenly into 60 and 120 Hz screens, so every frame shows equally long.)
   */
  frameCaps: [60, 30, 15],
  touchFrameCap: 30,
  /** While the view moves, or the player touches anything (and this many seconds after), at least this many frames per second whatever the limit. */
  frameBoost: { fps: 30, seconds: 1 },

  /**
   * The Command Center's console (CommandWindow.tsx; tried out in previews/command-center/): its list of messages. Sizes are
   * pixels at 100% interface size.
   */
  console: {
    /** The most messages kept (the oldest go first). */
    keep: 200,
    /** How wide the window is, on computers. */
    width: 680,
    /** How many lines are in view. */
    lines: 9,
    /** How long its settings take to slide in, in seconds. */
    slideSeconds: 0.3,
    font: 11,
    /** How solid the console's background is (0 = see-through, 1 = solid): the planet shows through the rest. */
    solid: 0.7,
    color: '#5ff4ff',
    warnColor: '#ffb050',
    /** The old tube screen look over the console's text, switched on and off in the console's settings or in Options. */
    crt: {
      /** Starts on (the player's choice in Options is remembered). */
      enabled: true,
      /** How dark the scanlines are (0-1). */
      scanlines: 0.14,
      /** How strong the colour stripes are (0-1; the picture ui.crt-mask). */
      stripes: 0.2,
      /** How far the letters glow, in pixels. */
      glow: 5,
      /** Red and blue fringes beside the letters, in pixels. */
      fringe: 0.4,
      /** Darker corners (0-1). */
      corners: 0.65,
      /** A band rolling slowly down the screen, this much brighter (0-1). */
      band: 0.08,
    },
  },

  /**
   * The boot console: cyan text that types itself out while the planet loads in on the globe
   * (globe.reveal), then folds to one line with a welcome for the commander, then closes.
   * Its words are in src/lang/en.json, chosen from by bootText.ts. Times in seconds.
   * lines: the boot lines are spread over the reveal, minus this much at the end.
   * shown: most lines on screen at once (older ones scroll away).
   * decode: a line of statistics shows noise for `wait`, then its numbers come clear, a digit every `digit`.
   * hold: how long it all stays after the planet has loaded in.
   * fold: how long it takes to fold to one line; welcome: how long the welcome stays.
   * overlap: how many of its lines lie over the planet's lower edge, where that leaves orbiterGap (screen points)
   *   below the orbiter; if not, it starts lower. width: its frame's (rem; narrower on phones).
   * narrow: on upright phones it starts `gap` (screen points) below the planet instead, and shows at most `shown` lines.
   */
  bootConsole: { endEarly: 1.5, shown: 12, decode: { wait: 0.35, digit: 0.09 }, hold: 1, fold: 0.5, welcome: 3, overlap: 3, orbiterGap: 12, width: 26, narrow: { gap: 32, shown: 10 } },

  /**
   * The console when an expedition ends (the boot console's looks): seconds between lines, how long the
   * upload counts up, the pause before the orbiter answers, and how long the answer stays.
   */
  signalConsole: { lineSeconds: 0.9, uploadSeconds: 3, pauseSeconds: 1.8, holdSeconds: 2.2 },

  /**
   * The restoration protocol, a checklist (protocol.ts, Protocol.tsx). steps: how many of each building to put up, in the
   * order they're recommended (none is required). scans: seconds each takes on a new planet, all at the same time.
   */
  protocol: {
    steps: { solar: 2, salvager: 1, depot: 1 },
    scans: { bio: 60, air: 120, land: 180, water: 240 },
    /** Goals for air, soil and water together (goals.ts; 0.25 = 25% restored): when they count as begun, and the marks after that. */
    begun: 0.01,
    marks: { quarter: 0.25, half: 0.5, most: 0.75 },
  },

  /**
   * The ship's Command Centers: how many it holds, and how long it takes to print a new one (one
   * at a time) before any upgrades (orbiter.spokes.fabrication: down to 10 minutes). A lost Command Center
   * can only be replaced by one that's ready.
   * - recycled: stripping all the ruins an expedition left behind makes this much of a new Command Center, whatever they
   *   hold in metal (under 1, so leaving a field station on purpose never pays).
   */
  rack: { size: 6, printSeconds: 3600, recycled: 0.5 },

  /**
   * Resonance (resonance.ts): what the lasers learn about a lifeform by burning it, in all expeditions together.
   * - levels: the milestones. from: sectors burned in all; energy: what a shot uses (the laser waits until the field
   *   station has that much); doubleEvery: every so many shots, one burns a second sector too (0: never).
   * - losses: a Command Center lost to it counts as this many burned, the first `most` times.
   */
  resonance: {
    /** Shots it takes to seal a slime vent, once that's possible (the last of orbiter.spokes.laser). They stay counted on the vent. */
    sealShots: 10,
    levels: [
      { from: 0, energy: 1000, doubleEvery: 0 },
      { from: 25, energy: 800, doubleEvery: 0 },
      { from: 100, energy: 600, doubleEvery: 4 },
      { from: 300, energy: 450, doubleEvery: 4 },
      { from: 800, energy: 300, doubleEvery: 4 },
      { from: 2000, energy: 200, doubleEvery: 4 },
    ],
    losses: { burned: 15, most: 5 },
  },

  /**
   * When the Command Center says that the expedition is getting nowhere (stalemate.ts):
   * - stillSeconds: nothing was built, upgraded or researched for this long; and shots took at least shotShare of the
   *   energy made over about the last overSeconds; and less than energyBelow of what can be stored is there.
   * - againSeconds: if that's still so this much later, it recommends ending the expedition.
   */
  stalemate: { stillSeconds: 360, shotShare: 0.5, overSeconds: 300, energyBelow: 0.5, againSeconds: 300 },

  /**
   * The orbiter's upgrades (orbiter.ts; the wheel in OrbiterWindow.tsx), bought between expeditions with
   * Telemetry and kept for good, on every planet.
   */
  orbiter: {
    /**
     * The Telemetry an expedition pays when it ends, added together and rounded down.
     * Each is (amount / per) to the power of `power`. Below a power of 1 they grow more slowly the more there is, so waiting pays little:
     * - time: spins (days on the planet: day.length) it lasted. 1 spin pays 1.5, 4 pay 3.7, 18 pay 10, 68 pay 23.
     * - gathered: resources gathered. 6,000 (about 5 minutes) pays 1, 100,000 6, 1 million 24, 122 million 343.
     * - cleared: slime tiles shot by the laser (enemies from waves are meant to count here too).
     * - restored: how much of the Recovery Index it added (0.01 = 1%): each 1% pays the same, so a whole planet pays 100.
     */
    award: {
      time: { per: 0.54, power: 0.65 },
      gathered: { per: 3000, power: 0.55 },
      cleared: { per: 25, power: 0.65 },
      restored: { per: 0.01, power: 1 },
    },
    /** Paid on top, once ever, by the expedition that first does it. */
    firsts: {
      chip: { pays: 1 },
      tech: { pays: 1 },
      tier5: { pays: 2 },
      tier10: { pays: 4 },
      hour: { pays: 3 },
    },
    /** Repairs: buildings within this many tiles of the Command Center (itself too) mend faster. */
    repairRange: 6,
    /** The Command Center's own salvage drone: how far it reaches (tiles). */
    droneRange: 10,
    /** The laser's beam: how long it shows (seconds) and its colours, middle first. */
    laser: { beamSeconds: 0.35, colors: ['#fff4d8', '#ffb050', '#ff6a2a'] },
    /** Orbital survey: from its first level, slime is reported from this many tiles further away (slime.alert.range). */
    surveyAlert: 6,
    /**
     * Biopower: from this tier up, each of these buildings also burns some of its biomass, with a little
     * more water, for energy. Per income cycle at tier 1: food and energy (the spoke's value) grow
     * with outputGrowth like what it makes, water with upkeep.growth. At tier 3 with the first level:
     * 23 of its 113 biomass and 6 water make 18 energy.
     */
    biopower: { building: 'bio' as BuildingType, fromTier: 3, food: 10, water: 2 },
    /** With a choice of landing sites: at least this many tiles between them. */
    siteSpacing: 60,
    /**
     * The spokes of the wheel, clockwise from the top at equal angles (add one and they all move
     * over). Each level: its price, `value` (what the spoke does once it's bought, not on top of
     * the level before). Their words: names.ts.
     */
    spokes: {
      // value: hit points added to the Command Center.
      hull: {
        icon: 'icon.orbiter.hull',
        levels: [
          { cost: 3, value: 100 },
          { cost: 8, value: 250 },
          { cost: 20, value: 400 },
          { cost: 45, value: 600 },
          { cost: 90, value: 900 },
        ],
      },
      // value: how many times faster things mend (within repairRange).
      repair: {
        icon: 'icon.orbiter.repair',
        levels: [
          { cost: 2, value: 1.5 },
          { cost: 6, value: 2 },
          { cost: 15, value: 3 },
          { cost: 35, value: 4 },
        ],
      },
      // value: how fast switched-off and cut-off buildings decay, as a share of upkeep.decayPerSecond. reserve: seconds that buildings
      // without a route to the Command Center (connection.ts) keep running.
      standby: {
        icon: 'icon.orbiter.standby',
        levels: [
          { cost: 6, value: 0.5 },
          { cost: 12, value: 0.5, reserve: 30 },
          { cost: 18, value: 0, reserve: 30 },
        ],
      },
      // Climate Regulators can be set to automatic. value: seconds they go on after the danger has passed.
      automation: {
        icon: 'icon.orbiter.automation',
        levels: [{ cost: 25, value: 10 }],
      },
      // value: tiles added to how far from the Command Center you can build, and to its light.
      reach: {
        icon: 'icon.orbiter.reach',
        levels: [2, 3, 5, 8, 13, 21, 34].map((cost, i) => ({
          cost,
          value: i + 1,
        })),
      },
      // value: tiles added to how far from every other building you can build (buildRange.radius).
      relay: {
        icon: 'icon.orbiter.relay',
        levels: [5, 12, 28, 60].map((cost, i) => ({
          cost,
          value: i + 1,
        })),
      },
      // The Command Center's laser. value: seconds between shots. tiles: how far it reaches. energy: how many times Resonance's
      // price a shot takes (not the drones': theirs never rises). seals: shots can seal slime vents from then on, the
      // drones' too (resonance.sealShots). burned: slime sectors burned in all it takes first.
      laser: {
        icon: 'icon.orbiter.laser',
        levels: [
          { cost: 5, value: 15, tiles: 5, energy: 1 },
          { cost: 12, value: 14, tiles: 6, energy: 1.1 },
          { cost: 28, value: 12, tiles: 7, energy: 1.3 },
          { cost: 60, value: 10, tiles: 8, energy: 1.5 },
          { cost: 110, value: 8, tiles: 9, energy: 1.75 },
          { cost: 160, value: 7, tiles: 9, energy: 2, seals: true, burned: 800 },
        ],
      },
      // value: more starting resources, as a share of what the field station can hold.
      cargo: {
        icon: 'icon.orbiter.cargo',
        levels: [
          { cost: 2, value: 0.1 },
          { cost: 6, value: 0.2 },
          { cost: 15, value: 0.3 },
          { cost: 35, value: 0.4 },
        ],
      },
      // value: how much less prices grow (0.1 = 10% less of what's above 1 in buildCostGrowth, costGrowth and
      // upgradeCostGrowth). Keep upgradeCostGrowth above outputGrowth: at 0.25, 2.5 becomes 2.1.
      economy: {
        icon: 'icon.orbiter.economy',
        levels: [4, 10, 24, 50, 95].map((cost, i) => ({
          cost,
          value: 0.05 * (i + 1),
        })),
      },
      // value: the energy it makes (see orbiter.biopower).
      biopower: {
        icon: 'icon.orbiter.biopower',
        levels: [
          { cost: 5, value: 8 },
          { cost: 14, value: 14 },
          { cost: 32, value: 20 },
        ],
      },
      // value: its load, as a share of a Salvager drone's.
      drone: {
        icon: 'icon.orbiter.drone',
        levels: [
          { cost: 4, value: 0.5 },
          { cost: 12, value: 0.75 },
          { cost: 30, value: 1 },
        ],
      },
      // value: how long printing takes, as a share of rack.printSeconds. (Any level: it goes on while the game is closed.)
      fabrication: {
        icon: 'icon.orbiter.fabrication',
        levels: [
          { cost: 3, value: 1 },
          { cost: 9, value: 1 / 3 },
          { cost: 25, value: 1 / 6 },
        ],
      },
      // value: how many more Research Laboratories a field station may have (on top of maxCount). Each runs one project.
      labs: {
        icon: 'icon.orbiter.labs',
        levels: [
          { cost: 35, value: 1 },
          { cost: 150, value: 2 },
        ],
      },
      // value: how many landing sites there are to choose from.
      survey: {
        icon: 'icon.orbiter.survey',
        levels: [
          { cost: 2, value: 1 },
          { cost: 10, value: 2 },
          { cost: 28, value: 3 },
        ],
      },
    },
  },

  /**
   * How the on-screen interface looks (Options → Look settings → Interface tunes these live).
   * Sizes are pixels at 100% interface size (they grow and shrink with it).
   */
  /**
   * Thermal View (click the temperature readout): every tile on screen tinted by its temperature,
   * updated every ui.temperature.seconds. On the map and the globe.
   * - opacity: how strongly the tint covers the ground (0 to 1).
   * - colours: coldest first, hottest last. Also a picture, public/assets/ui/thermal-scale.png
   *   (one pixel each, cold on the left): edit it, then run `node tools/thermal-colours.mjs` to
   *   read it back in here (`--image` makes the picture from these instead).
   * - anchors: which colour (1 = the first) shows at which temperature (degrees, freezing at 0);
   *   in between, the colours spread out evenly, and past the ends they stay the end colours.
   *   The middle ones are pinned to people and water (freezing, mild, warm, hot = too hot for
   *   people); stretch coldest and hottest for planets with extremes (Venus: 460, Neptune: -200).
   */
  thermal: {
    opacity: 0.6,
    anchors: {
      coldest: { degrees: -60, colour: 1 },
      freezing: { degrees: 0, colour: 20 },
      mild: { degrees: 15, colour: 26 },
      warm: { degrees: 25, colour: 27.5 },
      hot: { degrees: 40, colour: 34 },
      hottest: { degrees: 90, colour: 38 },
    },
    colours: [
      '#e5f0ff', '#ddeafa', '#d3e2f6', '#cbdcf4', '#bfd4ed', '#b9cdeb', '#aec6e6', '#a7bfe2',
      '#9db8df', '#93b1d7', '#8aa5ce', '#7f9bc4', '#7590b9', '#607ba6', '#56719c', '#4d6591',
      '#415c87', '#395180', '#2e4775', '#25426f', '#245077', '#265b80', '#26678a', '#287594',
      '#438090', '#638d88', '#869a83', '#aba97c', '#c3ac76', '#c19d60', '#c38a52', '#bf704d',
      '#af4d4c', '#9f294c', '#87203e', '#6e1631', '#570c25', '#3e0216',
    ],
  },
  ui: {
    /**
     * The planet's average temperature (at the top right), updated every `seconds`. In
     * Thermal View, the temperature beside the cursor is the average of the tiles within
     * `around` tiles of it (1 = 3x3 = 9 tiles). Freezing is 0.
     */
    temperature: { seconds: 1, around: 1 },
    /**
     * The status card: a picture to save or share (the Archive's first tab; statusCard.ts). Sizes in its own pixels.
     * - edge: free space beside the words; head: height of the names' place at the top.
     * - margin: free sectors round the field station; mostPx: a sector is never larger than this.
     * - corner: the planet in the corner, in % of the card's width; gap: its distance from the edges.
     * - stationSun, planetSun: where the sun is, in degrees east of what's in the middle (below 0: west, so the light comes from the left).
     * - patience: seconds it may take to draw before it's used as it is.
     * - appear: in seconds. The Recovery Index's bars fill one after another (stagger), each in `bar`; then the numbers come clear out of
     *   noise, starting at `numbers`, each `each` after the one before (at bootConsole.decode's pace).
     */
    statusCard: {
      width: 1080,
      height: 1350,
      edge: 56,
      head: 150,
      margin: 2,
      mostPx: 112,
      corner: 24,
      gap: 28,
      stationSun: -25,
      planetSun: -51,
      patience: 6,
      appear: { bar: 1.6, stagger: 0.15, numbers: 1, each: 0.16 },
      longestName: 24,
      colours: { text: '#e8eef5', dim: '#8a96a2', accent: '#4ad0e0', back: '#0b0f16', line: '#2c3a4c' },
      /** The plan shown in its place until it's made (blueprint.ts). pixel: how many of the card's pixels one of its own is. */
      blueprint: { pixel: 6, colours: { paper: '#081a2c', grid: '#123450', line: '#2e7296', bright: '#4ad0e0' } },
    },
    /**
     * The clock at the top right: the sky over the Command Center (DayClock.tsx). Sizes are its own
     * pixels (it's 40 across), at 100% interface size.
     * - fromTilePx: shown from this zoom in (pixels per tile); further out, day and night can be seen on the planet itself.
     * - night: the night sky. sun: the sun, before sun.hue shifts it. sunInSky: how much of the
     *   sun's colour is in the white day sky (0.2 = 20%).
     * - sunSize: the sun's radius; sunPath: the radius of its circle round the clock's middle.
     * - pivot: how far down from the clock's top the point is that the sky turns round (further down:
     *   longer full days and nights). dusk: how far the blend reaches to each side of the
     *   line between day and night; duskSteps: in how many steps.
     * - lampDay, lampNight: the Command Center's lights. steps: how many times a day it's redrawn.
     */
    clock: {
      fromTilePx: 32,
      night: '#4a2a8c',
      sun: '#ffb84c',
      sunInSky: 0.2,
      sunSize: 3.4,
      sunPath: 13.4,
      pivot: 40.6,
      dusk: 7,
      duskSteps: 6,
      lampDay: '#9e5c2c',
      lampNight: '#ffa028',
      steps: 360,
    },
    /** How much of the screen the drawer at the top covers when it's open (0.75 = 75%; at most, on bigger screens). */
    drawer: { height: 0.75 },
    /**
     * The line of resources along the top: the bar between what's held and what fits. fill: what's held;
     * gain and loss: what the next income will add or take away. pip and pipOff: the marks under
     * them that count down to the next income, lit and not yet lit.
     */
    resourceBar: {
      height: 3,
      background: '#3a3d42',
      fill: '#aab4be',
      gain: '#5ae06a',
      loss: '#ff5050',
      pip: '#4ad0e0',
      pipOff: '#2c3642',
      /** A full resource's amount glows in this colour, once every pulseSeconds. */
      glow: '#ffb050',
      pulseSeconds: 1,
    },
    /**
     * Far orbit: the expeditions' statistics round the planet, in level text: above it and at its
     * sides (or, on upright phones, below it). Text size, space between the lines (times the text size), and between the planet and
     * the text above and below it (gap) or at its sides (sideGap); the colours of the labels, the numbers
     * and the headings; and the space between the headings' letters (titleSpacing, times the
     * text size: 0.2 = 20%). (The text shrinks if it wouldn't fit the screen.) The current expedition's are
     * brought up to date every updateSeconds.
     */
    orbitStats: { updateSeconds: 5, font: 12, lineHeight: 1.35, gap: 18, sideGap: 56, labelColor: '#4ad0e0', valueColor: '#ffffff', titleColor: '#ffb050', titleSpacing: 0.2 },
    /**
     * The tally: when an expedition has ended, a salvage drone brings its numbers in and adds them
     * to the program's (OrbitStats.tsx; its timetable is in tally.ts). A click or tap skips it.
     * - seconds: how long it all takes. droneScale: screen pixels per art pixel of the drone and
     *   its sparks; awayScale: its size at the orbiter (0.5 = half). arc: how high its path across
     *   bows (pixels); sway: how far it drifts while it hovers.
     * - chevrons: marks beside the numbers that beat the expedition before: bronze for any
     *   amount, silver from silverAt better (0.5 = 50%), gold from goldAt better (1 = double).
     */
    tally: {
      seconds: 10,
      droneScale: 2,
      awayScale: 0.5,
      arc: 12,
      sway: 2,
      chevrons: { silverAt: 0.5, goldAt: 1, bronze: '#c9824a', silver: '#c4d0dc', gold: '#ffd24a' },
    },
    /**
     * Arrows at the edge of the screen toward each warning's spot (slime, heat, cold) while it's out of view:
     * how long each stays after the warning was last raised, how long it then takes to fade, how far
     * in from the edge it is, its size (pixels), and its colour.
     */
    alertArrows: { seconds: 10, fadeSeconds: 1, inset: 22, size: 24, color: '#ff4a3a' },
    /**
     * Warnings about something dangerous coming near (slime; enemies later): each stays for `seconds`. The same patch is only
     * warned about again once it's `closer` tiles nearer than last time (or right next to a building), or after remindSeconds.
     */
    alerts: { seconds: 8, closer: 2, remindSeconds: 120 },
    /** The popup about something that takes more than the station can store: how long it stays, and how long until the same thing is mentioned again (seconds). */
    storageAlert: { seconds: 8, remindSeconds: 300 },
    /** The zoom on the right (ZoomTether.tsx): pixels between two levels (at 100% interface size), and how long a level's name stays before it fades (seconds). */
    zoomTether: { gap: 20, nameSeconds: 2 },
    /**
     * Announcements (a chip or technology finished, a chip slot opened), apart from the warnings:
     * how long each stays (seconds), how many show at most (the oldest go first), and their colour.
     */
    announcements: { seconds: 20, most: 3, color: '#4ad0e0' },
    /** The clock over a chip that's charging up, and over a locked chip slot that's on its way to opening: its colour, and how solid it is (0 to 1). */
    chipClock: { color: '#40e8ff', opacity: 0.35 },
    /**
     * The Cortex, the column where chips are fitted (Cortex.tsx; tried out in previews/chip-rack/). It has as many sides as
     * there are building types that take chips.
     * - turnSeconds: about how long it takes to turn to the next side; overshoot: how far it goes past first (share of a side).
     * - its colours: lineColor, litColor: circuit lines, and those from a fitted chip; solderColor, socketColor: the points where
     *   they start, and what the building sits in; sparkColor: the sparks along them.
     * - volume: of a side going past, snapping into place, fitting and removing a chip, and the background (0 to 1).
     * - hull: the music in there, as if through the ship's hull: only tones up to `high` (hertz) come through, `level`: how
     *   loud, `echo`: how much a large room rings with it (0 to 1).
     */
    cortex: {
      turnSeconds: 0.3,
      overshoot: 0.14,
      lineColor: '#24443a',
      litColor: '#2aa0b0',
      solderColor: '#3d6a56',
      socketColor: '#0a1412',
      sparkColor: '#8af4ff',
      volume: { turn: 0.75, snap: 0.1, fit: 0.8, remove: 0.8, background: 0.3 },
      hull: { high: 280, level: 0.9, echo: 0.25 },
    },
    /**
     * Going from one room of the orbiter to another (ShipRooms.tsx; picked on previews/orbiter-rooms/): how long it takes,
     * how far it goes past before it settles (a share of the way), and how loud the door is (0 to 1).
     */
    ship: { moveSeconds: 0.4, overshoot: 0.03, doorVolume: 0.7 },
    /**
     * The Archive, in the orbiter (archiveGraph.ts; picked on previews/archive/).
     * - pixel: how large its pixels are (screen points). lately: how many spins "last" shows.
     * - stripes: the colours of recovery, from nothing to all of it, in this many flat steps.
     * - made, used: the bars of what was made and used. mark: the line at the spin pointed at. shade: behind every other expedition.
     * - words, names, bright: its texts. axis, grid: its lines.
     */
    archive: {
      pixel: 2, lately: 50, steps: 10,
      stripes: ['#0e1e2c', '#1c768c', '#aafaff'],
      made: '#199e70', used: '#d95926', mark: '#ffb050', shade: '#0e1b28',
      words: '#8a96a2', names: '#c0cad6', bright: '#ffffff', axis: '#24384a', grid: '#122230',
      // (The circle while it's still gathering data: across and thickness, in large pixels; and the space between its parts: even numbers, or the edges get ragged.)
      ring: { size: 64, width: 8, gap: 4, empty: '#3a4656', full: '#4ad0e0' },
    },
    /** Resource amounts roll up to a higher number like an odometer, over this many seconds (going down is instant). */
    odometer: { seconds: 0.6 },
    /**
     * Telemetry, in the orbiter: the size of each upgrade on the wheel, and from one to the next along
     * a spoke; and the colours of the spokes, of upgrades you have, and of ones you can buy. holdSeconds: how long to press and hold an upgrade to buy it;
     * on touch screens a ring round it shows the time left too, clear of the finger: ring (its size across) and ringWidth.
     */
    orbiter: { holdSeconds: 5, ring: 104, ringWidth: 8, node: 32, step: 38, spokeColor: '#4a5a6c', ownedColor: '#ffb050', buyColor: '#7dff8a', paidColor: '#4ad0e0' },
    /**
     * Between expeditions, round the ship: the space (screen pixels, at every interface size) from its
     * hull to the Telemetry line above it, and to the Deploy button (or the landing sites) below it.
     */
    landing: { gap: 30 },
    /**
     * The welcome screen (WelcomeScreen.tsx; tried out in previews/welcome-rings/): a search among several weak
     * signals, then two rings, the size of the planet in far orbit. A change shows the next time the game is opened.
     * - starBalls: how many of the sky's star balls show behind it (sky.layers, nearest first). starTwinkle: how much they
     *   twinkle, against orbit (0: not); starTurn: how fast they turn round the planet's place (1: once in 5 minutes, 0: still);
     *   starFps: how many times a second they're redrawn for both. warpSeconds: how long they take to come out of warp when the
     *   game opens (0: they're simply there); warpSpeed: how fast it starts; warpStreak: seconds of their way each streak shows.
     * - signals: how many there are (1: only the real one). standsOut: how much stronger the real one is (0 to 1).
     *   They begin to appear signalWait seconds after the stars have stopped, one after another, each over signalFade seconds.
     *   Then each swells and dims, once in about signalPulse seconds, sending out a ripple each time; signalDim: how far the weak
     *   ones dim in between (0 to 1; the real one less). signalGlow: how strong their glow is; signalReach: how far it goes (1: the
     *   ring of specks). signalFps: how many times a second they're redrawn; signalSpecks: how often each speck
     *   moves somewhere else, times a second.
     * - modemVolume: how loud the modem is while the rings are moved (modem.ts).
     * - apart: how far apart the rings wait (1: each a whole planet's radius from the middle).
     * - alignSeconds: how long the button is held to bring them together; returningSeconds: for a returning player.
     *   (4.5: long enough to hear each part of the modem's sound, modem.ts.) driftBack: let go early, how fast
     *   the rings drift apart again, against that (1: as fast as they came).
     * - snap: how close they must be to turn white and connect when let go (screen points, each ring).
     * - jitter: how ragged they are. peaks, peakHeight: the wave they clear up into. ringOffset: bigger or smaller than the planet (points).
     * - farColor, nearColor: far apart, and close.
     * - holdSeconds: the white ring by itself; fadeSeconds: fading as the planet appears (in far orbit, where the view stays).
     * - the planet's name, once connected: after nameDelay it glides from the words to just above the planet in nameSeconds and
     *   grows to nameWidth (share of the screen's shorter side), stays for nameHold, then fades while the
     *   startup log runs (gone as it folds). nameGap: the space between them (share of the planet's radius).
     */
    welcome: { starBalls: 2, starTwinkle: 2.7, starTurn: 0, starFps: 20, warpSeconds: 5, warpSpeed: 60, warpStreak: 0.1, signals: 6, signalWait: 0, signalFade: 2.5, signalPulse: 5, signalDim: 0.7, signalGlow: 0.25, signalReach: 5, signalFps: 30, signalSpecks: 2, standsOut: 0.3, modemVolume: 0.5, apart: 0.9, alignSeconds: 4.5, returningSeconds: 0.8, driftBack: 1.2, snap: 6, jitter: 2, peaks: 24, peakHeight: 0.04, ringOffset: 0, farColor: '#ff9632', nearColor: '#5ff4ff', holdSeconds: 0.8, fadeSeconds: 1.2, nameWidth: 0.9, nameDelay: 0.2, nameSeconds: 1, nameHold: 0.6, nameGap: 0.08 },
    /** On the globe, the whole interface fades out after this many seconds without any input, over fadeSeconds. */
    idleHide: { seconds: 60, fadeSeconds: 1.5 },
    /** The build bar along the bottom: each button is its number key and picture; its name, costs (stacked) and upkeep show in a tooltip. */
    buildBar: {
      /** Size of each building's picture. */
      iconSize: 32,
      /** Space inside each button, and between buttons. */
      padding: 4,
      gap: 6,
      /** The number key's text size. */
      keyFont: 11,
      /** A button whose building the field station can't afford yet: its background and text colour. */
      unaffordableBg: '#16181c',
      unaffordableText: '#6e7680',
      /** ...and the colour rising behind its picture, like water in a cup: the share of the whole price the field station has. */
      fill: '#1a3f4b',
      /** A button whose building can be built now: its edge and background. */
      readyEdge: '#4ad0e0',
      readyBg: '#23687a',
      /** The dashed edge of one that costs more than the field station can hold. */
      storageEdge: '#c87a30',
    },
    /** Tooltips (build buttons, and the tips above the build bar: slime, the cold, the ground). */
    tips: {
      font: 13,
      /** In a build button's tooltip: the costs' text size, and space between cost lines (one cost per line). */
      costFont: 13,
      costGap: 2,
      /** Space between the build bar's top and the tips above it. */
      aboveBar: 8,
      background: '#10141c',
      opacity: 0.94,
    },
  },

  /** F switches time to this many times faster (and back), for testing. Works in published builds too, so testers can use it. */
  devFastForward: 20,

  /** The building the field station starts with, in the middle of the map. */
  startBuilding: 'command' as BuildingType,

  buildings: {
    command: {
      sprite: 'building.command',
      buildRange: 3,
      tilesWide: 1,
      tilesHigh: 1,
      produces: { energy: 25, metal: 25, water: 25, food: 25 },
      cost: {},
      upgradeCost: {},
      maxTier: 1,
      // (Weak on purpose: the orbiter's upgrades make it stronger.)
      hitPoints: 100,
      light: { height: 11, highlights: [[16, 16, 6]], glints: [[14, 13]] },
      buildTime: 0,
    },
    solar: {
      sprite: 'building.solar',
      tilesWide: 1,
      tilesHigh: 1,
      produces: { energy: 50 },
      upkeep: { water: 3 },
      needsSun: true,
      recoveryBonus: { part: 'air', most: 0.5 },
      cost: { metal: 200 },
      upgradeCost: { metal: 500, energy: 200 },
      maxTier: 10,
      hitPoints: 100,
      light: { height: 18, pole: true, glints: [[10, 9], [23, 22]] },
      buildTime: 10,
    },
    mine: {
      sprite: 'building.mine',
      tilesWide: 1,
      tilesHigh: 1,
      produces: { metal: 15 },
      upkeep: { energy: 5 },
      terrain: { perMountain: 0.15, maxMountains: 4 },
      cost: { energy: 200 },
      upgradeCost: { energy: 500, metal: 200 },
      maxTier: 10,
      hitPoints: 100,
      light: { height: 3, highlights: [[25, 26, 4]], glints: [[24, 25]] },
      buildTime: 15,
    },
    water: {
      sprite: 'building.water',
      tilesWide: 1,
      tilesHigh: 1,
      produces: { water: 50 },
      upkeep: { energy: 8 },
      terrain: { perStepUp: -0.08, nextToWater: 0.4 },
      rainBonus: 0.5,
      recoveryBonus: { part: 'water', most: 0.5 },
      cost: { energy: 160, metal: 100 },
      upgradeCost: { energy: 400, metal: 300 },
      maxTier: 10,
      hitPoints: 100,
      light: { height: 7, highlights: [[16, 16, 11]], glints: [[27, 5]] },
      buildTime: 12,
    },
    bio: {
      sprite: 'building.bio',
      tilesWide: 1,
      tilesHigh: 1,
      produces: { food: 50 },
      upkeep: { water: 10, energy: 3 },
      recoveryBonus: { part: 'soil', most: 0.5 },
      cost: { water: 160, energy: 100 },
      upgradeCost: { water: 400, energy: 300 },
      maxTier: 10,
      hitPoints: 100,
      light: { height: 9, highlights: [[16, 16, 13]], glints: [[11, 11]] },
      buildTime: 12,
    },
    salvager: {
      sprite: 'building.salvager',
      tilesWide: 1,
      tilesHigh: 1,
      produces: {},
      upkeep: { energy: 10 },
      modeSprites: { salvage: 'building.salvager.metal', defend: 'building.salvager.defend' },
      salvageRange: 10,
      storesPerTier: { metal: 400 },
      hitPointsPerTier: 0.25,
      cost: { energy: 300 },
      upgradeCost: { energy: 600, metal: 200 },
      maxTier: 10,
      hitPoints: 100,
      light: { height: 7, glints: [[22, 7]] },
      buildTime: 8,
    },
    lab: {
      sprite: 'building.lab',
      tilesWide: 1,
      tilesHigh: 1,
      produces: {},
      upkeep: { energy: 15, water: 5 },
      cost: { metal: 800, energy: 600 },
      upgradeCost: {},
      maxTier: 1,
      hitPoints: 150,
      light: { height: 10, highlights: [[16, 20, 6]], glints: [[22, 9]] },
      progressBars: [[6, 7, 7, 1], [6, 10, 7, 1], [6, 13, 7, 1]],
      progressColor: '#b0ffb8',
      buildTime: 30,
      maxCount: 1,
    },
    geo: {
      sprite: 'building.geo',
      tilesWide: 1,
      tilesHigh: 1,
      produces: { energy: 150 },
      upkeep: { water: 10 },
      cost: { metal: 800, energy: 400 },
      upgradeCost: { metal: 1200, energy: 600 },
      maxTier: 10,
      hitPoints: 150,
      light: { height: 6, highlights: [[16, 16, 5]], glints: [[16, 16]] },
      buildTime: 25,
      onVent: true,
      tech: 'geothermal',
    },
    // Keeps the land around it mild, for energy (see BuildingDef.climate and CONFIG.ice).
    climate: {
      sprite: 'building.climate',
      tilesWide: 1,
      tilesHigh: 1,
      produces: {},
      cost: { metal: 1800, energy: 500, food: 2000 },
      upgradeCost: { metal: 2200, energy: 400, food: 3600 },
      maxTier: 5,
      hitPoints: 120,
      light: { height: 8, glints: [[16, 12]] },
      buildTime: 60,
      tech: 'climate',
      climate: { target: 15, radius: 3, radiusPerTier: 1, edge: 2, energyPerDegree: 20, savesPerTier: 0.05, coolSprite: 'building.climate.cool', offSprite: 'building.climate.off' },
    },
    // Storage: each holds more of one resource; they get pricey fast (costGrowth).
    // Cleans the planet's air (recovery.ts).
    scrubber: {
      sprite: 'building.scrubber',
      tilesWide: 1,
      tilesHigh: 1,
      produces: {},
      upkeep: { energy: 25, metal: 5 },
      scrubs: 0.005,
      cost: { metal: 1200, energy: 1000 },
      upgradeCost: { metal: 1500, energy: 1200 },
      maxTier: 10,
      hitPoints: 120,
      light: { height: 10, glints: [[16, 6]] },
      buildTime: 30,
      tech: 'airChemistry',
    },
    // Cleans the planet's soil: fungi that break down pollutants and bind metals.
    soilRemediator: {
      sprite: 'building.soilRemediator',
      tilesWide: 1,
      tilesHigh: 1,
      produces: {},
      upkeep: { water: 15, food: 15 },
      heals: 0.005,
      cost: { metal: 1000, food: 1000 },
      upgradeCost: { metal: 1200, food: 1300 },
      maxTier: 10,
      hitPoints: 100,
      light: { height: 7, glints: [[16, 9]] },
      buildTime: 30,
      tech: 'soilEcology',
    },
    // Cleans the lake or ocean it touches.
    lakeRestorer: {
      sprite: 'building.lakeRestorer',
      tilesWide: 1,
      tilesHigh: 1,
      produces: {},
      upkeep: { energy: 30, food: 8 },
      restores: 33,
      cost: { metal: 1400, energy: 1000 },
      upgradeCost: { metal: 1700, energy: 1200 },
      maxTier: 10,
      hitPoints: 120,
      light: { height: 8, glints: [[16, 8]] },
      buildTime: 30,
      tech: 'waterTreatment',
    },
    // Beams the planet's surplus heat into space, best from warm ground.
    siphon: {
      sprite: 'building.siphon',
      tilesWide: 2,
      tilesHigh: 2,
      produces: {},
      // (Its laser shines through a living dye, grown from biomass and burned up by each shot; the water cools it. It's for stations that already make plenty, so it and its upgrades cost a lot.)
      shot: { every: 60, uses: { water: 20000, food: 7500 }, leaves: { water: 0.2 } },
      orbiterRadius: 30,
      draws: 0.0025,
      cost: { metal: 4800, energy: 4200 },
      upgradeCost: { metal: 5700, energy: 5100 },
      upgradeGrowth: 2.8,
      maxTier: 10,
      hitPoints: 120,
      light: { height: 72, tower: { at: [32, 29], radius: [20, 9], arms: [[32, 3], [9, 42], [55, 42]], armWidth: 8, armHeights: [32, 40], low: 5, south: 0.58 }, glints: [[32, 16]] },
      buildTime: 30,
      tech: 'planetaryClimate',
    },
    battery: {
      sprite: 'building.battery',
      tilesWide: 1,
      tilesHigh: 1,
      produces: {},
      upkeep: { metal: 1 },
      stores: { energy: 1200 },
      cost: { metal: 400 },
      costGrowth: 1.6,
      upgradeCost: { metal: 600, energy: 300 },
      maxTier: 5,
      hitPoints: 80,
      light: { height: 6, glints: [[16, 8]] },
      buildTime: 15,
    },
    depot: {
      sprite: 'building.depot',
      tilesWide: 1,
      tilesHigh: 1,
      produces: {},
      upkeep: { energy: 2 },
      stores: { metal: 1200 },
      cost: { energy: 400 },
      costGrowth: 1.6,
      upgradeCost: { energy: 600, metal: 300 },
      maxTier: 5,
      hitPoints: 120,
      light: { height: 5 },
      buildTime: 15,
    },
    tank: {
      sprite: 'building.tank',
      tilesWide: 1,
      tilesHigh: 1,
      produces: {},
      upkeep: { energy: 2 },
      stores: { water: 1000 },
      cost: { metal: 300, energy: 200 },
      costGrowth: 1.6,
      upgradeCost: { metal: 500, energy: 300 },
      maxTier: 5,
      hitPoints: 80,
      light: { height: 10, highlights: [[16, 16, 9]], glints: [[12, 11]] },
      buildTime: 15,
    },
    silo: {
      sprite: 'building.silo',
      tilesWide: 1,
      tilesHigh: 1,
      produces: {},
      upkeep: { energy: 4 },
      stores: { food: 1000 },
      cost: { metal: 300, water: 200 },
      costGrowth: 1.6,
      upgradeCost: { metal: 500, water: 300 },
      maxTier: 5,
      hitPoints: 80,
      light: { height: 12, highlights: [[16, 16, 10]] },
      buildTime: 15,
    },
  } satisfies Record<string, BuildingDef>,
};

export type BuildingType = 'command' | 'solar' | 'mine' | 'water' | 'bio' | 'salvager' | 'lab' | 'geo' | 'climate' | 'scrubber' | 'soilRemediator' | 'lakeRestorer' | 'siphon' | 'battery' | 'depot' | 'tank' | 'silo';
/** Buildings the player can place, in the order of the build buttons (ones that need research show once it's done). */
export const BUILDABLE: BuildingType[] = ['solar', 'mine', 'water', 'bio', 'salvager', 'lab', 'geo', 'climate'];
/** Technologies the lab can research, in the order it shows them. */
export const TECH_KINDS: TechKind[] = [
  'storage1', 'droneRange1', 'droneCarry1', 'geothermal', 'droneSpeed1', 'storage2', 'droneRange2', 'polar1', 'droneCarry2',
  'storage3', 'droneSpeed2', 'droneRange3', 'climate', 'airChemistry', 'soilEcology', 'waterTreatment', 'planetaryClimate', 'polar2', 'storage4', 'circulation',
];
/** Buildings that restore the planet, in the order of the build bar's Restoration tab (which shows once one is researched). */
export const RESTORING: BuildingType[] = ['scrubber', 'soilRemediator', 'lakeRestorer', 'siphon'];
/** Storage buildings, in the order of the build bar's Storage tab (the same keys as the producer of the same resource). */
export const STORAGE: BuildingType[] = ['battery', 'depot', 'tank', 'silo'];
/** The kinds of wreck (see CONFIG.salvage.wrecks). */
export type WreckKind = 'ship' | 'mech' | 'factory' | 'dropship' | 'satellite' | 'fighter' | 'reactor' | 'containers' | 'pod' | 'gun' | 'excavator' | 'radar' | 'pipeline';

/** A kind of wreck (CONFIG.salvage.wrecks). */
export interface WreckDef {
  sprite: string;
  /** Size in grid tiles (separate from the image size). */
  tilesWide: number;
  tilesHigh: number;
  /** Metal in it to salvage. */
  metal: number;
  /** How many on each planet, set by hand (otherwise worked out: CONFIG.salvage.skew). */
  count?: number;
  jitter?: number;
  chain?: [number, number];
}
export const WRECK_KINDS = Object.keys(CONFIG.salvage.wrecks) as WreckKind[];
/** Building types that have chip slots, in the order the lab window shows them. */
export const CHIP_TYPES: BuildingType[] = ['solar', 'mine', 'water', 'bio', 'salvager', 'geo'];
/** What Resonance is kept for. */
export const LIFEFORMS: Lifeform[] = ['slime'];
/** Chips the lab can research, in the order it shows them. */
export const CHIP_KINDS: ChipKind[] = ['cluster', 'learning', 'armoured', 'efficient', 'insulated', 'heatshield', 'capacitor', 'sentinel'];
