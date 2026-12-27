// The slots and the chips, drawn as pixels: a shape is a set of filled pixels, used for both, so they always match.

import { drawDesign } from './designs.js';

const inside = {
  square: (x, y, w, h) => !((x < 1 || x >= w - 1) && (y < 1 || y >= h - 1)),
  // Keyed: a notch in the middle of its top edge.
  long: (x, y, w, h) => !((x < 3 || x >= w - 3) && (y < 3 || y >= h - 3)) && !(Math.abs(x - (w - 1) / 2) < w * 0.06 && y < h * 0.13),
  hex: (x, y, w, h) => { const i = (Math.abs(y - (h - 1) / 2) / (h / 2)) * w * 0.27; return x >= i && x <= w - 1 - i; },
  round: (x, y, w, h) => Math.hypot(x - (w - 1) / 2, y - (h - 1) / 2) <= w / 2,
  diamond: (x, y, w, h) => Math.abs(x - (w - 1) / 2) + Math.abs(y - (h - 1) / 2) <= w / 2,
};

const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const made = new Map();
const once = (key, make) => made.get(key) ?? (made.set(key, make()), made.get(key));

/** How deep each pixel of a shape lies: 0 on its edge, then 1, 2 ... (-1: outside). */
function depths(shape, w, h) {
  const deep = new Int16Array(w * h).fill(-1);
  let left = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inside[shape](x, y, w, h)) left.push([x, y]);
  for (let n = 0; left.length; n++) {
    const still = new Set(left.map(([x, y]) => y * w + x));
    const edge = left.filter(([x, y]) => x === 0 || y === 0 || x === w - 1 || y === h - 1 || !still.has(y * w + x - 1) || !still.has(y * w + x + 1) || !still.has((y - 1) * w + x) || !still.has((y + 1) * w + x));
    for (const [x, y] of edge) deep[y * w + x] = n;
    left = left.filter(([x, y]) => deep[y * w + x] < 0);
  }
  return deep;
}

/** A slot's picture, as an address. (24 pixels a slot; the long one covers two and the gap between.) */
export const slotPicture = (shape, fill, edge) =>
  once(`${shape}${fill}${edge}`, () => {
    const c = canvas(shape === 'long' ? 55 : 24, 24);
    const g = c.getContext('2d');
    depths(shape, c.width, 24).forEach((d, i) => {
      if (d < 0) return;
      g.fillStyle = d ? fill : edge;
      g.fillRect(i % c.width, Math.floor(i / c.width), 1, 1);
    });
    return c.toDataURL();
  });

// Letters as rows of pixels, large (5 x 7) and small (3 x 5). Only the ones the chips' names need.
const BIG = {
  A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 10001 11110 10001 10001 11110', C: '01110 10001 10000 10000 10000 10001 01110',
  D: '11110 10001 10001 10001 10001 10001 11110', E: '11111 10000 10000 11110 10000 10000 11111', H: '10001 10001 10001 11111 10001 10001 10001',
  I: '11111 00100 00100 00100 00100 00100 11111', L: '10000 10000 10000 10000 10000 10000 11111', P: '11110 10001 10001 11110 10000 10000 10000',
  R: '11110 10001 10001 11110 10100 10010 10001', T: '11111 00100 00100 00100 00100 00100 00100',
};
const SMALL = {
  C: '111 100 100 100 111', D: '110 101 101 101 110', F: '111 100 110 100 100', L: '100 100 100 100 111', O: '111 101 101 101 111', S: '111 100 111 001 111',
  0: '111 101 101 101 111', 1: '010 110 010 010 111', 2: '111 001 111 100 111', 3: '111 001 011 001 111', 4: '101 101 111 001 001', 5: '111 100 111 001 111',
  6: '111 100 111 101 111', 7: '111 001 001 010 010', 8: '111 101 111 101 111', 9: '111 101 111 001 111',
};
function write(g, font, text, x, y, size) {
  for (const letter of text) {
    const rows = font[letter].split(' ');
    rows.forEach((row, r) => [...row].forEach((on, c) => on === '1' && g.fillRect(x + c * size, y + r * size, size, size)));
    x += (rows[0].length + 1) * size;
  }
}
const wide = (font, text, size) => [...text].reduce((n, l) => n + (font[l].indexOf(' ') + 1) * size, -size);

/** A blank chip: black, with a line of its family's colour two pixels in from the edge, and a glow inside it. */
function blank(shape, colour) {
  const [w, h] = [shape === 'long' ? 102 : 40, 40];
  const c = canvas(w, h);
  const g = c.getContext('2d');
  const deep = depths(shape, w, h);
  deep.forEach((d, i) => {
    if (d < 0) return;
    const [x, y] = [i % w, Math.floor(i / w)];
    g.globalAlpha = 1;
    g.fillStyle = d ? '#030406' : '#1c222b';
    g.fillRect(x, y, 1, 1);
    if (d < 2) return;
    g.globalAlpha = d === 2 ? 1 : 0.42 * Math.max(0, 1 - (d - 3) / 8) ** 1.4;
    g.fillStyle = colour;
    g.fillRect(x, y, 1, 1);
  });
  g.globalAlpha = 1;
  return { c, g, w, h, deep };
}

/** A chip with the initials of what it does, like a card from the periodic table, and (where there's room) its strength in the corner. */
export const chipPicture = (shape, colour, initials, strength) =>
  once(`chip ${shape} ${colour} ${initials} ${strength}`, () => {
    const { c, g, w, h } = blank(shape, colour);
    g.fillStyle = colour;
    const corner = shape === 'square' || shape === 'long';
    // (Two initials in the narrow shapes: the small letters.)
    const font = corner ? BIG : SMALL;
    const size = shape === 'diamond' ? 2 : 3;
    write(g, font, initials, Math.round((w - wide(font, initials, size)) / 2), Math.round((h - (corner ? 7 : 5) * size) / 2) + (corner ? 2 : 0), size);
    if (corner) {
      g.globalAlpha = 0.75;
      write(g, SMALL, String(strength), 6, 6, 1);
    }
    return c.toDataURL();
  });

/** Dark (0), the colour itself (1), almost white (2), and everything between. */
function toned(colour, tone) {
  const rgb = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));
  const mix = tone <= 1 ? rgb.map((v, i) => [3, 4, 6][i] + (v - [3, 4, 6][i]) * tone) : rgb.map((v) => v + (255 - v) * Math.min(1, tone - 1) * 0.8);
  return `rgb(${mix.map(Math.round).join(' ')})`;
}

/** A chip with an abstract design (see designs.js): no letters or numbers, so nothing to translate. */
export const designPicture = (shape, colour, design, kind) =>
  once(`design ${design} ${kind} ${colour}`, () => {
    const { c, g, w, h, deep } = blank(shape, colour);
    drawDesign(design, kind, (x, y, tone) => {
      const [px, py] = [Math.round(x) + w / 2, Math.round(y) + h / 2];
      // (Never over the coloured line, whatever the chip's shape.)
      if (px < 0 || py < 0 || px >= w || py >= h || deep[py * w + px] < 4) return;
      g.fillStyle = toned(colour, tone);
      g.fillRect(px, py, 1, 1);
    });
    return c.toDataURL();
  });
