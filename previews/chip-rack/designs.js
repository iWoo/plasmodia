// The abstract designs: what's drawn on a chip in place of its initials, so no design needs translating. Each has one
// drawing for every kind of chip, different enough to tell them apart without their colours.
//
// Places are measured from the chip's middle: 14 is about the edge of a square chip (44 for the long one, sideways).
// The pen draws two pixels thick; `tone`: 0 dark, 1 the chip's colour, 2 almost white.

const near = (v) => Math.sign(v) * Math.round(Math.abs(v));

/** Drawing tools over `plot(x, y, tone)`, which colours one pixel. */
function pen(plot) {
  const dab = (x, y, tone = 1) => { for (const i of [-1, 0]) for (const j of [-1, 0]) plot(near(x) + i, near(y) + j, tone); };
  const line = (points, tone = 1) => {
    for (let i = 1; i < points.length; i++) {
      const [[x0, y0], [x1, y1]] = [points[i - 1], points[i]];
      const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) || 1;
      for (let k = 0; k <= n; k++) dab(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n, tone);
    }
  };
  const loop = (points, tone) => line([...points, points[0]], tone);
  /** A filled box: its corner, width and height. */
  const box = (x, y, w, h, tone = 1) => { for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) plot(x + i, y + j, tone); };
  const disc = (x, y, r, tone = 1) => {
    for (let i = Math.floor(x - r); i <= x + r; i++) for (let j = Math.floor(y - r); j <= y + r; j++) if (Math.hypot(i + 0.5 - x, j + 0.5 - y) <= r) plot(i, j, tone);
  };
  /** A curve: `at` gives a place for t from 0 to 1. */
  const curve = (at, tone = 1, steps = 400) => { for (let k = 0; k <= steps; k++) dab(...at(k / steps), tone); };
  const ring = (x, y, r, tone = 1) => curve((t) => [x + r * Math.cos(t * TURN), y + r * Math.sin(t * TURN)], tone);
  /** `n` places evenly round a circle; `from`: where the first is (0 is the top), in turns. */
  const round = (n, r, from = 0, x = 0, y = 0) => Array.from({ length: n }, (_, i) => [x + r * Math.sin((i / n + from) * TURN), y - r * Math.cos((i / n + from) * TURN)]);
  const mirror = (points, tone) => { line(points, tone); line(points.map(([x, y]) => [-x, y]), tone); };
  /** A solder pad: a small bright square with a dark middle. */
  const pad = (x, y) => { box(x - 3, y - 3, 6, 6, 2); box(x - 1, y - 1, 2, 2, 0); };
  return { dab, line, loop, box, disc, curve, ring, round, mirror, pad };
}
const TURN = Math.PI * 2;

const icons = {
  // A building and its four neighbours.
  cluster: (p) => { p.box(-4, -4, 8, 8, 2); for (const [x, y] of [[-3, -13], [-3, 7], [-13, -3], [7, -3]]) p.box(x, y, 6, 6); },
  // Growing, step by step.
  learning: (p) => [5, 10, 16, 23].forEach((h, i) => p.box(-13 + i * 7, 12 - h, 5, h, i === 3 ? 2 : 1)),
  armoured: (p) => { p.loop([[0, -12], [11, -8], [11, 1], [7, 8], [0, 13], [-7, 8], [-11, 1], [-11, -8]]); p.mirror([[0, -4], [5, -2], [5, 1], [0, 6]], 2); },
  // Going down, to a low line.
  efficient: (p) => { p.mirror([[-9, -12], [0, -4]]); p.mirror([[-9, -4], [0, 4]]); p.box(-10, 9, 20, 3, 2); },
  insulated: (p) => p.round(6, 13).forEach(([x, y], i) => {
    p.line([[0, 0], [x, y]]);
    const [a, b] = [i / 6 - 0.1, i / 6 + 0.1].map((t) => [x * 0.5 + 5 * Math.sin(t * TURN), y * 0.5 - 5 * Math.cos(t * TURN)]);
    p.line([a, [x * 0.5, y * 0.5], b], 2);
  }),
  // The sun, kept off by a plate.
  heatshield: (p) => { p.disc(0, -2, 5, 2); p.round(5, 1, -0.25).forEach((_, i) => { const a = (-0.25 + i * 0.125) * TURN; p.line([[8 * Math.sin(a), -2 - 8 * Math.cos(a)], [11 * Math.sin(a), -2 - 11 * Math.cos(a)]]); }); p.box(-13, 5, 26, 3); p.box(-9, 10, 18, 2, 1); },
  // A battery cell, and an eye keeping watch.
  capacitor: (p) => { p.box(-12, -8, 21, 2); p.box(-12, 6, 21, 2); p.box(-12, -8, 2, 16); p.box(9, -8, 2, 16); p.box(11, -3, 3, 6); for (const x of [-8, -2, 4]) p.box(x, -4, 3, 8, 2); },
  sentinel: (p) => { p.curve((t) => [-13 + 26 * t, -9 * Math.sin(Math.PI * t)]); p.curve((t) => [-13 + 26 * t, 9 * Math.sin(Math.PI * t)]); p.ring(0, 0, 4); p.box(-1, -1, 2, 2, 2); for (const x of [-7, 0, 7]) p.line([[x, 11], [x, 13]]); },
  core: (p) => { p.disc(0, 0, 4, 2); p.ring(0, 0, 10); for (const [x, y] of p.round(3, 10)) p.disc(x, y, 3, 2); },
  lens: (p) => { p.curve((t) => [-13 + 26 * t, -8 * Math.sin(Math.PI * t)]); p.curve((t) => [-13 + 26 * t, 8 * Math.sin(Math.PI * t)]); p.disc(0, 0, 4, 2); },
  crystal: (p) => { p.line([[3, -11], [-4, 1], [4, -1], [-3, 11]], 2); p.line([[2, -11], [-5, 1]], 1); },
  twin: (p) => { for (const x of [-36, 16]) { p.box(x, -10, 20, 20); p.box(x + 3, -7, 14, 14, 0); p.box(x + 6, -4, 8, 8, 2); } for (const y of [-6, -1, 4]) p.box(-14, y, 28, 2); },
};

const circuits = {
  cluster: (p) => { for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.line([[0, 0], [x * 6, y * 6], [x * 10, y * 10]]); p.pad(x * 10, y * 10); } p.box(-5, -5, 10, 10, 2); p.box(-2, -2, 4, 4, 0); },
  learning: (p) => { p.line([[-10, 10], [-10, 4], [-3, 4], [-3, -3], [4, -3], [4, -10], [10, -10]]); p.line([[-3, 10], [4, 10], [4, 4], [10, 4], [10, -2]], 0.5); p.pad(-10, 10); p.pad(10, -10); },
  armoured: (p) => { for (const y of [-1, 1]) { p.line([[-12, y * 4], [-12, y * 12], [12, y * 12], [12, y * 4]]); p.line([[-7, y * 3], [-7, y * 7], [7, y * 7], [7, y * 3]]); } p.pad(0, 0); },
  // Three lines in, one out.
  efficient: (p) => { p.line([[-9, -10], [-9, -4], [0, 4]]); p.line([[9, -10], [9, -4], [0, 4]]); p.line([[0, -10], [0, 10]]); for (const x of [-9, 0, 9]) p.pad(x, -10); p.pad(0, 10); },
  // A long way round.
  insulated: (p) => { p.line([[-10, -11], [10, -11], [10, -5], [-10, -5], [-10, 1], [10, 1], [10, 7], [-10, 7], [-10, 11]]); p.pad(-10, -10); p.pad(-10, 11); },
  heatshield: (p) => { for (const x of [-11, -6, 0, 6, 11]) { p.line([[0, 9], [x, 9 - Math.abs(x)], [x, -10]]); p.box(x - 2, -13, 4, 4, 2); } p.box(-7, 7, 14, 5, 2); },
  core: (p) => { p.loop(p.round(6, 8)); for (const [x, y] of p.round(3, 13)) p.line([[x * 0.6, y * 0.6], [x, y]]); p.pad(0, 0); for (const [x, y] of p.round(3, 12)) p.disc(x, y, 3, 2); },
  // A coil.
  lens: (p) => { p.curve((t) => [(2 + 11 * t) * Math.sin(t * TURN * 2.5), -(2 + 11 * t) * Math.cos(t * TURN * 2.5)]); p.disc(0, 0, 3, 2); },
  crystal: (p) => { p.line([[0, -12], [0, -8], [-5, -3], [5, -3], [-5, 3], [5, 3], [0, 8], [0, 12]]); p.pad(0, -9); p.pad(0, 9); },
  twin: (p) => { for (const s of [-1, 1]) { p.box(s * 26 - 7, -7, 14, 14, 2); p.box(s * 26 - 4, -4, 8, 8, 0); for (const y of [-5, 0, 5]) p.line([[s * 34, y], [s * 39, y * 2]]); p.line([[s * 26, -8], [s * 26, -12]]); p.line([[s * 26, 8], [s * 26, 12]]); } p.line([[-18, -4], [-8, -4], [0, 4], [18, 4]]); p.line([[-18, 4], [-8, 4], [0, -4], [18, -4]]); },
};

/** Atoms are places with a size; bonds join them by number. */
const molecule = (atoms, bonds) => (p) => {
  for (const [a, b] of bonds) p.line([atoms[a], atoms[b]], 0.6);
  for (const [x, y, r = 3, tone = 1] of atoms) p.disc(x, y, r, tone);
};
const ringOf = (n, r, from, x, y, size = 2.5) => pen(() => {}).round(n, r, from, x, y).map((at) => [...at, size]);
const bondsRound = (n, first = 0) => Array.from({ length: n }, (_, i) => [first + i, first + ((i + 1) % n)]);
const molecules = {
  cluster: molecule([[0, 0, 5, 2], [-10, -8, 3], [10, -8, 3], [-10, 8, 3], [10, 8, 3]], [[0, 1], [0, 2], [0, 3], [0, 4]]),
  learning: molecule([[-11, 9, 2], [-5, 2, 2.5], [1, 5, 3], [8, -7, 5, 2]], [[0, 1], [1, 2], [2, 3]]),
  armoured: (p) => { molecule(ringOf(6, 11, 0, 0, 0, 3), bondsRound(6))(p); p.ring(0, 0, 5, 2); },
  efficient: molecule([[0, -5, 6, 2], [-9, 7, 3.5], [9, 7, 3.5]], [[0, 1], [0, 2]]),
  insulated: molecule([[0, 0, 2.5, 2], ...ringOf(3, 7, 0, 0, 0, 2.5), ...[-0.07, 0.07].flatMap((d) => ringOf(3, 13, d, 0, 0, 2))], [[0, 1], [0, 2], [0, 3], [1, 4], [2, 5], [3, 6], [1, 7], [2, 8], [3, 9]]),
  heatshield: molecule([...ringOf(5, 8, 0.5, -3, -3), [8, 6, 2.5], [12, 12, 3, 2]], [...bondsRound(5), [4, 5], [5, 6]]),
  // Two layers holding charge between them, and a ring with a feeler out on each side.
  capacitor: molecule([...[-10, 0, 10].map((x) => [x, -7, 3]), ...[-10, 0, 10].map((x) => [x, 7, 3]), [0, 0, 2.5, 2]], [[0, 1], [1, 2], [3, 4], [4, 5], [1, 6], [6, 4]]),
  sentinel: molecule([...ringOf(4, 6, 0.125, 0, 0, 2.5), [0, 0, 2.5, 2], ...ringOf(4, 14, 0.125, 0, 0, 2.5)], [...bondsRound(4), [0, 5], [1, 6], [2, 7], [3, 8]]),
  core: molecule([[0, 0, 5, 2], ...ringOf(3, 11, 0, 0, 0, 3)], [[0, 1], [0, 2], [0, 3], [1, 2], [2, 3], [3, 1]]),
  lens: (p) => { p.ring(0, 0, 11, 0.6); p.ring(0, 0, 6, 0.6); p.disc(0, 0, 3, 2); p.disc(11, 0, 2.5); p.disc(-11, 0, 2.5); p.disc(0, -6, 2.5); },
  crystal: molecule([...ringOf(4, 10, 0, 0, 0, 2.5), [0, 0, 3, 2]], [...bondsRound(4), [0, 4], [1, 4], [2, 4], [3, 4]]),
  twin: molecule([...ringOf(6, 10, 0.25, -18, 0, 3), ...ringOf(6, 10, 0.25, 18, 0, 3), [-37, 0, 3, 2], [37, 0, 3, 2]], [...bondsRound(6), ...bondsRound(6, 6), [0, 9], [3, 12], [6, 13]]),
};

const polar = (r, turns = 1) => (t) => { const a = t * TURN * turns; return [r(a, t) * Math.sin(a), -r(a, t) * Math.cos(a)]; };
/** One side of a snowflake curve, folded `deep` times. */
const koch = ([x0, y0], [x1, y1], deep) => {
  if (!deep) return [[x0, y0]];
  const [dx, dy] = [(x1 - x0) / 3, (y1 - y0) / 3];
  const [a, b] = [[x0 + dx, y0 + dy], [x0 + dx * 2, y0 + dy * 2]];
  const tip = [a[0] + dx * 0.5 + dy * 0.866, a[1] + dy * 0.5 - dx * 0.866];
  return [[[x0, y0], a], [a, tip], [tip, b], [b, [x1, y1]]].flatMap(([s, e]) => koch(s, e, deep - 1));
};
const maths = {
  // A rose with four petals.
  cluster: (p) => { p.curve(polar((a) => 14 * Math.sin(2 * a))); p.disc(0, 0, 2, 2); },
  // A spiral that grows as it turns.
  learning: (p) => { p.curve(polar((a, t) => 1.2 * Math.exp(2.4 * t), 2.1)); p.disc(0, 0, 2, 2); },
  // Squares inside squares.
  armoured: (p) => { p.loop([[-12, -12], [12, -12], [12, 12], [-12, 12]]); p.loop([[0, -11], [11, 0], [0, 11], [-11, 0]]); p.box(-4, -4, 8, 8, 2); },
  // A wave dying down.
  efficient: (p) => { p.box(-13, 0, 26, 1, 0.4); p.curve((t) => [-13 + 26 * t, -13 * Math.exp(-2.6 * t) * Math.cos(t * TURN * 2.5)]); },
  insulated: (p) => { const c = p.round(3, 14); p.loop([0, 1, 2].flatMap((i) => koch(c[i], c[(i + 1) % 3], 2))); },
  heatshield: (p) => { p.curve(polar((a) => 10.5 + 2.8 * Math.cos(8 * a)), 1, 900); p.ring(0, 0, 4, 2); },
  // Charge building up in steps, and a sweep going round.
  capacitor: (p) => { for (const [i, h] of [6, 12, 18, 24].entries()) p.curve((t) => [-13 + i * 7 + 5 * t, 12 - h * (1 - Math.exp(-4 * t))], i === 3 ? 2 : 1); p.box(-13, 12, 26, 1, 0.4); },
  sentinel: (p) => { p.ring(0, 0, 13, 0.7); p.ring(0, 0, 7, 0.5); p.line([[0, 0], [9, -9]], 2); p.line([[0, 0], [12, -4]], 0.7); p.disc(-5, 5, 2.5, 2); },
  // A knot with three lobes.
  core: (p) => p.curve((t) => { const a = t * TURN; return [4.2 * (Math.sin(a) + 2 * Math.sin(2 * a)), -4.2 * (Math.cos(a) - 2 * Math.cos(2 * a))]; }, 1, 900),
  lens: (p) => { p.curve((t) => [13 * Math.cos(t * TURN), 5 * Math.sin(t * TURN)]); p.curve((t) => [5 * Math.cos(t * TURN), 13 * Math.sin(t * TURN)]); p.disc(0, 0, 2, 2); },
  // Straight lines that make a curve.
  crystal: (p) => { for (const [x, y] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) p.curve((t) => [x * 13 * Math.cos((t * TURN) / 4) ** 3, y * 13 * Math.sin((t * TURN) / 4) ** 3], 1, 60); p.disc(0, 0, 2, 2); },
  // Two waves crossing.
  twin: (p) => { for (const s of [1, -1]) p.curve((t) => [-38 + 76 * t, s * 10 * Math.sin(t * TURN * 1.5)], s > 0 ? 1 : 0.5, 600); for (const x of [-38, -12.7, 12.7, 38]) p.disc(x, 0, 3, 2); },
};

// An alphabet of signs from nowhere: straight strokes at even angles, always one gap and one lit point.
const glyphs = {
  cluster: (p) => { p.line([[-9, -11], [-9, 11]]); p.line([[-9, 0], [3, 0]]); p.line([[9, -11], [3, -5], [3, 5], [9, 11]]); p.disc(10, 0, 2.5, 2); },
  learning: (p) => { p.line([[-9, 11], [-9, -4], [0, -12], [9, -4]]); p.line([[0, -4], [0, 11]]); p.line([[0, 11], [9, 11]]); p.disc(9, 4, 2.5, 2); },
  armoured: (p) => { p.line([[-10, -11], [10, -11], [10, 3]]); p.line([[-10, -4], [-10, 11], [3, 11]]); p.line([[-3, -4], [3, -4], [3, 4], [-3, 4]]); p.disc(10, 10, 2.5, 2); },
  efficient: (p) => { p.line([[0, -12], [0, 4]]); p.line([[-10, -5], [-10, 3], [0, 12], [10, 3], [10, -5]]); p.disc(-9, -11, 2.5, 2); },
  insulated: (p) => { p.line([[-10, -11], [10, 11]]); p.line([[10, -11], [4, -5]]); p.line([[-10, 11], [-4, 5]]); p.line([[-10, -3], [-10, 3]]); p.disc(10, 0, 2.5, 2); },
  heatshield: (p) => { p.line([[-11, -10], [11, -10]]); p.line([[-7, -3], [0, 4], [7, -3]]); p.line([[-11, 3], [-3, 11]]); p.line([[11, 3], [3, 11]]); p.disc(0, -4, 2.5, 2); },
  core: (p) => { p.line([[-8, 6], [0, -8], [8, 6]]); p.line([[-4, 11], [4, 11]]); p.disc(0, 3, 2.5, 2); },
  lens: (p) => { p.line([[4, -11], [-6, -6], [-6, 6], [4, 11]]); p.line([[1, -4], [1, 4]]); p.disc(8, 0, 2.5, 2); },
  crystal: (p) => { p.line([[-5, -4], [0, -9], [5, -4], [-5, 4], [0, 9], [5, 4]]); p.disc(-8, 0, 2, 2); },
  twin: (p) => { for (const s of [-1, 1]) { p.line([[s * 34, -10], [s * 22, -10], [s * 22, 10]]); p.line([[s * 34, 0], [s * 34, 10]]); } p.line([[-14, 0], [-6, -8], [6, 8], [14, 0]]); p.disc(-28, 0, 2.5, 2); p.disc(28, 0, 2.5, 2); },
};

/** A modern processor seen from above: blocks on a die, a hair apart. [x, y, width, height, tone] */
const die = (...blocks) => (p) => {
  for (const [x, y, w, h, tone] of blocks)
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) {
      // (A sheen from the top left, as on polished silicon.)
      const sheen = Math.max(0, 1 - Math.abs(((i + x + j + y + 60) % 24) - 6) / 7) * 0.3;
      p.box(x + i, y + j, 1, 1, tone + sheen);
    }
};
const cells = (x, y, across, down, size, gap, tone) => Array.from({ length: across * down }, (_, i) => [x + (i % across) * (size + gap), y + Math.floor(i / across) * (size + gap), size, size, tone]);
const sleek = {
  cluster: die(...cells(-13, -13, 2, 2, 12, 2, 0.45), [-4, -4, 8, 8, 1.4]),
  learning: die(...[0, 1, 2, 3].flatMap((i) => [[-13 + i * 7, -13, 5, 18 - i * 6, 0.25], [-13 + i * 7, 6 - i * 6, 5, 7 + i * 6, 0.6 + i * 0.25]])),
  armoured: die([-13, -13, 26, 3, 0.5], [-13, 10, 26, 3, 0.5], [-13, -9, 3, 18, 0.5], [10, -9, 3, 18, 0.5], [-8, -8, 16, 16, 0.9]),
  efficient: die([-13, -13, 26, 17, 0.25], [-13, 6, 17, 7, 0.45], [6, 6, 7, 7, 1.5]),
  insulated: die(...[0, 1, 2, 3, 4].map((i) => [-13, -13 + i * 5.5 - (i % 2) * 0.5, 26, 4, i % 2 ? 0.3 : 0.9])),
  heatshield: die(...[0, 1, 2, 3, 4, 5].map((i) => [-13 + i * 4 + (i > 2 ? 2 : 0), -13, 3, 16, 0.35]), [-13, 5, 26, 8, 1]),
  core: die([-14, -14, 13, 13, 0.4], [1, -14, 13, 13, 0.6], [-14, 1, 13, 13, 0.6], [1, 1, 13, 13, 0.4], [-5, -5, 10, 10, 1.5]),
  lens: (p) => { for (const [r, tone] of [[14, 0.35], [10, 0], [9, 0.7], [5, 0], [4, 1.6]]) p.disc(0, 0, r, tone); p.box(-14, -1, 28, 2, 0); },
  crystal: (p) => { for (let x = -14; x < 14; x++) for (let y = -14; y < 14; y++) { const [a, b] = [x + 0.5, y + 0.5]; if (Math.abs(a) >= 1 && Math.abs(b) >= 1) p.box(x, y, 1, 1, Math.abs(a) + Math.abs(b) < 6 ? 1.6 : a * b > 0 ? 0.35 : 0.75); } },
  twin: die([-39, -13, 26, 26, 0.45], [13, -13, 26, 26, 0.45], [-34, -8, 16, 16, 1.2], [18, -8, 16, 16, 1.2], ...[0, 1, 2, 3].map((i) => [-11, -12 + i * 7, 22, 3, 0.7])),
};

/** Every design: its name, what it's about, and its drawings (none for the letters). */
export const DESIGNS = {
  letters: { name: 'Letters', about: 'The cards so far. They need new initials in every language.' },
  icons: { name: 'Icons', about: 'A picture of what the chip does: neighbours, growth, a shield, a snowflake.', draw: icons },
  circuits: { name: 'Circuit traces', about: 'Lines and solder pads, like the board they plug into.', draw: circuits },
  molecules: { name: 'Molecules', about: 'Atoms and bonds. The most like chemistry, so the closest to the periodic table.', draw: molecules },
  maths: { name: 'Curves', about: 'Shapes from mathematics: a rose, a spiral, a fading wave, a snowflake curve, a knot.', draw: maths },
  glyphs: { name: 'Signs', about: 'An invented alphabet, in the spirit of runes but built like a technical code: even angles, one lit point each.', draw: glyphs },
  sleek: { name: 'Modern chips', about: 'A processor from above: glossy blocks on a black die, without the old gold pins.', draw: sleek },
};

/** Draws a design's picture for one kind of chip. */
export const drawDesign = (design, kind, plot) => DESIGNS[design].draw[kind](pen(plot));
