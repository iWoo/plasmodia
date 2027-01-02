// The status card: a picture of the field station, the planet or both, with the numbers below it, to save or share (the Archive's first tab). Its pictures are
// drawn by the game's own drawing (render.ts) onto canvases of its own. CONFIG.ui.statusCard; chosen in previews/status-card/.
//
// That drawing keeps its finished pieces for the next frame, so the game doesn't draw while this does (Game.ts, statusPicture). What it
// poses for the picture (the sun, the rain) is put back after each frame it draws, so it can't get into a save.

import type { Assets } from '../engine/assets';
import { PixelRenderer } from '../engine/renderer';
import { dateOnly, fmt, percent, plain, roughTime } from '../format';
import { t } from '../lang/text';
import { noiseAt } from '../tally';
import { CONFIG, RESOURCES, RESOURCE_ICONS, type Resource } from './config';
import { VERSION, expeditionStats, loadExpeditions } from './expeditionLog';
import { latitudeAt, revealPlaying, setGlobeSize, type SkyAngles } from './globeRender';
import { MAP_W, deltaX, wrapX } from './grid';
import { RECOVERY_PARTS, recoveryIndex, recoveryOf } from './recovery';
import { drawWorld, type Pointer } from './render';
import { skySignature } from './sky';
import { refreshThermal, setThermal, thermalOn } from './thermal';
import { commandOf, defOf, type World } from './world';

export const DESIGNS = ['both', 'station', 'planet'] as const;
export type CardDesign = (typeof DESIGNS)[number];

const cfg = CONFIG.ui.statusCard;
const W = cfg.width;
const H = cfg.height;
/** How high the picture is: the numbers' rows take the rest. */
const ROWS = { index: 98, parts: 98, numbers: 138, gathered: 112, foot: 74 };
const HIGH = H - ROWS.index - ROWS.parts - ROWS.numbers - ROWS.gathered - ROWS.foot;
/** The middle of the picture, below the names. */
const MIDDLE = { x: W / 2, y: (cfg.head + HIGH) / 2 };
const FONT = 'ui-monospace, Menlo, Consolas, "Liberation Mono", monospace';

const planetRadius = (share: number) => Math.round((share / 100) * W * 0.5);
const box = (() => {
  const size = planetRadius(cfg.corner) * 2 + 48;
  return { x: W - cfg.gap - size, y: HIGH - cfg.gap - size, size };
})();

/** The planet's radius when it has the picture to itself. */
const ALONE = Math.round(Math.min(W / 2, (HIGH - cfg.head) / 2) * 0.9);
/** The card's measurements, for its blueprint (blueprint.ts). high: of the picture, above the numbers. */
export const CARD = { width: W, height: H, high: HIGH, edge: cfg.edge, rows: ROWS, middle: MIDDLE, box, cornerRadius: planetRadius(cfg.corner), planetRadius: ALONE };

const NO_POINTER: Pointer = { hover: null, placing: null, placeOk: false, selected: null, selectedSalvage: null };
const breathe = () => new Promise((done) => setTimeout(done));

/** Whether there's a field station to draw (between expeditions there's only the planet: the next Command Center is in the list already, but still in orbit). */
export const hasStation = (w: World) => !w.landing && !!commandOf(w);

/** Where the station's Command Center is, in tiles: its middle. (Between expeditions: where the last one was, or the next one lands.) */
function centreOf(w: World) {
  const command = commandOf(w);
  if (!command) {
    const at = w.landing ?? w.home;
    const def = defOf(CONFIG.startBuilding);
    return { x: at.tx + def.tilesWide / 2, y: at.ty + def.tilesHigh / 2 };
  }
  const def = defOf(command.type);
  return { x: command.tx + def.tilesWide / 2, y: command.ty + def.tilesHigh / 2 };
}

/** Pixels per tile that fit the whole station round the Command Center, with cfg.margin tiles to spare, and nothing under the planet's box. */
function fitStation(w: World, middle: { x: number; y: number }, corner: boolean): number {
  const at = w.buildings.map((b) => {
    const def = defOf(b.type);
    const left = deltaX(middle.x, b.tx);
    return { left, right: left + def.tilesWide, top: b.ty - middle.y, bottom: b.ty + def.tilesHigh - middle.y };
  });
  const ex = Math.max(...at.map((b) => Math.max(-b.left, b.right)));
  const ey = Math.max(...at.map((b) => Math.max(-b.top, b.bottom)));
  let px = Math.min(cfg.mostPx, W / 2 / (ex + cfg.margin), (HIGH - cfg.head) / 2 / (ey + cfg.margin));
  const under = (b: (typeof at)[number]) => MIDDLE.x + b.right * px > box.x && MIDDLE.y + b.bottom * px > box.y;
  if (corner) while (px > 2 && at.some(under)) px *= 0.97;
  return px;
}

/** A renderer on a canvas of its own, of this size. */
function painter(width: number, height: number) {
  const canvas = document.createElement('canvas');
  const r = new PixelRenderer(canvas);
  canvas.width = width;
  canvas.height = height;
  return { canvas, r };
}

/** Sets the zoom so a game pixel is `scale` pixels of the picture, whatever screen this is. */
function zoomTo(r: PixelRenderer, scale: number) {
  r.setZoom(1, true, true);
  r.setZoom(scale / r.scale, true, true);
}

/** Draws with the sun `degrees` east or west (below 0) of a column, then puts everything back. */
function posed<T>(w: World, column: number, degrees: number, rain: boolean, draw: () => T): T {
  const { dayPhase, weather } = w;
  w.dayPhase = wrapX(1 - wrapX(column + (degrees / 360) * MAP_W) / MAP_W, 1);
  if (!rain) w.weather = { ...weather, storms: [] };
  try {
    return draw();
  } finally {
    w.dayPhase = dayPhase;
    w.weather = weather;
  }
}

/** Draws frames until everything in the picture has been made (a few milliseconds of it each), letting the page go on in between. */
async function untilDone(frame: () => boolean) {
  const giveUp = performance.now() + cfg.patience * 1000;
  while (!frame() && performance.now() < giveUp) await breathe();
}

async function stationPicture(assets: Assets, w: World, corner: boolean): Promise<HTMLCanvasElement> {
  const middle = centreOf(w);
  const px = fitStation(w, middle, corner);
  const ts = CONFIG.map.tileSize;
  // Drawn a little larger, at a size that suits the pixel art, then made smaller, so every pixel stays even.
  const p = [8, 16].find((s) => s >= px) ?? ts * Math.ceil(px / ts);
  const { canvas, r } = painter(Math.round((W * p) / px), Math.round((HIGH * p) / px));
  zoomTo(r, p / ts);
  r.camX = middle.x * ts;
  r.camY = (middle.y + (HIGH / 2 - MIDDLE.y) / px) * ts;
  await untilDone(() => posed(w, middle.x, cfg.stationSun, false, () => !drawWorld(r, assets, w, NO_POINTER, 0, null).unfinished));
  const out = document.createElement('canvas');
  out.width = W;
  out.height = HIGH;
  const ctx = out.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, 0, 0, W, HIGH);
  return out;
}

/** The planet, `radius` pixels, in the middle of a picture of this size, with the nebula behind it. */
async function planetPicture(assets: Assets, w: World, width: number, height: number, radius: number): Promise<HTMLCanvasElement> {
  const middle = centreOf(w);
  const ts = CONFIG.map.tileSize;
  const { canvas, r } = painter(width, height);
  zoomTo(r, CONFIG.camera.zoomSteps[0]);
  r.farFrame = CONFIG.globe.frameScale;
  const most = (CONFIG.globe.maxTilt * Math.PI) / 180;
  const tilt = Math.max(-most, Math.min(most, latitudeAt(middle.y * ts)));
  const sky: SkyAngles = { yaw: (-2 * Math.PI * cfg.planetSun) / 360, dragYaw: 0, dragPitch: 0 };
  setGlobeSize(radius / (Math.min(width, height) * CONFIG.globe.radius), false);
  let ready = false;
  await untilDone(() => {
    // (The nebula is painted in the background: once more after it has arrived. And not while the planet is being revealed.)
    const last = ready;
    const { unfinished } = posed(w, middle.x, cfg.planetSun, true, () => drawWorld(r, assets, w, NO_POINTER, 0, { camX: middle.x * ts, tilt, sky, ship: null }));
    ready = !unfinished && skySignature() === 1 && !revealPlaying();
    return last && ready;
  });
  return canvas;
}

/** The pictures of a design. Nothing else may draw the world meanwhile. */
export interface CardPictures {
  station: HTMLCanvasElement | null;
  planet: HTMLCanvasElement | null;
}
export async function cardPictures(assets: Assets, w: World, design: CardDesign): Promise<CardPictures> {
  const thermal = thermalOn();
  if (thermal) setThermal(false);
  try {
    const station = design === 'planet' ? null : await stationPicture(assets, w, design === 'both');
    // (Alone: drawn a little too high, so its middle is below the names.)
    const planet =
      design === 'both'
        ? await planetPicture(assets, w, box.size, box.size, planetRadius(cfg.corner))
        : design === 'planet'
          ? await planetPicture(assets, w, W, HIGH + cfg.head, ALONE)
          : null;
    return { station, planet };
  } finally {
    if (thermal) {
      setThermal(true);
      refreshThermal();
    }
  }
}

/** What the numbers say, as they were when the card was made: all expeditions together, this one too. */
export interface CardData {
  /** The Recovery Index and its parts, 0 to 1 (null: nothing has recovered yet, so it isn't shown). */
  recovery: { index: number; parts: [name: string, share: number][] } | null;
  numbers: [name: string, value: string][];
  gathered: { title: string; amounts: [resource: Resource, amount: string][] };
}

export function cardData(w: World): CardData {
  const finished = loadExpeditions();
  const now = w.landing ? null : expeditionStats(w);
  const gathered = Object.fromEntries(RESOURCES.map((r) => [r, now ? w.stats.counts.made[r] : 0])) as Record<Resource, number>;
  // (Older versions of the game didn't count each resource.)
  let partial = !!now && w.stats.countedFrom > w.stats.startedAt;
  for (const e of finished) {
    if (!e.counts || e.partial) partial = true;
    if (e.counts) for (const r of RESOURCES) gathered[r] += e.counts.made[r];
  }
  const seconds = finished.reduce((sum, e) => sum + e.time, now?.time ?? 0);
  // All slime burned so far: what Resonance has counted, without what it learned from lost Command Centers.
  const { resonance, losses } = w.orbiter;
  const burned = Math.max(0, resonance.slime - losses.slime * CONFIG.resonance.losses.burned);
  const telemetry = finished.reduce((sum, e) => sum + (e.telemetry ?? 0), 0);
  const index = recoveryIndex(w);
  return {
    recovery: index * 100 < 0.05 ? null : { index, parts: RECOVERY_PARTS.map((p) => [t(`recovery.${p}`), recoveryOf(w, p)]) },
    numbers: [
      [t('status.expeditions'), String(finished.length + (now ? 1 : 0))],
      [t('status.time'), roughTime(seconds)],
      [t('status.spins'), String(Math.floor(seconds / CONFIG.day.length))],
      [t('status.burned'), fmt(burned)],
      [t('status.telemetry'), fmt(telemetry)],
    ],
    gathered: { title: t(partial ? 'status.gatheredPart' : 'status.gathered'), amounts: RESOURCES.map((r) => [r, fmt(gathered[r])]) },
  };
}

// ---------- How it appears ----------

const show = cfg.appear;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
/** How far along something is that starts at `from` and takes `seconds`: quick at first, then settling. */
const along = (now: number, from: number, seconds: number) => 1 - (1 - clamp((now - from) / seconds)) ** 3;

/** When each number starts to come clear: the row of numbers, then what was gathered, from left to right. */
const numberAt = (data: CardData, n: number) => (data.recovery ? show.numbers : 0) + n * show.each;
/** Seconds until everything stands still. */
export function cardSeconds(data: CardData): number {
  const { wait, digit } = CONFIG.bootConsole.decode;
  const values = [...data.numbers, ...data.gathered.amounts].map(([, value], n) => numberAt(data, n) + wait + value.length * digit);
  return Math.max(data.recovery ? show.bar + show.stagger * (RECOVERY_PARTS.length - 1) : 0, ...values);
}

/** A number coming clear out of noise, a digit at a time, like the startup log's. */
function decoding(value: string, now: number, row: number): string {
  const { wait, digit } = CONFIG.bootConsole.decode;
  return [...value].map((letter, i) => (!/\d/.test(letter) || now >= wait + i * digit ? letter : noiseAt(now, row, i))).join('');
}

/** The finished card, or how it looks `now` seconds after it began to appear. `onto`: a canvas to draw it on (again). */
export function drawCard(assets: Assets, data: CardData, pictures: CardPictures, name: string, now = Infinity, onto?: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = onto ?? document.createElement('canvas');
  // (Nothing recovered yet: those rows are left out, and the card is shorter.)
  const high = H - (data.recovery ? 0 : ROWS.index + ROWS.parts);
  if (canvas.width !== W || canvas.height !== high) {
    canvas.width = W;
    canvas.height = high;
  }
  const ctx = canvas.getContext('2d')!;
  const { colours, edge } = cfg;
  const wide = W - edge * 2;
  const write = (words: string, x: number, y: number, size: number, colour: string, { align = 'left', bold = false, most = W }: { align?: CanvasTextAlign; bold?: boolean; most?: number } = {}) => {
    const font = (px: number) => `${bold ? 'bold ' : ''}${px}px ${FONT}`;
    ctx.font = font(size);
    // (Too long for its place: smaller letters.)
    const long = ctx.measureText(words).width;
    if (long > most) ctx.font = font((size * most) / long);
    ctx.textAlign = align;
    ctx.fillStyle = colour;
    ctx.fillText(words, x, y);
  };
  /** A number whose digits roll up from 0 like an odometer's wheels, each once round and on to its own. p: how far along, 0 to 1. */
  const roll = (words: string, x: number, y: number, size: number, colour: string, p: number, { align = 'left', bold = false }: { align?: 'left' | 'right'; bold?: boolean } = {}) => {
    if (p >= 1) return write(words, x, y, size, colour, { align, bold });
    ctx.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
    const step = ctx.measureText('0').width;
    const left = align === 'right' ? x - ctx.measureText(words).width : x;
    const line = size * 1.25;
    ctx.save();
    ctx.beginPath();
    ctx.rect(left - 2, y - size * 0.85, step * words.length + 4, size * 1.1);
    ctx.clip();
    [...words].forEach((letter, i) => {
      const at = left + i * step;
      if (!/\d/.test(letter)) return write(letter, at, y, size, colour, { bold });
      const turned = p * (Number(letter) + 10);
      const whole = Math.floor(turned);
      for (const k of [whole, whole + 1]) write(String(k % 10), at, y + (k - turned) * line, size, colour, { bold });
    });
    ctx.restore();
  };
  ctx.fillStyle = colours.back;
  ctx.fillRect(0, 0, W, high);

  const { station, planet } = pictures;
  if (station) ctx.drawImage(station, 0, 0);
  else if (planet) ctx.drawImage(planet, 0, 0, W, HIGH, 0, 0, W, HIGH);
  // Darker at the top, so the names can be read on anything.
  const shade = ctx.createLinearGradient(0, 0, 0, cfg.head + 50);
  shade.addColorStop(0, 'rgb(5 8 14 / 0.88)');
  shade.addColorStop(0.6, 'rgb(5 8 14 / 0.6)');
  shade.addColorStop(1, 'rgb(5 8 14 / 0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, cfg.head + 50);
  if (station && planet) {
    ctx.drawImage(planet, box.x, box.y);
    ctx.strokeStyle = colours.accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(box.x, box.y, box.size, box.size);
  }
  write('Plasmodia', edge, 88, 60, colours.text, { bold: true, most: wide });
  const who = name.trim() && t('status.who', { name: name.trim() });
  if (who) {
    // (On a see-through black block, like the startup log's lines.)
    ctx.font = `32px ${FONT}`;
    ctx.fillStyle = 'rgb(0 0 0 / 0.5)';
    ctx.fillRect(edge - 12, 108, Math.min(wide, ctx.measureText(who).width) + 24, 42);
    write(who, edge, 139, 32, colours.accent, { most: wide });
  }

  let y = HIGH;
  ctx.fillStyle = colours.line;
  ctx.fillRect(0, y, W, 2);
  if (data.recovery) {
    const { index, parts } = data.recovery;
    write(t('recovery.title'), edge, y + 66, 34, colours.text, { most: 700 });
    const last = show.bar + show.stagger * (parts.length - 1);
    roll(percent(plain((index * 100).toFixed(1))), W - edge, y + 72, 56, colours.accent, along(now, 0, last), { align: 'right', bold: true });
    y += ROWS.index;
    const part = (wide - (parts.length - 1) * 20) / parts.length;
    parts.forEach(([label, share], n) => {
      const x = edge + n * (part + 20);
      const p = along(now, n * show.stagger, show.bar);
      ctx.fillStyle = colours.line;
      ctx.fillRect(x, y, part, 10);
      ctx.fillStyle = colours.accent;
      ctx.fillRect(x, y, part * share * p, 10);
      write(label, x, y + 44, 24, colours.dim, { most: part });
      roll(percent(Math.floor(share * 100 + 1e-6)), x, y + 74, 24, colours.text, p);
    });
    y += ROWS.parts;
  }

  // (A name too long for its column goes onto two lines, upward, so the numbers below stay in line.)
  const each = wide / data.numbers.length;
  const number = (value: string, n: number, x: number, at: number, most: number) => {
    const since = now - numberAt(data, n);
    if (since >= 0) write(decoding(value, since, n), x, at, 36, colours.text, { most });
  };
  data.numbers.forEach(([label, value], n) => {
    const x = edge + n * each;
    ctx.font = `24px ${FONT}`;
    const fits = ctx.measureText(label).width <= each - 16;
    const cut = fits ? -1 : label.lastIndexOf(' ');
    const lines = cut < 0 ? [label] : [label.slice(0, cut), label.slice(cut + 1)];
    lines.forEach((words, i) => write(words, x, y + 60 - (lines.length - 1 - i) * 28, 24, colours.dim, { most: each - 16 }));
    number(value, n, x, y + 102, each - 16);
  });
  y += ROWS.numbers;

  write(data.gathered.title, edge, y + 34, 24, colours.dim, { most: wide });
  data.gathered.amounts.forEach(([r, amount], n) => {
    const room = wide / RESOURCES.length;
    const x = edge + n * room;
    const icon = assets.get(RESOURCE_ICONS[r]).frames[0];
    ctx.imageSmoothingEnabled = false;
    if (icon) ctx.drawImage(icon.image, icon.sx, icon.sy, icon.w, icon.h, x, y + 46, 32, 32);
    number(amount, data.numbers.length + n, x + 42, y + 76, room - 58);
  });
  y += ROWS.gathered;

  ctx.fillStyle = colours.line;
  ctx.fillRect(edge, y, wide, 2);
  write(`PlasmOS ${VERSION}`, edge, y + 44, 24, colours.dim);
  write(dateOnly(new Date()), W / 2, y + 44, 24, colours.dim, { align: 'center' });
  write('iwoo.github.io/plasmodia', W - edge, y + 44, 24, colours.dim, { align: 'right' });
  return canvas;
}

/** e.g. plasmodia_status_v512_2027-01-01.png */
export const cardFileName = () => `plasmodia_status_${VERSION}_${dateOnly(new Date())}.png`;
