// Every tuning number in one place. Describe each one, so it's easy to find and change.

export type Resource = 'energy' | 'metal' | 'water' | 'food';
/** The resources, in the order the screen shows them. */
export const RESOURCES: Resource[] = ['energy', 'metal', 'water', 'food'];
export const RESOURCE_NAMES: Record<Resource, string> = {
  energy: 'Energy',
  metal: 'Metal',
  water: 'Water',
  food: 'Food',
};

/** An amount of some resources, e.g. { metal: 10, energy: 5 }. */
export type Amounts = Partial<Record<Resource, number>>;

export interface BuildingDef {
  name: string;
  /** Art, by manifest name. */
  sprite: string;
  /** Size in grid tiles (separate from the image size). */
  tilesWide: number;
  tilesHigh: number;
  /** Made per second at tier 1. */
  produces: Amounts;
  /** Cost of the first one. Each further one costs more (buildCostGrowth). 0 = can't be built (only given at the start). */
  cost: Amounts;
  /** Cost of the upgrade from tier 1 to 2. Each later upgrade costs more (upgradeCostGrowth). */
  upgradeCost: Amounts;
  /** Highest tier. 1 = can't be upgraded. */
  maxTier: number;
  /** How much damage it takes before slime overgrows it. */
  hitPoints: number;
}

export const CONFIG = {
  /** Overall sound volume, 0-1. */
  masterVolume: 0.6,

  map: {
    /** The map is this many tiles across and down. */
    size: 255,
    /** Game pixels per tile (the ground and building art are this size). */
    tileSize: 16,
  },

  camera: {
    /** Zoom levels the mouse wheel steps through (screen pixels per art pixel on a 1080-pixel-tall monitor). */
    zoomSteps: [0.25, 0.5, 1, 2, 3, 4, 6],
    /** Which of zoomSteps the game starts at (counting from 0). */
    startZoom: 5,
    /** Keyboard scrolling speed, in screen pixels per second (so it feels the same at every zoom). */
    panSpeed: 700,
    /** The mouse must move this many screen pixels while held to count as dragging the map instead of a click. */
    dragThreshold: 5,
  },

  /** What the colony starts with. */
  startResources: { energy: 15, metal: 15, water: 10, food: 10 } as Record<Resource, number>,

  /** Each new building costs this much times the previous one of its kind (1.15 = 15% more). */
  buildCostGrowth: 1.15,
  /** Each upgrade costs this much times the previous upgrade of that building. */
  upgradeCostGrowth: 2.2,
  /** Each tier makes this much times the tier below. Lower than upgradeCostGrowth, so upgrades get pricier for what they give. */
  outputGrowth: 1.6,

  slime: {
    /** Slime vents on the map at the start. */
    startVents: 4,
    /** A new vent appears this often, in seconds. */
    newVentEvery: 600,
    /** Vents never appear closer than this many tiles to the Command Module. */
    minTilesFromStart: 20,
    /** Each vent's patch spreads by one tile this often, in seconds. */
    secondsPerTile: 20,
    /** Hit points a building loses per second for each slime tile touching one of its sides. */
    damagePerSecond: 0.25,
    /** Seconds a building at 0 hit points stays overgrown (switched off) before it starts being consumed. */
    overgrownTime: 300,
    /** Seconds of being consumed before the building is destroyed for good. */
    consumeTime: 300,
  },

  /** Holding F speeds time up this many times. Only while developing (npm run dev), for testing. */
  devFastForward: 20,

  /** The building the colony starts with, in the middle of the map. */
  startBuilding: 'command' as BuildingType,

  buildings: {
    command: {
      name: 'Command Module',
      sprite: 'building.command',
      tilesWide: 1,
      tilesHigh: 1,
      produces: { energy: 0.25, metal: 0.25, water: 0.25, food: 0.25 },
      cost: {},
      upgradeCost: {},
      maxTier: 1,
      hitPoints: 500,
    },
    solar: {
      name: 'Solar Panel',
      sprite: 'building.solar',
      tilesWide: 1,
      tilesHigh: 1,
      produces: { energy: 0.5 },
      cost: { metal: 10 },
      upgradeCost: { metal: 25, energy: 10 },
      maxTier: 10,
      hitPoints: 100,
    },
    mine: {
      name: 'Mine',
      sprite: 'building.mine',
      tilesWide: 1,
      tilesHigh: 1,
      produces: { metal: 0.5 },
      cost: { energy: 10 },
      upgradeCost: { energy: 25, metal: 10 },
      maxTier: 10,
      hitPoints: 100,
    },
    water: {
      name: 'Water Generator',
      sprite: 'building.water',
      tilesWide: 1,
      tilesHigh: 1,
      produces: { water: 0.5 },
      cost: { energy: 8, metal: 5 },
      upgradeCost: { energy: 20, metal: 15 },
      maxTier: 10,
      hitPoints: 100,
    },
    bio: {
      name: 'Bio-Generator',
      sprite: 'building.bio',
      tilesWide: 1,
      tilesHigh: 1,
      produces: { food: 0.5 },
      cost: { water: 8, energy: 5 },
      upgradeCost: { water: 20, energy: 15 },
      maxTier: 10,
      hitPoints: 100,
    },
  } satisfies Record<string, BuildingDef>,
};

export type BuildingType = 'command' | 'solar' | 'mine' | 'water' | 'bio';
/** Buildings the player can place, in the order of the build buttons. */
export const BUILDABLE: BuildingType[] = ['solar', 'mine', 'water', 'bio'];
