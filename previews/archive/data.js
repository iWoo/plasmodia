// The numbers the room shows: a made-up planet, or a history copied from the game (its table is the same).

export const RESOURCES = { energy: 'Energy', metal: 'Metal', water: 'Water', food: 'Biomass' };
export const USES = { build: 'Building', upgrade: 'Upgrades', research: 'Research', upkeep: 'Upkeep', laser: 'Lasers', siphon: 'Siphons' };
const KEYS = Object.keys(RESOURCES);
const none = () => Object.fromEntries(KEYS.map((r) => [r, 0]));

/** rows: { spin, expedition, air, soil, water, heat, life, made, used, buildings, slime }, made and used being all so far. expeditions: newest first. */
export function samplePlanet() {
  let seed = 11;
  const luck = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const lengths = [9, 14, 22, 31, 46, 58, 60];
  const left = { air: 1, soil: 1, water: 1, heat: 1 };
  const total = { made: none(), used: none() };
  const rows = [];
  const expeditions = [];
  let spin = 0;
  const row = (n, buildings, slime) => rows.push({ spin, expedition: n + 1, air: 1 - left.air, soil: 1 - left.soil, water: 1 - left.water, heat: 1 - left.heat, life: 0, made: { ...total.made }, used: { ...total.used }, buildings, slime });
  const index = () => (4 - left.air - left.soil - left.water - left.heat) / 5;
  row(0, 1, 60);
  lengths.forEach((length, n) => {
    const e = { build: 'v464', how: n === 6 ? 'now' : n % 3 === 1 ? 'ended' : 'lost', spins: length, built: 0, lost: 0, tier: Math.min(5, 1 + n), from: index(), made: none(), used: Object.fromEntries(Object.keys(USES).map((u) => [u, none()])) };
    let slime = 40;
    for (let s = 1; s <= length; s++) {
      spin++;
      // How large the station is by now: it grows over the expedition, faster in later ones.
      const size = Math.min(1, (s / 26) ** 1.2) * (0.12 + 0.88 * Math.min(1, n / 5));
      const pace = 0.034 * size;
      left.air = Math.max(0.3 * (left.soil + left.water), left.air - pace * 1.5 * (left.air - 0.3 * (left.soil + left.water)));
      if (n > 0) left.soil -= pace * 1.25 * left.soil * (1 - 0.5 * left.air);
      if (n > 1) left.water -= pace * 0.9 * left.water * (1 - 0.5 * left.soil);
      if (n > 3) left.heat = Math.max(0.5 * left.air, left.heat - pace * 0.9 * (left.heat - 0.5 * left.air));
      const fraught = luck() < 0.12 ? 0.55 : 1;
      KEYS.forEach((r, i) => {
        const made = Math.round(60000 * size ** 1.5 * [1.6, 1, 0.8, 0.5][i] * (0.85 + luck() * 0.3) * fraught + 900);
        const share = { build: 0.24, upgrade: s % 5 === 0 ? 0.9 : 0.12, research: r === 'metal' ? 0.02 : 0.05, upkeep: 0.3, laser: r === 'energy' ? 0.12 : 0, siphon: n > 3 && (r === 'water' || r === 'food') ? 0.18 : 0 };
        e.made[r] += made;
        total.made[r] += made;
        for (const u of Object.keys(USES)) {
          const used = Math.round(made * share[u] * (0.8 + luck() * 0.4));
          e.used[u][r] += used;
          total.used[r] += used;
        }
      });
      slime = Math.max(0, slime + 60 + n * 14 - size * 70 * (0.6 + luck()));
      const buildings = Math.round(2 + size * 88);
      e.built = Math.max(e.built, buildings);
      row(n, buildings, Math.round(slime));
    }
    e.lost = Math.round(luck() * 9);
    e.to = index();
    e.number = n + 1;
    expeditions.unshift(e);
  });
  return { rows, expeditions, sample: true };
}

/** Reads what the game's "Copy recovery history" button copies. Throws a sentence to show if it can't. */
export function readCopied(text) {
  const lines = text.trim().split(/\r?\n/).map((l) => l.trim());
  const tables = ['spin,', 'build,'].map((start) => {
    const at = lines.findIndex((l) => l.startsWith(start));
    if (at < 0) return [];
    const names = lines[at].split(',');
    const until = lines.findIndex((l, i) => i > at && !l);
    return lines.slice(at + 1, until < 0 ? undefined : until).map((l) => {
      const cells = l.split(',');
      return Object.fromEntries(names.map((name, i) => [name, cells[i] ?? '']));
    });
  });
  if (!lines.some((l) => l.startsWith('spin,'))) throw new Error("That doesn't look like a copied history: its table is missing.");
  const each = (row, what) => Object.fromEntries(KEYS.map((r) => [r, Number(row[`${what}.${r}`]) || 0]));
  const rows = tables[0].map((r) => ({ ...Object.fromEntries(['spin', 'expedition', 'air', 'soil', 'water', 'heat', 'life', 'buildings', 'slime'].map((k) => [k, Number(r[k]) || 0])), made: each(r, 'made'), used: each(r, 'used') }));
  if (rows.length < 2) throw new Error('There are only a few minutes in it so far. A graph needs at least two spins.');
  let number = rows.at(-1).expedition;
  const expeditions = tables[1].map((e) => ({
    build: e.build, how: e.ended, spins: Number(e.spins) || 0, built: Number(e.built) || 0, lost: Number(e.lost) || 0, tier: Number(e.tier) || 1, number: number-- > 0 ? number + 1 : 0,
    // (Older expeditions didn't count these.)
    ...(e['recovered.to'] !== '' && { from: Number(e['recovered.from']), to: Number(e['recovered.to']), made: each(e, 'made'), used: Object.fromEntries(Object.keys(USES).map((u) => [u, each(e, u)])), partial: e.counted === 'partial' }),
  }));
  return { rows, expeditions, sample: false };
}
