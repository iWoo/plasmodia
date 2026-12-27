// The slots and the special chips, drawn as pixels: a shape is a set of filled pixels, used for both, so they always match.

const inside = {
  square: (x, y, w, h) => !((x < 1 || x >= w - 1) && (y < 1 || y >= h - 1)),
  // Keyed: a notch in the middle of its top edge.
  long: (x, y, w, h) => !((x < 3 || x >= w - 3) && (y < 3 || y >= h - 3)) && !(Math.abs(x - (w - 1) / 2) < w * 0.06 && y < h * 0.13),
  hex: (x, y, w, h) => { const i = (Math.abs(y - (h - 1) / 2) / (h / 2)) * w * 0.27; return x >= i && x <= w - 1 - i; },
  round: (x, y, w, h) => Math.hypot(x - (w - 1) / 2, y - (h - 1) / 2) <= w / 2,
  diamond: (x, y, w, h) => Math.abs(x - (w - 1) / 2) + Math.abs(y - (h - 1) / 2) <= w / 2,
};

function paint(g, shape, x0, y0, w, h, fill, edge) {
  const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && inside[shape](x, y, w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!on(x, y)) continue;
      g.fillStyle = edge && !(on(x - 1, y) && on(x + 1, y) && on(x, y - 1) && on(x, y + 1)) ? edge : fill;
      g.fillRect(x0 + x, y0 + y, 1, 1);
    }
}
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const made = new Map();
const once = (key, make) => made.get(key) ?? (made.set(key, make()), made.get(key));

/** A slot's picture, as an address. (24 pixels a slot; the long one covers two and the gap between.) */
export const slotPicture = (shape, fill, edge) =>
  once(`${shape}${fill}${edge}`, () => {
    const c = canvas(shape === 'long' ? 55 : 24, 24);
    paint(c.getContext('2d'), shape, 0, 0, c.width, 24, fill, edge);
    return c.toDataURL();
  });

/** A special chip's picture: a green board with gold contacts and a bright core, all in the slot's shape. */
export const chipPicture = (shape, colour) =>
  once(`chip${shape}${colour}`, () => {
    const w = shape === 'long' ? 82 : 32;
    const c = canvas(w, 32);
    const g = c.getContext('2d');
    paint(g, shape, 0, 0, w, 32, '#20402c', '#8a6a30');
    paint(g, shape, 3, 3, w - 6, 26, '#1a3324', '#2f5c3c');
    for (const x of shape === 'long' ? [w * 0.27, w * 0.73] : [w / 2]) {
      const s = shape === 'long' ? 'square' : shape;
      paint(g, s, Math.round(x) - 7, 9, 14, 14, colour, '#ffffff');
      paint(g, s, Math.round(x) - 4, 12, 8, 8, '#ffffff66', '');
    }
    if (shape === 'long') { g.fillStyle = '#8a6a30'; for (let y = 11; y < 22; y += 3) g.fillRect(w / 2 - 6, y, 12, 1); }
    return c.toDataURL();
  });
