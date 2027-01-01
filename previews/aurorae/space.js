// The planet (a real map from the game) seen from space, half of it dark, with the sun beyond it.

export const MAP_W = 800;
const MAP_H = 380;
const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
const LAND = [[51, 38, 43], [61, 46, 52], [72, 55, 61], [84, 65, 71], [96, 76, 82]];

/** The map's colours, from pole to pole. */
export async function loadPlanet() {
  const packed = await fetch('./land.bin');
  const view = new DataView(await new Response(packed.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const rows = Math.round((view.byteLength - 8) / 2 / MAP_W);
  const down = MAP_W / 2;
  const poles = (down - rows) / 2;
  const colours = new Uint8Array(MAP_W * down * 3);
  for (let y = 0; y < down; y++)
    for (let x = 0; x < MAP_W; x++) {
      const row = y - poles;
      let c = [176, 190, 206];
      if (row >= 0 && row < rows) {
        const at = 8 + (Math.floor(row) * MAP_W + x) * 2;
        const height = view.getUint8(at) >> 4;
        if (!(view.getUint8(at + 1) & 1)) c = height < 5 ? [34, 64, 78].map((v) => v * (0.7 + height * 0.075)) : LAND[Math.min(4, Math.floor((height - 5) / 2))];
      }
      colours.set(c, (y * MAP_W + x) * 3);
    }
  return { colours, down };
}

/**
 * Where everything is, for a picture w by h. around: how far round the planet the camera is from the sun (degrees; 0: the sun is right behind the
 * planet). tilt: how far the north pole leans toward you. Directions: x right, y up, z toward you.
 */
export function makeView(w, h, around, tilt) {
  const a = (around * Math.PI) / 180;
  const t = (tilt * Math.PI) / 180;
  const [c, s] = [Math.cos(t), Math.sin(t)];
  const sun = [Math.sin(a), Math.cos(a) * s, -Math.cos(a) * c];
  // (90 degrees of sky across the wider side, as in the game.)
  const f = Math.max(w, h) / 2;
  const ahead = -sun[2];
  return { w, h, cx: w / 2, cy: h / 2, r: Math.min(w, h) * 0.36, c, s, sun, sunAt: ahead > 0.05 ? [w / 2 + (f * sun[0]) / ahead, h / 2 - (f * sun[1]) / ahead] : null };
}

/** How much daylight there is where the ground faces this way. */
export const daylight = (view, x, y, z) => smooth((x * view.sun[0] + y * view.sun[1] + z * view.sun[2] + 0.23) / 0.46);

/** Which spot of the map each pixel of the planet shows, and how lit it is: worked out once for each view. */
export function planetPixels(planet, view) {
  const { w, h, cx, cy, r, c, s } = view;
  const list = [];
  for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(h, cy + r + 1); y++)
    for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(w, cx + r + 1); x++) {
      const px = (x + 0.5 - cx) / r;
      const py = (cy - y - 0.5) / r;
      const d = px * px + py * py;
      if (d > 1) continue;
      const pz = Math.sqrt(1 - d);
      // Turned back upright: north is straight up again.
      const north = py * c + pz * s;
      const near = pz * c - py * s;
      const row = Math.min(planet.down - 1, Math.floor((0.5 - Math.asin(Math.max(-1, Math.min(1, north))) / Math.PI) * planet.down));
      list.push(y * w + x, row * MAP_W, (Math.atan2(px, near) / (2 * Math.PI)) * MAP_W, daylight(view, px, py, pz) * (0.45 + 0.55 * pz) + 0.55 * (1 - pz) * daylight(view, px, py, pz), Math.sqrt(d));
    }
  return Float32Array.from(list);
}

/** Paints the planet, turned by `turn` (0 to 1). */
export function paintPlanet(image, planet, pixels, turn) {
  const out = image.data;
  const shift = turn * MAP_W + MAP_W * 2;
  for (let n = 0; n < pixels.length; n += 5) {
    const k = pixels[n] * 4;
    const at = (pixels[n + 1] + (Math.floor(pixels[n + 2] + shift) % MAP_W)) * 3;
    const lit = pixels[n + 3];
    const light = 0.17 + 0.95 * lit;
    const rim = Math.max(0, pixels[n + 4] - 0.95) * 6;
    out[k] = planet.colours[at] * light + rim * (20 + 100 * lit);
    out[k + 1] = planet.colours[at + 1] * light + rim * (28 + 120 * lit);
    out[k + 2] = planet.colours[at + 2] * (light + 0.05) + rim * (60 + 170 * lit);
    out[k + 3] = 255;
  }
}

/** The stars: always the same ones. */
export function stars(ctx, w, h) {
  ctx.fillStyle = '#05030c';
  ctx.fillRect(0, 0, w, h);
  for (let n = 0; n < (w * h) / 420; n++) {
    const r = (k) => {
      const v = Math.sin(n * 127.1 + k * 311.7) * 43758.5453;
      return v - Math.floor(v);
    };
    ctx.fillStyle = `rgb(${[190, 200, 230].map((v) => v * (0.2 + 0.8 * r(3) ** 3)).join()})`;
    ctx.fillRect(Math.floor(r(1) * w), Math.floor(r(2) * h), 1, 1);
  }
}

// ---------- The sun ----------

const picture = new Image();
picture.src = './art/sun.png';
await picture.decode();
const FLARES = ['#fff2b8', '#ffbc55', '#ff7a32'];
let flares = [];
let due = 0;

/** Starts new flares and forgets old ones. activity: 0 on a calm sun (as in the game now), 1 at the height of a burst. */
export function moveFlares(dt, activity, burst) {
  for (const f of flares) f.age += dt;
  flares = flares.filter((f) => f.age < f.life);
  due = Math.min(40, due + dt * (4 + activity * burst * 90));
  for (; due >= 1; due--) {
    const wild = activity * burst;
    flares.push({ age: 0, life: 1.2 + Math.random() * 2.3 + wild, angle: Math.random() * 2 * Math.PI, speed: (1.5 + Math.random() * 3.5) * (1 + wild * 2.5 * Math.random()), curl: (Math.random() - 0.5) });
  }
}

/** The sun, with its glow (in bands) and flares. size: 1 as in the game now. */
export function drawSun(ctx, view, size, activity, burst) {
  if (!view.sunAt) return;
  const [x, y] = view.sunAt.map(Math.round);
  const more = 1 + activity * burst * 0.35;
  const reach = 90 * size * more;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const BANDS = 7;
  for (let n = BANDS; n > 0; n--) {
    const here = 0.9 * (1 - (n - 0.5) / BANDS) ** 2.2;
    const next = n === BANDS ? 0 : 0.9 * (1 - (n + 0.5) / BANDS) ** 2.2;
    ctx.fillStyle = `rgba(255,207,120,${Math.min(1, (here - next) * (1 + activity * burst * 0.5))})`;
    ctx.beginPath();
    ctx.arc(x, y, (reach * n) / BANDS, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  const side = Math.max(3, Math.round(picture.width * size));
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(picture, x - (side >> 1), y - (side >> 1), side, side);
  for (const f of flares) {
    const k = f.age / f.life;
    const far = side / 2 + f.speed * f.age * Math.sqrt(size);
    const angle = f.angle + f.curl * f.age;
    ctx.globalAlpha = (1 - k) * Math.min(1, k / 0.15);
    ctx.fillStyle = FLARES[Math.min(2, Math.floor(k * 3))];
    ctx.fillRect(Math.round(x + Math.cos(angle) * far), Math.round(y + Math.sin(angle) * far), 1, 1);
  }
  ctx.restore();
}
