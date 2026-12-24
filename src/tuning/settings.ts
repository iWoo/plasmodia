// How settings from src/game/config.ts are shown for editing: slider ranges and steps, labels,
// colours. Shared by the tuning page (tuning.ts) and the in-game Look window (src/LookPanel.tsx).

/**
 * What kind of number a setting is, where its value alone can't tell (for its slider). Each
 * entry is a setting's name (the last word of its path, list numbers skipped: "brightness"
 * also covers "sky.layers.3.brightness.1"), or a whole path, where * stands for any one word.
 */
/** Shares, strengths and brightnesses: only between 0 and 1. */
export const FRACTIONS = list(
  'masterVolume strength lessOutput wakeChance shiftChance mountainShare lakeShare sparkleShare craterChance rockChance',
  'terrain.stepShift.* terrain.detail cornerRound edgeShadow edgeLight nightStrength shadowDarkness northSun highlight highlightSize',
  'onFrom onTo onBelow radius nearSpeed layerSlowdown galaxyBrightness gasRange hotFrom twinkle maxShift dim fillAlpha standInFill',
  'sky.layers.*.brightness curvature bloom bloomThreshold bloomTint mask scanlines vignette blackLift softness noise flicker rollBand edgeShare',
  'laneFrom laneSoftness',
);
/** Exceptions to FRACTIONS that can go above 1. */
export const ABOVE_ONE = list('sun.lensFrost.strength sun.lensFrost.offScreen.strength sun.glow.radius');
/** Take decimals even when they're whole numbers now (otherwise a whole number is taken to be a count, in whole steps). */
export const DECIMALS = list(
  'brightness secondsPerTile uphillCost maxLength glintSeconds cycleSeconds zoomSteps uiScale.* aberration bloomRadius',
  'maskSize overviewTilePx selectTilePx minTilePx pulseSeconds rippleFps basinDepth buildCostGrowth upgradeCostGrowth outputGrowth researchCostGrowth',
  'perMountain nextToWater perStepUp damagePerSecond downhillCost creepSeconds pull paintSeconds clearSeconds blackSeconds pulseSeconds decayPerSecond',
  'wispScale wispSharpness laneScale hotScale cloudScale swirl wisps tileScale secondScale',
);
/** Can go below 0. */
export const SIGNED = list('offsetX offsetY perStepUp');
/** Hand-picked slider ranges, where the usual guess is too wide or too coarse (whole paths, * for any one word). */
export const RANGES: Record<string, { min: number; max: number; step: number }> = {
  // Thermal View: temperatures from Neptune to Venus; colour numbers along the list.
  'ui.orbitStats.font': { min: 6, max: 32, step: 1 },
  'ui.orbitStats.lineHeight': { min: 1, max: 3, step: 0.05 },
  'ui.tally.seconds': { min: 2, max: 30, step: 0.5 },
  'ui.tally.droneScale': { min: 1, max: 6, step: 0.5 },
  'ui.tally.awayScale': { min: 0.1, max: 1, step: 0.05 },
  'ui.tally.arc': { min: 0, max: 100, step: 1 },
  'ui.tally.sway': { min: 0, max: 10, step: 0.5 },
  'ui.tally.chevrons.silverAt': { min: 0, max: 2, step: 0.05 },
  'ui.tally.chevrons.goldAt': { min: 0, max: 5, step: 0.1 },
  'ui.odometer.seconds': { min: 0.1, max: 3, step: 0.1 },
  'ui.alertArrows.seconds': { min: 1, max: 60, step: 1 },
  'ui.alertArrows.fadeSeconds': { min: 0, max: 5, step: 0.1 },
  'ui.alertArrows.inset': { min: 10, max: 100, step: 1 },
  'ui.alertArrows.size': { min: 8, max: 64, step: 1 },
  'ui.landing.gap': { min: 0, max: 100, step: 1 },
  'ui.idleHide.seconds': { min: 5, max: 600, step: 5 },
  'ui.resourceBar.pulseSeconds': { min: 0.2, max: 5, step: 0.1 },
  'thermal.opacity': { min: 0, max: 1, step: 0.05 },
  'thermal.anchors.*.degrees': { min: -250, max: 500, step: 1 },
  'thermal.anchors.*.colour': { min: 1, max: 38, step: 0.5 },
  'sky.nebula.brightness': { min: 0, max: 2, step: 0.1 },
  'sun.lensFrost.dome': { min: 0, max: 1, step: 0.1 },
  'ui.orbitStats.titleSpacing': { min: 0, max: 1, step: 0.05 },
  'ui.orbitStats.updateSeconds': { min: 1, max: 60, step: 1 },
  'sun.lensFrost.offScreen.fade': { min: 0, max: 0.5, step: 0.1 },
  'sun.lensFrost.glints.from': { min: 1, max: 60, step: 1 },
  'sun.lensFrost.glints.to': { min: 0, max: 30, step: 1 },
  'sun.lensFrost.glints.seconds': { min: 0.05, max: 2, step: 0.05 },
  'sun.lensFlare.grow': { min: 1, max: 4, step: 0.1 },
  'sun.lensFlare.burstSeconds': { min: 0.2, max: 5, step: 0.1 },
  'sun.lensFlare.contrast': { min: 0, max: 1, step: 0.05 },
  'sun.size': { min: 0.5, max: 6, step: 0.25 },
  'sun.hue': { min: -180, max: 180, step: 5 },
  'sky.nebula.*.shades': { min: 1, max: 12, step: 1 },
  'sky.nebula.*.darkest': { min: 0, max: 1, step: 0.01 },
  'ice.temperature': { min: -40, max: 60, step: 1 },
  'ice.shift': { min: -40, max: 60, step: 1 },
  'ice.poleCold': { min: 0, max: 120, step: 1 },
  'ice.polePower': { min: 0.5, max: 6, step: 0.1 },
  'ice.peakCold': { min: 0, max: 80, step: 1 },
  'ice.airMix': { min: 0, max: 1, step: 0.1 },
  'ice.roughness': { min: 0, max: 20, step: 0.5 },
  'ice.freezeAt': { min: 0, max: 80, step: 1 },
  'ice.glacier.reach': { min: 0, max: 40, step: 1 },
  'ice.glacier.width': { min: 0, max: 4, step: 0.5 },
  'ice.seconds': { min: 0.25, max: 10, step: 0.25 },
  'ice.growChance': { min: 0, max: 1, step: 0.01 },
  'ice.meltChance': { min: 0, max: 1, step: 0.01 },
  'ice.fastAt': { min: 1, max: 60, step: 1 },
  'ice.slowest': { min: 0, max: 0.2, step: 0.005 },
  'ice.pools.chance': { min: 0, max: 1, step: 0.01 },
  'ice.pools.dryAt': { min: 0, max: 60, step: 1 },
  'ice.pools.dryChance': { min: 0, max: 0.5, step: 0.005 },
  'ice.look.*': { min: 0, max: 1, step: 0.01 },
  'ice.glacier.length': { min: 0, max: 8, step: 0.1 },
  'slime.twigs.chance': { min: 0, max: 1, step: 0.01 },
  'slime.twigs.oldShare': { min: 0, max: 1, step: 0.05 },
  'slime.twigs.depth': { min: 1, max: 5, step: 1 },
  'slime.twigs.length': { min: 0.2, max: 8, step: 0.1 },
  'slime.twigs.shrink': { min: 0.2, max: 1, step: 0.02 },
  'slime.twigs.thin': { min: 0.2, max: 1, step: 0.02 },
  'slime.twigs.angle': { min: 0, max: 90, step: 1 },
  'slime.twigs.lean': { min: 0, max: 1, step: 0.05 },
  'slime.twigs.wobble': { min: 0, max: 1, step: 0.01 },
  'slime.twigs.width': { min: 0.1, max: 1, step: 0.05 },
  'slime.threads.perTile': { min: 0, max: 8, step: 0.1 },
  'slime.threads.reach': { min: 0, max: 20, step: 1 },
  'slime.threads.length': { min: 0.2, max: 6, step: 0.1 },
  'slime.threads.angle': { min: 0, max: 90, step: 1 },
  'slime.threads.lean': { min: 0, max: 1, step: 0.05 },
  'slime.threads.wobble': { min: 0, max: 2, step: 0.05 },
  'slime.threads.alpha': { min: 0, max: 1, step: 0.05 },
  'slime.surge.speed': { min: 0.2, max: 15, step: 0.1 },
  'slime.surge.every': { min: 2, max: 60, step: 1 },
  'slime.surge.length': { min: 0.5, max: 10, step: 0.1 },
  'slime.surge.bulge': { min: 0, max: 3, step: 0.05 },
  'slime.surge.strength': { min: 0, max: 1, step: 0.05 },
  'slime.surge.minWidth': { min: 0, max: 0.4, step: 0.01 },
  'slime.surge.fps': { min: 0, max: 30, step: 1 },
};
/** A colour written as #rrggbb (the colour picker only takes those). */
export function isColor(v: unknown): v is string {
  return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
}

export function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** "startVents" -> "Start vents". Labels that are already readable are kept. */
export function humanize(key: string): string {
  if (/[ #:]/.test(key)) return key;
  const words = key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** A set of names and paths (see FRACTIONS), from lines of them separated by spaces. */
function list(...lines: string[]): string[] {
  return lines.join(' ').split(/\s+/).filter(Boolean);
}

/** Whether a setting is in one of those lists. */
export function inList(entries: string[], path: string): boolean {
  const parts = path.split('.');
  // Its name: the last word that isn't a list number.
  const name = [...parts].reverse().find((w) => !/^\d+$/.test(w)) ?? '';
  return entries.some((e) => {
    if (!e.includes('.')) return e === name;
    const want = e.split('.');
    // A path matches from its start, as far as the entry goes (so list numbers after it still match).
    return want.length <= parts.length && want.every((w, i) => w === '*' || w === parts[i]);
  });
}

/**
 * A slider's range and step, picked from what kind of number it is and its value now:
 * - whole numbers (counts, tiles, art pixels): whole steps (bigger for big numbers);
 * - decimals: steps of about 1-5% of the value now (0.05 -> 0.001, 0.4 -> 0.01, 2.5 -> 0.1),
 *   finer if the value has more decimals than that;
 * - shares and strengths (FRACTIONS) go from 0 to 1; anything else up to about 4 times its value;
 * - SIGNED ones (and anything below 0 now) go as far below 0 as above.
 */
export function sliderRange(row: { path: string; prev: number }): { min: number; max: number; step: number } {
  const picked = Object.entries(RANGES).find(([pattern]) => {
    const want = pattern.split('.');
    const parts = row.path.split('.');
    return want.length === parts.length && want.every((w, i) => w === '*' || w === parts[i]);
  });
  if (picked) return picked[1];
  const p = Math.abs(row.prev);
  const fraction = inList(FRACTIONS, row.path) && !inList(ABOVE_ONE, row.path);
  const whole = !fraction && Number.isInteger(row.prev) && !inList(DECIMALS, row.path);
  const signed = row.prev < 0 || inList(SIGNED, row.path);
  let max: number;
  let step: number;
  if (whole) {
    step = p >= 10000 ? 100 : p >= 1000 ? 10 : p >= 200 ? 5 : 1;
    max = p === 0 ? 10 : niceCeil(Math.max(p * 4, p + 10));
  } else {
    step = p === 0 ? 0.01 : Math.max(0.0001, Math.min(10 ** (Math.floor(Math.log10(p / 2)) - 1), 10 ** -decimals(p)));
    max = fraction ? 1 : p === 0 ? 1 : niceCeil(p * 4);
  }
  return { min: signed ? -max : 0, max, step };
}

/** How many digits after the decimal point (0.07 -> 2, 1.6 -> 1, 3 -> 0). */
function decimals(n: number): number {
  const text = fmt(n);
  const dot = text.indexOf('.');
  return dot < 0 ? 0 : text.length - dot - 1;
}

/** Rounds to the slider's step, without leftovers like 0.07999999. */
export function snap(v: number, step: number): number {
  const d = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  return Number((Math.round(v / step) * step).toFixed(d));
}

/** Rounds up to 1, 2 or 5 times a power of ten (e.g. 1020 -> 2000). */
export function niceCeil(n: number): number {
  const pow = 10 ** Math.floor(Math.log10(n));
  for (const m of [1, 2, 5, 10]) if (m * pow >= n) return m * pow;
  return 10 * pow;
}

export function fmt(n: number | string): string {
  return typeof n === 'string' ? n : String(Math.round(n * 1e6) / 1e6);
}

