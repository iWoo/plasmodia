// How long a planet takes to recover: a simplified copy of the game's rules (src/game/recovery.ts), with heat and life as
// planned in docs/plans/heat-and-life.md. One step is one spin. No drawing.
//
// Pollution goes from 1 to 0, plants from 0 to 1. The station grows on a fixed timetable, can afford everything, and has the
// same number of each kind of building. One ocean, five lakes in its reach, and 25 out of it.

export const PARTS = ['air', 'soil', 'water', 'heat', 'life'];

const TIER = 1.35; // each tier does this much times the one below
const OCEAN = 60000; // sectors
const NEAR = 1500; // sectors of lakes in reach
const [OCEAN_COUNTS, NEAR_COUNTS, FAR_COUNTS] = [OCEAN ** 0.5, 5 * 300 ** 0.5, 25 * 300 ** 0.5]; // bigger ones count for more
const EASY_OCEAN = 100 * (OCEAN / 100) ** 0.35; // with the Circulation research
const AREAS = 2500; // of land, 8 x 8 sectors each
const MOSS = 0.35; // grown this far, plants sow too
const START = { soil: 20, water: 30, heat: 40, life: 60, circulation: 120 }; // the spin each is researched

/** Takes a share out of what's left. The last bit goes at a steady pace, or it would never quite be gone. */
const less = (left, share) => Math.max(0, left - share * Math.max(left, 0.15));

/**
 * weights: how much work each part takes (1 = Plasmodia). station: { most, tier, every, tierEvery }.
 * warmth: how well the Siphons are placed (1 = on the warmest ground). landings: places the Seeders have sowed from.
 * Gives back `lines` (each part's recovery after each spin, from 0) and `done` (the spin each part reached 100%).
 */
export function simulate({ speed, weights, station, warmth, landings, most = 1500 }) {
  const pace = Object.fromEntries(PARTS.map((p) => [p, speed / weights[p]]));
  const lines = Object.fromEntries(PARTS.map((p) => [p, [0]]));
  const done = {};
  let air = 1, soil = 1, ocean = 1, near = 1, far = 1, heat = 1;
  // Plants: groups of areas that started in the same spin, each with how grown it is.
  let groups = [];
  let started = 0, sowed = 0, waiting = 0;
  const water = () => (OCEAN_COUNTS * ocean + NEAR_COUNTS * near + FAR_COUNTS * far) / (OCEAN_COUNTS + NEAR_COUNTS + FAR_COUNTS);

  for (let s = 0; s < most; s++) {
    const tiers = Math.min(station.tier - 1, Math.floor(s / station.tierEvery));
    const work = Math.min(station.most, 1 + Math.floor(s / station.every)) * TIER ** tiers;

    // Air: soil and water keep giving some back.
    const airFloor = (0.6 * (soil + water())) / 2;
    if (air > airFloor) air = airFloor + less(air - airFloor, work * 0.005 * pace.air);
    // Soil: up to half as fast under dirty air.
    if (s > START.soil) soil = less(soil, work * 0.005 * (1 - 0.5 * air) * pace.soil);
    // Water: the lakes in reach, then the ocean. The other lakes clear by themselves, once air and soil have.
    if (s > START.water) {
      const cleaned = work * 33 * (1 - 0.5 * soil) * pace.water;
      if (near > 0) near = Math.max(0, near - cleaned / NEAR);
      else ocean = Math.max(0, ocean - cleaned / (s >= START.circulation ? EASY_OCEAN : OCEAN));
    }
    far = less(far, 0.02 * pace.water * (1 - (air + soil) / 2) ** 2);
    // Heat: dirty air traps it.
    const heatFloor = 0.5 * air;
    if (s > START.heat && heat > heatFloor) heat = heatFloor + less(heat - heatFloor, work * 0.005 * warmth * pace.heat);

    // Life: held back by the average of the others.
    const others = 1 - (air + soil + water() + heat) / 4;
    const ready = Math.min(1, Math.max(0, (others - 0.2) / 0.4));
    const limit = Math.min(1, others + 0.25);
    const inReach = (landings * Math.PI * (40 + 10 * tiers) ** 2 * 0.5) / 64;
    const byDrones = s > START.life ? Math.min(work * pace.life * ready, Math.max(0, inReach - sowed)) : 0;
    sowed += byDrones;
    const mossy = groups.reduce((n, g) => n + (g.grown >= MOSS ? g.areas : 0), 0);
    waiting += byDrones + 0.08 * pace.life * mossy * ready;
    const areas = Math.min(Math.floor(waiting), AREAS - started);
    waiting -= Math.floor(waiting);
    started += areas;
    if (areas > 0) groups.push({ areas, grown: 0 });
    for (const g of groups) if (g.grown < limit) g.grown = Math.min(limit, g.grown + (ready * pace.life) / 84);
    const life = groups.reduce((n, g) => n + g.areas * g.grown, 0) / AREAS;

    const now = { air: 1 - air, soil: 1 - soil, water: 1 - water(), heat: 1 - heat, life };
    for (const p of PARTS) {
      lines[p].push(now[p]);
      if (now[p] > 0.9995) done[p] ??= s + 1;
    }
    if (PARTS.every((p) => done[p])) break;
  }
  return { lines, done, end: PARTS.every((p) => done[p]) ? Math.max(...PARTS.map((p) => done[p])) : Infinity };
}

export const SLOWEST = 0.05;
export const FASTEST = 40;
/** The slowest speed that still meets the goal (null: even the fastest doesn't). */
export function speedFor(goal, setup) {
  const ends = (speed) => simulate({ ...setup, speed, most: goal + 1 }).end;
  let low = SLOWEST;
  let high = FASTEST;
  if (ends(high) > goal) return null;
  for (let n = 0; n < 16; n++) {
    const middle = Math.sqrt(low * high);
    if (ends(middle) > goal) low = middle;
    else high = middle;
  }
  return Math.ceil(high * 1000) / 1000;
}
