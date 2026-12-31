// The Thermal Siphon from straight above: a tall round cone on three legs, two at the top and one at the bottom.
// Only the left half is worked out; the right half is its mirror image, so the two sides always match exactly.
export const SIZE = 32;
const MIDDLE = 16; // the line the picture is mirrored on: between the 16th and 17th columns
const CENTRE = 13; // how far down the cone's middle is (the bottom leg needs the room)

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, k) => {
  const t = Math.max(0, Math.min(1, k));
  return a.map((v, i) => Math.round(v + (b[i] - v) * t));
};
/** One of a few colours, from dark to light: clear steps, as in pixel art. */
const step = (colours, k) => colours[Math.max(0, Math.min(colours.length - 1, Math.floor(k * colours.length)))];

const STEEL = ['#2c343e', '#46525e', '#66747f', '#8a9aa6', '#b4c2cc', '#e2ecf2'].map(rgb);
const DARK = ['#1e242c', '#2c343e', '#3c4650', '#52606c'].map(rgb);
const COPPER = ['#4a2a22', '#744232', '#a05a3a', '#c87a4a'].map(rgb);
const OBSIDIAN = ['#0c0a12', '#1a1622', '#2e283c', '#6a6084'].map(rgb);
const HEAT = ['#8a3a2a', '#d8602a', '#ff8a3a', '#ffc070', '#fff0d0'].map(rgb);
const BEAM = ['#0e4a5a', '#1a8a9a', '#4ad0e0', '#a0f0ff', '#f4ffff'].map(rgb);

/** Where a point is along a leg: `along` from 0 (the cone's middle) to 1 (the foot), and `off`, its distance from the leg's line. */
function onLeg(x, y, reach) {
  const legs = [[-Math.cos(Math.PI / 6), -0.5], [0, 1]]; // (the third is the mirror image of the first)
  let best = { along: 0, off: 99, foot: 99 };
  for (const [dx, dy] of legs) {
    const along = (x * dx + y * dy) / reach;
    const off = Math.abs(x * dy - y * dx);
    const foot = Math.hypot(x - dx * reach, y - dy * reach);
    if (along > 0 && along <= 1.02 && off < best.off) best = { ...best, along, off };
    best.foot = Math.min(best.foot, foot);
  }
  return best;
}
/** Light from straight above the picture, so it's the same on both sides: 1 on the side facing it, 0 on the far one. */
const lit = (y, d) => 0.5 - (d ? y / d : 0) * 0.5;

/** Each: the colour at a point measured from the cone's middle (d: how far), or nothing where the ground shows. */
export const SIPHONS = [
  {
    id: 'obsidian',
    name: 'Obsidian tower',
    about: 'The one chosen: the game now has it two sectors wide, with three steam ports. The stepped tower with obsidian legs, and a black opening that its laser comes out of.',
    at(x, y, d) {
      const leg = onLeg(x, y, 12.6);
      if (d < 2.6) return rgb('#050408');
      for (const [edge, height] of [[4.2, 1], [6, 0.72], [7.8, 0.46], [9.6, 0.2]]) {
        if (d < edge) return edge - d < 0.75 ? step(DARK, lit(y, d)) : step(STEEL, height * 0.55 + lit(y, d) * 0.42);
      }
      if (leg.foot < 1.2) return OBSIDIAN[3];
      if (leg.foot < 3.2) return OBSIDIAN[lit(y, d) > 0.5 ? 2 : 1];
      if (leg.off < 2.1) return OBSIDIAN[leg.off < 1 ? 2 : 0];
      return null;
    },
  },
  {
    id: 'steps',
    name: 'Stepped tower',
    about: 'Four rings, each higher and narrower than the last, up to a glowing opening. Heavy legs with copper feet.',
    at(x, y, d) {
      const leg = onLeg(x, y, 12.6);
      if (d < 1.6) return HEAT[4];
      if (d < 2.6) return HEAT[2];
      for (const [edge, height] of [[4.2, 1], [6, 0.72], [7.8, 0.46], [9.6, 0.2]]) {
        if (d < edge) return edge - d < 0.75 ? step(DARK, lit(y, d)) : step(STEEL, height * 0.55 + lit(y, d) * 0.42);
      }
      if (leg.foot < 1.5) return COPPER[3];
      if (leg.foot < 3.2) return step(COPPER, 0.3 + lit(y, d) * 0.4);
      if (leg.off < 2.1) return leg.off < 1 ? STEEL[3] : STEEL[1];
      return null;
    },
  },
  {
    id: 'fins',
    name: 'Finned cone',
    about: 'Radiator fins run down the cone from a hot core. Heat glows along the legs on its way up from the ground.',
    at(x, y, d) {
      const leg = onLeg(x, y, 12.8);
      if (d < 1.6) return HEAT[4];
      if (d < 2.6) return HEAT[3];
      if (d < 3.7) return HEAT[1];
      if (d < 9.4) {
        // (Twelve fins, one of them exactly at the bottom, so that they mirror.)
        const turn = (Math.atan2(x, y) / (Math.PI * 2)) * 12;
        const fin = Math.abs(turn - Math.round(turn)) < 0.27;
        if (d > 8.6) return step(STEEL, 0.2 + lit(y, d) * 0.25);
        return fin ? step(STEEL, 0.98 - (d - 3.7) * 0.075) : step(DARK, 0.7 - (d - 3.7) * 0.12);
      }
      if (leg.foot < 1.2) return HEAT[3];
      if (leg.foot < 2.9) return step(COPPER, 0.25 + lit(y, d) * 0.4);
      if (leg.off < 1.1) return HEAT[2];
      if (leg.off < 2.1) return COPPER[1];
      return null;
    },
  },
  {
    id: 'buttress',
    name: 'Smooth cone',
    about: 'A plain polished cone with a cyan lens at the tip. The legs are wide where they hold it and narrow at the ground.',
    at(x, y, d) {
      const leg = onLeg(x, y, 14.2);
      if (d < 1.6) return BEAM[4];
      if (d < 2.6) return BEAM[2];
      if (d < 3.5) return BEAM[0];
      if (d < 8.6) return step(STEEL, 0.98 - (d - 3.5) * 0.1 - (1 - lit(y, d)) * 0.3);
      if (d < 9.5) return DARK[1];
      const width = 4.6 - leg.along * 3.1;
      if (leg.off < width) return leg.off < 1 ? STEEL[4] : leg.off < width - 1 ? STEEL[2] : STEEL[1];
      return null;
    },
  },
  {
    id: 'deck',
    name: 'Triangular deck',
    about: 'A slim cone wound with glowing coils, on a three-cornered platform that joins the legs.',
    at(x, y, d) {
      const leg = onLeg(x, y, 12.2);
      if (d < 1.6) return BEAM[4];
      if (d < 2.4) return BEAM[2];
      if (d < 7) return Math.floor(d - 2.4) % 2 ? HEAT[d < 4.6 ? 3 : 2] : step(STEEL, 0.75 - d * 0.05 + lit(y, d) * 0.25);
      if (d < 7.9) return DARK[0];
      if (leg.foot < 1.4) return STEEL[4];
      if (leg.foot < 3.2) return step(STEEL, 0.2 + lit(y, d) * 0.25);
      // (How far out towards the middle of the nearest side of the triangle.)
      const side = Math.max(-y, Math.abs(x) * Math.cos(Math.PI / 6) + y * 0.5);
      if (side < 7.4) return side > 6.4 ? STEEL[2] : DARK[2];
      return null;
    },
  },
];

/** The picture as pixels (red, green, blue, opacity), with the dark edge the other buildings have. */
export function pixels(siphon) {
  const data = new Uint8ClampedArray(SIZE * SIZE * 4);
  const colour = Array.from({ length: SIZE }, (_, row) =>
    Array.from({ length: MIDDLE }, (_, column) => {
      const x = column + 0.5 - MIDDLE;
      const y = row + 0.5 - CENTRE;
      return siphon.at(x, y, Math.hypot(x, y));
    }),
  );
  const solid = (row, column) => Boolean(colour[row]?.[column < MIDDLE ? column : SIZE - 1 - column]);
  for (let row = 0; row < SIZE; row++)
    for (let column = 0; column < MIDDLE; column++) {
      if (!solid(row, column)) continue;
      const edge = !solid(row - 1, column) || !solid(row + 1, column) || !solid(row, column - 1) || !solid(row, column + 1);
      const c = edge ? mix(colour[row][column], rgb('#120d12'), 0.67) : colour[row][column];
      for (const at of [column, SIZE - 1 - column]) data.set([...c, 255], (row * SIZE + at) * 4);
    }
  return data;
}
