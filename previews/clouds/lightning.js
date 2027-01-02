// Lightning: flashes inside the clouds, seen from orbit, and strikes on the ground near the station. A strike lights up the ground for
// a moment and throws sparks that arc, bounce and fade, as the Salvagers' drones do (src/game/droneRender.ts), in another colour.

const between = ([a, b]) => a + Math.random() * (b - a);

/** One soft round light in this colour, in a few flat bands like the Thermal Siphons' glow. Made once. */
const lights = new Map();
function light(color) {
  const key = color.join();
  if (lights.has(key)) return lights.get(key);
  const size = 80;
  const c = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const g = c.getContext('2d');
  const image = g.createImageData(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const near = Math.max(0, 1 - Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2));
      image.data.set([...color, (Math.ceil(near ** 1.8 * 8) / 8) * 255], (y * size + x) * 4);
    }
  g.putImageData(image, 0, 0);
  lights.set(key, c);
  return c;
}

/** How bright a flash from orbit is, `age` seconds after it began: up at once, a dip, and out. (One soft double beat, never a flicker.) */
export function flashAt(age, seconds) {
  const t = age / seconds;
  return t < 0 || t >= 1 ? 0 : t < 0.15 ? t / 0.15 : t < 0.4 ? 1 - (t - 0.15) * 1.6 : 0.6 * (1 - (t - 0.4) / 0.6);
}

/** A strike at sector (x, y). sparks: how many it throws. */
export function makeStrike(x, y, sparks) {
  const bolt = [[0, 0]];
  for (let n = 1; n <= 9; n++) bolt.push([bolt[n - 1][0] + (Math.random() - 0.42) * 1.5, -n * 1.15]);
  return {
    x, y, age: 0, bolt,
    fork: { from: 3 + Math.floor(Math.random() * 3), way: Math.random() < 0.5 ? -1 : 1 },
    sparks: Array.from({ length: sparks }, () => {
      const a = Math.random() * Math.PI * 2;
      const speed = between([1.5, 5]);
      return { vx: Math.cos(a) * speed, vy: Math.sin(a) * speed * 0.7, vz: between([2.5, 6]), life: between([0.35, 0.95]) };
    }),
  };
}
export const strikeSeconds = 1;

/** toX, toY: where a sector is on the canvas. px: a sector's size there. look: bolt, glow (sectors), glowSeconds, strong, color. */
export function drawStrike(g, s, toX, toY, px, look) {
  const [x, y] = [toX(s.x), toY(s.y)];
  const dot = Math.max(1, Math.round(px / 16));
  g.save();
  const left = 1 - s.age / look.glowSeconds;
  if (left > 0) {
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = look.strong * (0.5 + 0.5 * left);
    const reach = look.glow * px;
    g.imageSmoothingEnabled = false;
    g.drawImage(light(look.glowColor), x - reach, y - reach, reach * 2, reach * 2);
    if (look.bolt) {
      g.globalAlpha = 1;
      g.fillStyle = `rgb(${look.boltColor.join(' ')})`;
      const path = (points, wide) => {
        for (let n = 1; n < points.length; n++) {
          const [[ax, ay], [bx, by]] = [points[n - 1], points[n]];
          const steps = Math.ceil((Math.hypot(bx - ax, by - ay) * px) / dot);
          for (let k = 0; k <= steps; k++) g.fillRect(Math.round((x + (ax + ((bx - ax) * k) / steps) * px) / dot) * dot, Math.round((y + (ay + ((by - ay) * k) / steps) * px) / dot) * dot, wide * dot, dot);
        }
      };
      path(s.bolt, 2);
      const at = s.bolt[s.fork.from];
      path([at, [at[0] + s.fork.way * 1.1, at[1] + 0.9], [at[0] + s.fork.way * 1.5, at[1] + 2.1]], 1);
    }
  }
  g.globalCompositeOperation = 'source-over';
  for (const p of s.sparks) {
    if (s.age >= p.life) continue;
    // Up, down, and a small bounce.
    const G = 16;
    const lands = (2 * p.vz) / G;
    const t = s.age;
    const z = t < lands ? p.vz * t - (G / 2) * t * t : Math.max(0, p.vz * 0.35 * (t - lands) - (G / 2) * (t - lands) ** 2);
    const slow = t < lands ? t : lands + (t - lands) * 0.5;
    const heat = 1 - t / p.life;
    g.globalAlpha = Math.min(1, heat * 1.6);
    g.fillStyle = heat > 0.7 ? '#ffffff' : `rgb(${look.color.map((v) => Math.round(v * (0.45 + 0.55 * heat))).join(' ')})`;
    g.fillRect(Math.round(x + p.vx * slow * px * 0.55), Math.round(y + (p.vy * slow * 0.55 - z * 0.6) * px), dot, dot);
  }
  g.restore();
}
