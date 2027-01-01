// Icons for the view, 16 x 16 like the thermometer, drawn from a made-up hill: a pixel is on where one height step meets the next.

const bump = (x, y, cx, cy, rx, ry) => Math.exp(-(((x - cx) / rx) ** 2) - ((y - cy) / ry) ** 2);
/** Steps of a hill's height, as lines. */
const steps = (hill, cuts) => (x, y) => {
  const level = (a, b) => cuts.filter((c) => hill(a, b) >= c).length;
  const here = level(x, y);
  return here > Math.min(level(x + 1, y), level(x - 1, y), level(x, y + 1), level(x, y - 1));
};

/** The edge of a shape: its pixels with one outside it beside them. */
const edge = (inside) => (x, y) => inside(x, y) && !(inside(x - 1, y) && inside(x + 1, y) && inside(x, y - 1) && inside(x, y + 1));
const disc = (cx, cy, r) => (x, y) => Math.hypot(x - cx, y - cy) <= r;
const any = (...parts) => (x, y) => parts.some((on) => on(x, y));

export const ICONS = {
  hill: { name: 'One hill', on: steps((x, y) => bump(x + (y - 7.5) * 0.25, y, 8, 7.5, 7, 6), [0.3, 0.6, 0.88]) },
  slope: { name: 'Steep side', on: any(edge(disc(7.5, 7.5, 7.2)), edge(disc(8.5, 8.5, 4.3)), edge(disc(9.5, 9.5, 1.5))) },
  ridge: { name: 'Long ridge', on: steps((x, y) => { const [u, v] = [(x - 7.5 + y - 7.5) * 0.71, (x - y) * 0.71]; return Math.exp(-((u / 9) ** 2) - (v / 4.6) ** 2); }, [0.32, 0.78]) },
  valley: { name: 'River valley', on: (x, y) => y > 0 && y < 15 && [-6, -2.6, 2.6, 6].some((off) => Math.round(7.5 + off + Math.sin(y / 2.6) * (off < 0 ? 1.3 : 1.7)) === x) },
  ridges: { name: 'Hills in rows', on: (x, y) => x > 0 && x < 15 && [[6, 10, 4], [10, 5, 4.5], [14, 10.5, 4]].some(([base, cx, tall], k, all) => { const line = (row) => Math.round(row[0] - row[2] * Math.exp(-(((x - row[1]) / 2.3) ** 2))); return y === line(all[k]) && all.slice(k + 1).every((near) => y < line(near)); }) },
  summit: { name: 'Summit mark', on: any(edge(disc(7.5, 7.5, 7.2)), (x, y) => y >= 5 && y <= 9 && Math.abs(x - 7.5) <= (y - 5) * 0.75 + 0.5) },
  sheet: { name: 'Map sheet', on: (x, y) => edge((a, b) => a >= 1 && a <= 14 && b >= 1 && b <= 14)(x, y) || (x > 1 && x < 14 && y > 1 && y < 14 && [5, 8.6, 12.2].some((r) => edge(disc(14, 14, r))(x, y))) },
};

export function drawIcon(canvas, id, colour) {
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, 16, 16);
  c.fillStyle = colour;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (ICONS[id].on(x, y)) c.fillRect(x, y, 1, 1);
}
