// Which sliders this game's settings get, where their values alone can't tell (see SliderHints in
// devtools/settings.ts). Used by the Look window and the tuning page.

import { list, type SliderHints } from '../devtools/settings';

/** Shares, strengths and brightnesses: only between 0 and 1. */
const fractions = list(
  'masterVolume strength lessOutput wakeChance shiftChance mountainShare lakeShare sparkleShare craterChance rockChance',
  'terrain.stepShift.* terrain.detail cornerRound edgeShadow edgeLight nightStrength shadowDarkness northSun highlight highlightSize',
  'onFrom onTo onBelow radius nearSpeed layerSlowdown galaxyBrightness gasRange hotFrom twinkle maxShift dim fillAlpha standInFill',
  'sky.layers.*.brightness curvature bloom bloomThreshold bloomTint mask scanlines vignette blackLift softness noise flicker rollBand edgeShare',
  'laneFrom laneSoftness',
);
/** Exceptions to `fractions` that can go above 1. */
const aboveOne = list('sun.lensFrost.strength sun.lensFrost.offScreen.strength sun.glow.radius');
/** Take decimals even when they're whole numbers now (otherwise a whole number is taken to be a count, in whole steps). */
const decimals = list(
  'brightness secondsPerTile uphillCost maxLength glintSeconds cycleSeconds zoomSteps uiScale.* aberration bloomRadius',
  'maskSize overviewTilePx selectTilePx minTilePx pulseSeconds rippleFps basinDepth buildCostGrowth upgradeCostGrowth outputGrowth researchCostGrowth',
  'perMountain nextToWater perStepUp damagePerSecond downhillCost creepSeconds pull paintSeconds clearSeconds blackSeconds pulseSeconds decayPerSecond',
  'wispScale wispSharpness laneScale hotScale cloudScale swirl wisps tileScale secondScale',
);
/** Can go below 0. */
const signed = list('offsetX offsetY perStepUp');
/** Hand-picked slider ranges, where the usual guess is too wide or too coarse (whole paths, * for any one word). */
const ranges: SliderHints['ranges'] = {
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

export const HINTS: SliderHints = { fractions, aboveOne, decimals, signed, ranges };
