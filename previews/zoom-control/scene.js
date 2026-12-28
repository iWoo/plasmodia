// A stand-in for the game's picture at any zoom: far orbit, orbit, and the map from far to near.

const load = (name) => {
  const image = new Image();
  image.src = `./art/${name}.png`;
  return image;
};
const art = Object.fromEntries(['command', 'mine', 'solar-panel', 'water-generator', 'bio-generator', 'battery-bank', 'orbiter', 'soil'].map((n) => [n, load(n)]));
/** Resolves once every picture is there. */
export const ready = Promise.all(Object.values(art).map((i) => i.decode()));

/** The zoom levels, furthest first. px: how many pixels a sector takes (on the map). */
export const LEVELS = [
  { px: 0, name: 'Far orbit', height: 'Far orbit', times: 'Far orbit' },
  { px: 0, name: 'Orbit', height: 'Orbit', times: 'Orbit' },
  { px: 4, name: 'Continent', height: '800 km', times: '1x' },
  { px: 8, name: 'Region', height: '400 km', times: '2x' },
  { px: 16, name: 'Area', height: '200 km', times: '4x' },
  { px: 32, name: 'Station', height: '100 km', times: '8x' },
  { px: 48, name: 'Close', height: '65 km', times: '12x', phone: true },
  { px: 64, name: 'Closer', height: '50 km', times: '16x' },
  { px: 96, name: 'Detail', height: '30 km', times: '24x' },
];

const WIDE = 360;
const HIGH = 220;
const land = document.createElement('canvas');
Object.assign(land, { width: WIDE, height: HIGH });
{
  // Hills of a few sizes, added up: low is a lake, high is lighter ground.
  const g = land.getContext('2d');
  const picture = g.createImageData(WIDE, HIGH);
  const colours = [[31, 49, 62], [42, 68, 82], [51, 38, 44], [59, 44, 50], [70, 54, 61], [82, 65, 72]];
  for (let y = 0; y < HIGH; y++)
    for (let x = 0; x < WIDE; x++) {
      const near = Math.hypot(x - WIDE / 2, y - HIGH / 2);
      let h = Math.sin(x * 0.07 + Math.sin(y * 0.05) * 2) + Math.sin(y * 0.09 + Math.sin(x * 0.04) * 2.4) + Math.sin((x + y) * 0.19) * 0.45 + Math.sin(x * 0.31 - y * 0.23) * 0.3;
      if (near < 13) h = Math.max(h, 0.1);
      const step = h < -0.95 ? 0 : h < -0.6 ? 1 : h < 0.35 ? 2 : h < 0.95 ? 3 : h < 1.5 ? 4 : 5;
      picture.data.set([...colours[step], 255], (y * WIDE + x) * 4);
    }
  g.putImageData(picture, 0, 0);
}
const BASE = [['command', 0, 0], ['solar-panel', -1, 0], ['solar-panel', -1, -1], ['mine', 1, 0], ['water-generator', 0, 1], ['bio-generator', 1, 1], ['battery-bank', 0, -1], ['solar-panel', -2, 0], ['solar-panel', 2, -1]];
const STARS = Array.from({ length: 160 }, (_, i) => [(i * 0.61803) % 1, (i * 0.38197 + i * i * 0.0137) % 1, 0.25 + ((i * 7) % 10) / 14]);

/** Draws the zoom `z` (a place in `levels`, between two of them too). */
export function draw(g, w, h, z, levels) {
  g.fillStyle = '#020409';
  g.fillRect(0, 0, w, h);
  g.imageSmoothingEnabled = false;
  if (z < 2) {
    for (const [x, y, a] of STARS) {
      g.fillStyle = `rgb(255 255 255 / ${a})`;
      g.fillRect(Math.round(x * w), Math.round(y * h), 2, 2);
    }
    const r = Math.min(w, h) * (z < 1 ? 0.2 + 0.2 * z : 0.4 + 0.5 * (z - 1) ** 2);
    g.save();
    g.beginPath();
    g.arc(w / 2, h / 2, r, 0, Math.PI * 2);
    g.clip();
    g.drawImage(land, w / 2 - r * 1.7, h / 2 - r * 1.05, r * 3.4, r * 2.1);
    const night = g.createLinearGradient(w / 2 - r, 0, w / 2 + r, 0);
    night.addColorStop(0.35, '#0000');
    night.addColorStop(0.8, '#12062acc');
    g.fillStyle = night;
    g.fillRect(w / 2 - r, h / 2 - r, r * 2, r * 2);
    g.restore();
    g.lineWidth = 2;
    g.strokeStyle = '#8fb8d066';
    g.stroke();
    if (z < 1) {
      g.globalAlpha = 1 - z;
      g.drawImage(art.orbiter, Math.round(w / 2 - 92), Math.round(h / 2 - 47), 184, 94);
      g.globalAlpha = 1;
    }
  }
  if (z <= 1) return;
  const i = Math.max(2, Math.floor(z));
  const near = levels[Math.min(levels.length - 1, i + 1)].px;
  const px = z < 2 ? levels[2].px * (0.6 + 0.4 * (z - 1)) : levels[i].px * (near / levels[i].px) ** (z - i);
  g.globalAlpha = Math.min(1, z - 1);
  g.drawImage(land, w / 2 - (WIDE / 2 + 0.5) * px, h / 2 - (HIGH / 2 + 0.5) * px, WIDE * px, HIGH * px);
  if (px > 7) {
    // (The ground's own marks, only where they can be seen.)
    const size = px * 4;
    g.globalAlpha *= Math.min(0.35, (px - 7) / 30);
    for (let x = (((w / 2) % size) - size) | 0; x < w; x += size) for (let y = (((h / 2) % size) - size) | 0; y < h; y += size) g.drawImage(art.soil, x, y, size, size);
  }
  g.globalAlpha = Math.min(1, z - 1);
  for (const [name, x, y] of BASE) {
    const image = art[name];
    const wide = px * 0.95;
    const high = (wide * image.height) / image.width;
    g.drawImage(image, w / 2 + x * px - wide / 2, h / 2 + y * px - high / 2, wide, high);
  }
  g.globalAlpha = 1;
}
