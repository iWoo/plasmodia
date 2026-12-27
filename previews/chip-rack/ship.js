// The orbiter around the column, drawn as pixels (each two of the screen's): its bay, the window along the top, and the view outside.

/** The same "random" number for the same place, every time. */
const chance = (n) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};
function stars(g, w, h, shift, seed) {
  for (let i = 0; i < (w * h) / 260; i++) {
    const x = (chance(i + seed) * (w + 40) - shift * (0.5 + chance(i + seed + 0.3)) + 1e6 * (w + 40)) % (w + 40);
    g.fillStyle = `rgba(210, 225, 255, ${0.25 + 0.6 * chance(i + seed + 0.6)})`;
    g.fillRect(Math.floor(x), Math.floor(chance(i + seed + 0.1) * h), 1, 1);
  }
}

/** The bay's wall behind the column: ribs, plates and lamps. */
export function drawBay(canvas) {
  const g = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  g.fillStyle = '#0d131b';
  g.fillRect(0, 0, w, h);
  const mid = Math.floor(w / 2);
  for (let x = 8; x < mid; x += 34)
    for (const side of [mid - x - 1, mid + x]) {
      g.fillStyle = '#18212c';
      g.fillRect(side - 3, 0, 7, h);
      g.fillStyle = '#263240';
      g.fillRect(side - 3, 0, 1, h);
      for (let y = 9; y < h; y += 26) {
        g.fillStyle = '#080c11';
        g.fillRect(side - 17, y + 13, 14, 1);
        g.fillStyle = '#34424f';
        g.fillRect(side, y, 1, 1);
      }
      // A lamp down every other rib.
      if ((x - 8) % 68) {
        g.fillStyle = '#123640';
        g.fillRect(side - 1, 20, 3, h - 40);
        g.fillStyle = '#2aa0b0';
        g.fillRect(side, 22, 1, h - 44);
      }
    }
  const shade = g.createLinearGradient(0, 0, w, 0);
  shade.addColorStop(0, '#05080c00');
  shade.addColorStop(0.5, '#05080cd0');
  shade.addColorStop(1, '#05080c00');
  g.fillStyle = shade;
  g.fillRect(0, 0, w, h);
}

/** The planet's edge: a slice of a big circle, darker toward the night side. */
function planet(g, cx, cy, r, w, h, shift) {
  for (let y = Math.max(0, Math.floor(cy - r - 3)); y < Math.min(h, cy + r); y++)
    for (let x = Math.max(0, Math.floor(cx - r - 3)); x < Math.min(w, cx + r + 3); x++) {
      const [dx, dy] = [(x - cx) / r, (y - cy) / r];
      const far = Math.hypot(dx, dy);
      if (far > 1) {
        if (far < 1 + 3 / r) { g.fillStyle = '#3a90b040'; g.fillRect(x, y, 1, 1); }
        continue;
      }
      const a = (x + shift) / 13;
      const land = Math.sin(a + Math.sin(y / 9) * 1.3) + Math.sin(a * 0.43 + y / 7) + 0.5 * Math.sin(a * 2.1 - y / 4);
      const light = Math.max(0.16, Math.min(1, 0.75 - dx * 0.6 - dy * 0.25)) * (1 - 0.35 * far ** 6);
      const [red, green, blue] = dy < -0.9 ? [206, 218, 224] : land > 0.55 ? [92, 62, 68] : land > 0.3 ? [70, 50, 58] : [38, 84, 102];
      g.fillStyle = `rgb(${Math.round((red * light) / 6) * 6}, ${Math.round((green * light) / 6) * 6}, ${Math.round((blue * light) / 6) * 6})`;
      g.fillRect(x, y, 1, 1);
    }
}

/** The window along the top. The planet turns slowly under the ship, so it's only drawn a few times a second. */
let drawnAt = -1;
export function drawWindow(canvas, now) {
  const at = Math.floor(now / 250);
  if (at === drawnAt) return;
  drawnAt = at;
  const g = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  g.fillStyle = '#020308';
  g.fillRect(0, 0, w, h);
  stars(g, w, h, at / 8, 3);
  planet(g, w / 2, 215, 203, w, h, at / 2);
  // The frame between the panes.
  g.fillStyle = '#1a2430';
  for (let x = Math.floor(w / 2) % 58; x < w; x += 58) g.fillRect(x - 1, 0, 3, h);
}

export function drawOutside(canvas) {
  const g = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  stars(g, w, h, 0, 40);
  planet(g, w / 2, h * 0.38 + 8, Math.min(w * 0.42, 118), w, h, 0);
}
