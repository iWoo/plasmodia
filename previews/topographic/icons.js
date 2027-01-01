// Icons for the view, 16 x 16 like the thermometer, drawn from a made-up hill: a pixel is on where one height step meets the next.

const bump = (x, y, cx, cy, rx, ry) => Math.exp(-(((x - cx) / rx) ** 2) - ((y - cy) / ry) ** 2);
/** Steps of a hill's height, as lines. */
const steps = (hill, cuts) => (x, y) => {
  const level = (a, b) => cuts.filter((c) => hill(a, b) >= c).length;
  const here = level(x, y);
  return here > Math.min(level(x + 1, y), level(x - 1, y), level(x, y + 1), level(x, y - 1));
};

export const ICONS = {
  peaks: { name: 'Two peaks', on: steps((x, y) => bump(x, y, 4.5, 10.5, 4.6, 4.2) + bump(x, y, 11, 4.5, 4.2, 3.8), [0.28, 0.78]) },
  hill: { name: 'One hill', on: steps((x, y) => bump(x + (y - 7.5) * 0.25, y, 8, 7.5, 7, 6), [0.3, 0.6, 0.88]) },
  waves: { name: 'Winding lines', on: (x, y) => [2, 6, 10, 14].some((row, k) => Math.round(row + Math.sin(x / 2.4 + k * 0.5) * 1.6) === y) && x > 0 && x < 15 },
  layers: { name: 'Stacked layers', on: (x, y) => [[4, 3], [8, 5], [12, 7]].some(([cy, rx]) => { const d = (px, py) => ((px - 7.5) / rx) ** 2 + ((py - cy) / 2.6) ** 2 <= 1; return d(x, y) && !(d(x - 1, y) && d(x + 1, y) && d(x, y - 1) && d(x, y + 1)) && (cy === 4 || y >= cy); }) },
};

export function drawIcon(canvas, id, colour) {
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, 16, 16);
  c.fillStyle = colour;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (ICONS[id].on(x, y)) c.fillRect(x, y, 1, 1);
}
