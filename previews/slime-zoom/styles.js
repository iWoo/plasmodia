// Ways to draw slime when zoomed out, over the same ground. Each draws a view of the captured
// area into a canvas; page.js shows them. Nothing here comes from the game's own files.

/** The captured area, in tiles, and the whole planet (for the memory figures). */
export const AREA = { x: 0, y: 0, w: 144, h: 80 };
/** The part of it that was also captured close up (32 pixels per tile), for tiles wider than 16 real pixels. */
export const CLOSE = { x: 0, y: 16, w: 96, h: 48 };
export const areaFor = (px) => (px > 16 ? CLOSE : AREA);
const PLANET = { w: 800, h: 128 };
const STAGES = 3;

const VEIN = '#c8d84a';
const CORE = '#eef39a';
const NIGHT = '#1b0a30';
/** How dark each time of day is (the game's night covers 80%). */
export const TIMES = { day: 0, dusk: 0.4, night: 0.8 };

function sheet(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

const image = async (name) => {
  const i = new Image();
  i.src = `./${name}`;
  await i.decode();
  return i;
};

/** Loads the ground, and each stage's slime: tiles (1 slime, 2 can't be grown onto), tubes, and the game's own picture of it. */
export async function load() {
  const [ground8, ground16, bin, ...today] = await Promise.all([
    image('ground8.webp'),
    image('ground16.webp'),
    fetch('./slime.bin').then((r) => r.arrayBuffer()),
    ...Array.from({ length: STAGES }, (_, i) => image(`today${i + 1}.png`)),
  ]);
  const view = new DataView(bin);
  const count = AREA.w * AREA.h;
  let at = 0;
  const stages = today.map((picture, stage) => {
    const n = view.getUint32(at, true);
    const tiles = new Uint8Array(bin, at + 4, count);
    at += 4 + count;
    const tubes = [];
    for (let k = 0; k < n; k++, at += 10) {
      const v = (o) => view.getInt16(at + o, true) / 200;
      tubes.push({ x0: v(0), y0: v(2), x1: v(4), y1: v(6), width: view.getUint16(at + 8, true) / 10000 });
    }
    return { today: picture, stage, flat: flatPicture(tiles), tiles, tubes, ...lightPictures(tiles, tubes) };
  });
  return { ground8, ground16, stages };
}

/** The big close-up pictures, only fetched once they're needed: the ground's, and the newest stage looked at. */
const close = { ground: null, slime: null, stage: -1, asked: '' };
/** Makes sure they're there for this view; calls `ready` when they've arrived, if not. */
export function closeUp(px, stage, ready) {
  if (px <= 16) return;
  const want = `close${stage + 1}.png`;
  if (close.asked === want) return;
  close.asked = want;
  Promise.all([close.ground ?? image('ground32.webp'), image(want)]).then(([ground, slime]) => {
    if (close.asked !== want) return;
    Object.assign(close, { ground, slime, stage });
    ready();
  });
}

/** The game's picture at 4 pixels per tile and below: one plain pixel for each slime tile. */
function flatPicture(tiles) {
  return picture([154, 184, 50], (i) => tiles[i] & 1);
}

/**
 * The small pictures the lighting styles use, 1 pixel per tile: `stain` (where slime is, a little
 * stronger where many tubes run) and `edge` (bright along the growing edge).
 */
function lightPictures(tiles, tubes) {
  const { w, h } = AREA;
  const flow = new Float32Array(w * h);
  for (const t of tubes) {
    const x = Math.floor((t.x0 + t.x1) / 2);
    const y = Math.floor((t.y0 + t.y1) / 2);
    if (x >= 0 && y >= 0 && x < w && y < h) flow[y * w + x] += Math.hypot(t.x1 - t.x0, t.y1 - t.y0) * t.width;
  }
  const slime = Float32Array.from(tiles, (t) => t & 1);
  const front = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!slime[y * w + x]) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx;
        const Y = y + dy;
        if (X >= 0 && Y >= 0 && X < w && Y < h && tiles[Y * w + X] === 0) front[y * w + x] = 1;
      }
    }
  // (Blended, then tightened, so the outline is round but not blurry.)
  const body = soften(slime).map((v) => Math.max(0, Math.min(1, (v - 0.28) / 0.44)));
  const rich = soften(flow);
  const glow = soften(front);
  return {
    stain: picture([128, 142, 58], (i) => body[i] * (0.62 + 0.38 * Math.min(1, rich[i] * 4))),
    edge: picture([200, 226, 84], (i) => Math.min(1, glow[i] * 1.5) * body[i]),
  };
}

/** Each tile blended with the ones round it. */
function soften(a) {
  const { w, h } = AREA;
  const out = new Float32Array(a.length);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const X = Math.max(0, Math.min(w - 1, x + dx));
          const Y = Math.max(0, Math.min(h - 1, y + dy));
          sum += a[Y * w + X] * (dx ? 1 : 2) * (dy ? 1 : 2);
        }
      out[y * w + x] = sum / 16;
    }
  return out;
}

function picture([r, g, b], alpha) {
  const c = sheet(AREA.w, AREA.h);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(AREA.w, AREA.h);
  for (let i = 0; i < AREA.w * AREA.h; i++) img.data.set([r, g, b, Math.round(255 * alpha(i))], i * 4);
  ctx.putImageData(img, 0, 0);
  return c;
}

// ---------- Drawing ----------

/** Lays a picture of the area (or of `box`, a part of it) over the view. */
function lay(v, img, { alpha = 1, mode = 'source-over', smooth = true, dx = 0, dy = 0, box = AREA } = {}) {
  const { ctx, px } = v;
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.globalCompositeOperation = mode;
  ctx.imageSmoothingEnabled = smooth;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, Math.round((box.x - v.left) * px) + dx, Math.round((box.y - v.top) * px) + dy, box.w * px, box.h * px);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

const STEPS = 10;
/**
 * Tubes at least `from` tiles thick, as lines at the screen's own sharpness. A tube thinner than a
 * pixel is drawn one pixel wide but fainter. Grouped by thickness: one path for each group.
 */
function tubes(v, stage, from, { color = VEIN, alpha = 1, dx = 0, dy = 0, slim = 1, fade = true } = {}) {
  const { ctx, px } = v;
  const most = 0.42;
  const groups = Array.from({ length: STEPS }, () => null);
  const x = (t) => (t - v.left) * px + dx;
  const y = (t) => (t - v.top) * px + dy;
  const right = v.left + v.w / px + 1;
  const bottom = v.top + v.h / px + 1;
  for (const t of stage.tubes) {
    if (t.width < from || t.x0 < v.left - 1 || t.y0 < v.top - 1 || t.x0 > right || t.y0 > bottom) continue;
    const g = Math.min(STEPS - 1, Math.floor((t.width / most) * STEPS));
    const path = (groups[g] ??= new Path2D());
    path.moveTo(x(t.x0), y(t.y0));
    path.lineTo(x(t.x1), y(t.y1));
  }
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  groups.forEach((path, g) => {
    if (!path) return;
    const width = ((g + 0.5) / STEPS) * most;
    const wide = width * px * slim;
    // (Those just thick enough to show come in gently.)
    const shown = fade ? Math.min(1, 0.35 + (width - from) / 0.08) : 1;
    ctx.globalAlpha = alpha * Math.min(1, wide) * Math.max(0.2, shown);
    ctx.lineWidth = Math.max(1, wide);
    ctx.stroke(path);
  });
  ctx.globalAlpha = 1;
}

const stain = (v, s, o) => {
  // The ground keeps its light and dark, and takes the slime's colour; then a little of the slime's own.
  lay(v, s.stain, { mode: 'color', alpha: o.stain * 1.3 });
  lay(v, s.stain, { mode: 'overlay', alpha: o.stain * 0.4 });
  lay(v, s.stain, { alpha: o.stain * 0.35 });
};
const trunks = (v, s, o) => {
  tubes(v, s, o.trunk);
  tubes(v, s, Math.max(0.24, o.trunk), { color: CORE, alpha: 0.7, slim: 0.4 });
};
const glow = (v, s, o, dark) => {
  // (Over the night, so it shines in the dark; fainter by day.)
  const k = o.glow * (0.35 + 0.65 * (dark / 0.8));
  lay(v, s.edge, { mode: 'screen', alpha: k });
  lay(v, s.stain, { mode: 'screen', alpha: k * 0.45 });
};

/** Light only along the growing edge: the rest of the slime darkens with the night. */
const edgeGlow = (v, s, o, dark) => lay(v, s.edge, { mode: 'screen', alpha: o.glow * (0.35 + 0.65 * (dark / 0.8)) });
const branches = (v, s, o) => {
  stain(v, s, o);
  tubes(v, s, 0, { fade: false });
};

let layer = null;
/** The stain's outline on one side: the shape, less itself moved over. */
function rim(v, img, dx, dy, color, alpha, mode) {
  layer ??= sheet(1, 1);
  if (layer.width !== v.w || layer.height !== v.h) {
    layer.width = v.w;
    layer.height = v.h;
  }
  const c = layer.getContext('2d');
  c.clearRect(0, 0, v.w, v.h);
  const inside = { ...v, ctx: c };
  lay(inside, img);
  lay(inside, img, { mode: 'destination-out', dx, dy });
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = color;
  c.fillRect(0, 0, v.w, v.h);
  c.globalCompositeOperation = 'source-over';
  v.ctx.globalAlpha = alpha;
  v.ctx.globalCompositeOperation = mode;
  v.ctx.drawImage(layer, 0, 0);
  v.ctx.globalAlpha = 1;
  v.ctx.globalCompositeOperation = 'source-over';
}

const SMALL = PLANET.w * PLANET.h * 4;
const ONE = `${(SMALL / 1e6).toFixed(1)} MB`;
const TWO = `${((SMALL * 2) / 1e6).toFixed(1)} MB`;

/**
 * `under`: drawn on the ground, before the night darkens it. `over`: light, added after.
 * `memory`: its pictures if slime covered the whole planet (sizes worked out, not measured).
 */
export const STYLES = [
  {
    id: 'today', name: 'Before', about: "What the game drew at this zoom before the change.",
    memory: () => `${((PLANET.w * PLANET.h * 16 * 4) / 1e6).toFixed(1)} MB`,
    under: (v, s) => {
      // (The game's own rule: flat up to 4 real pixels per tile, simple up to 16, then the close-up slime.)
      if (v.px <= 4) lay(v, s.flat, { smooth: false });
      else if (v.px <= 16) lay(v, s.today, { smooth: false });
      else if (close.slime && close.stage === s.stage) lay(v, close.slime, { box: CLOSE });
    },
  },
  {
    id: 'stain', name: 'Stain', about: "Slime colours the ground's own pixels, so the detail is the ground's.",
    memory: () => ONE,
    under: stain,
  },
  {
    id: 'glow', name: 'Stain + glow', about: 'Adds a soft light, brightest where the slime is growing. Clearest at night.',
    memory: () => TWO,
    under: stain,
    over: glow,
  },
  {
    id: 'trunks', name: 'Stain + glow + trunks', trunksOnly: () => true, about: 'Adds only the thick tubes, as sharp lines.',
    memory: () => TWO,
    under: (v, s, o) => {
      stain(v, s, o);
      trunks(v, s, o);
    },
    over: glow,
  },
  {
    id: 'raised', name: 'Raised edges', trunksOnly: () => true, about: 'Stain and trunks with a sunlit side and a shaded side, so it looks thick and wet.',
    memory: (v) => `${ONE} + ${((v.w * v.h * 4) / 1e6).toFixed(1)} MB working layer`,
    under: (v, s, o) => {
      const d = Math.max(1, Math.round(v.px / 5));
      stain(v, s, o);
      rim(v, s.stain, -d, -d, '#10140a', 0.9, 'source-over');
      rim(v, s.stain, d, d, '#f2f7b0', 0.75, 'screen');
      tubes(v, s, o.trunk, { color: '#171c08', alpha: 0.6, dx: Math.ceil(d / 2), dy: Math.ceil(d / 2) });
      trunks(v, s, o);
    },
  },
  {
    id: 'all', name: 'All branches', about: 'Stain with every tube and branch, as sharp lines. The most detail.',
    memory: () => ONE,
    under: branches,
  },
  {
    id: 'allglow', name: 'All branches + edge glow (chosen)', trunksOnly: (zoom) => zoom <= 4,
    about: 'Chosen, and in the game: every branch, with light only along the growing edge. At 4px only the trunks stay.',
    memory: () => TWO,
    under(v, s, o) {
      if (o.zoom > 4) return branches(v, s, o);
      stain(v, s, o);
      tubes(v, s, o.trunk);
    },
    over: edgeGlow,
  },
];

/** Draws the ground, a style's slime and the time of day. */
export function draw(v, world, stage, style, o, dark) {
  const s = world.stages[stage];
  v.ctx.fillStyle = '#05060a';
  v.ctx.fillRect(0, 0, v.w, v.h);
  // (Like the game: the smallest ground picture with enough detail.)
  if (v.px > 16 && close.ground) lay(v, close.ground, { box: CLOSE });
  else lay(v, v.px <= 8 ? world.ground8 : world.ground16);
  style.under(v, s, o);
  if (dark) {
    v.ctx.globalAlpha = dark;
    v.ctx.fillStyle = NIGHT;
    v.ctx.fillRect(0, 0, v.w, v.h);
    v.ctx.globalAlpha = 1;
  }
  style.over?.(v, s, o, dark);
}
