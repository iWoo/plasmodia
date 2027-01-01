// Films the game as a GIF, in a test game of its own. How to use it: SKILL.md.
//   node .claude/skills/gif/film.mjs <scene.mjs> [--try] [--replace] [--large]
//
// --try: six moments and a short burst only, and a guess of the GIF's length and file size. --large: the user has agreed to a GIF over the
// limits below; without it, filming one stops before it starts.
//
// The same for every game: what's particular to this one (how to open it, its map, its zooms) is in game.mjs.
//
// The scene file's `export default` has:
//   name                the GIF's name
//   prepare(t)          sets the game up (t: from game.mjs) and gives what goes in the middle: { tx, ty }, in tiles
//   sectors             [across, down]: how many tiles of the map to show; leave it out for the whole screen
//   seconds             how long it films, in game time at normal speed
// and, if wanted:
//   fps (10), speed (1: game seconds for each second of GIF), width (about 640), last (ms the last picture stays: 1000)
//   each(t, s)          done before every picture, s: seconds of game time so far
//   caption(s)          a text for the bottom left corner
//   interface (false)   true shows the panels and buttons
//   out                 a folder other than screenshots/gifs
//   anything that game.mjs reads (its top says what)
//
// Time stands still between pictures, so the GIF runs evenly however slow filming is. (Not for animations made with CSS: those keep
// real time.)

import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { aim, close, open } from './game.mjs';

/** Over any of these, the user is asked first. */
const LIMITS = { seconds: 45, width: 800, megabytes: 9 };
const ROOT = resolve(import.meta.dirname, '../../..');
const [file, ...flags] = process.argv.slice(2);
if (!file) throw new Error('node .claude/skills/gif/film.mjs <scene.mjs> [--try] [--replace]');
const trying = flags.includes('--try');
const scene = (await import(resolve(file))).default;
const { fps = 10, speed = 1 } = scene;
const folder = resolve(ROOT, scene.out ?? 'screenshots/gifs');
const gif = join(folder, `${scene.name}.gif`);
if (!trying && existsSync(gif) && !flags.includes('--replace')) throw new Error(`${gif} exists already: choose another name, or add --replace`);

// ---------- What it will be like ----------

const perPicture = speed / fps;
const count = Math.round(scene.seconds / perPicture);
const length = count / fps;
const over = [];
console.log(`PLAN: ${length.toFixed(1)} s long, ${scene.seconds.toFixed(1)} s of game time at ${speed}x speed, ${count} pictures; filming takes about ${Math.ceil(15 + count * 0.15)} s`);
if (length > LIMITS.seconds) over.push(`it's ${length.toFixed(0)} s long (limit ${LIMITS.seconds}): probably too slow to be interesting; speed ${Math.ceil((speed * length) / 15)} would make it about 15 s`);
/** Warns, and stops before filming something large that the user hasn't agreed to. */
function check() {
  for (const o of over) console.log('WARNING:', o);
  if (over.length && !trying && !flags.includes('--large')) {
    console.log('STOPPED: ask the user first, then add --large');
    process.exit(3);
  }
}
if (!trying) check();

const pictures = mkdtempSync(join(tmpdir(), `gif-${scene.name}-`));

const t = await open(scene, pictures + '-problems');
const { page } = t;
const middle = await scene.prepare(t);
/** The part of the screen to film (undefined: all of it). */
const clip = await aim(t, scene, middle);
if (!scene.interface) await page.addStyleTag({ content: 'body * { visibility: hidden !important; } canvas { visibility: visible !important; }' });
await page.waitForTimeout(1500);

if (clip) {
  const screen = page.viewportSize();
  if (clip.x < 0 || clip.y < 0 || clip.x + clip.width > screen.width || clip.y + clip.height > screen.height) {
    console.log('STOPPED: not all of it is on the screen. Fewer sectors, a closer look from further away, or further from the edge of the map.', JSON.stringify(clip));
    process.exit(2);
  }
}

// ---------- Filming, with a clock moved on by hand ----------

await page.evaluate(() => {
  const real = performance.now.bind(performance);
  let now = real();
  let waiting = new Map();
  let id = 1e6;
  performance.now = () => now;
  window.requestAnimationFrame = (f) => (waiting.set(++id, f), id);
  const cancel = window.cancelAnimationFrame.bind(window);
  window.cancelAnimationFrame = (i) => void (waiting.delete(i) || cancel(i));
  globalThis.__step = (ms) => {
    now += ms;
    const all = [...waiting.values()];
    waiting = new Map();
    for (const f of all) f(now);
  };
});
// (What was already on its way runs once more by itself, then asks the new clock.)
await page.waitForTimeout(200);

/** How wide the GIF is. (Small pieces are enlarged by a whole number, so the pixels stay square.) */
const from = clip?.width ?? page.viewportSize().width;
const wanted = scene.width ?? 640;
const width = from < wanted ? from * Math.max(1, Math.round(wanted / from)) : wanted;
if (width > LIMITS.width) {
  over.push(`it's ${width} pixels wide (limit ${LIMITS.width})`);
  if (!trying) check();
}
const makeGif = (folder, out) =>
  execFileSync('node', [join(ROOT, 'tools/make-gif.mjs'), folder, out, ...['--width', width, '--ms', Math.round(1000 / fps), '--last', scene.last ?? 1000, '--steady', 2, ...(width > from ? ['--sharp'] : [])].map(String)]).toString().trim();

const keep = new Set(Array.from({ length: 6 }, (_, i) => Math.round((i * (count - 1)) / 5)));
/** A second of pictures in a row from the middle, to guess the file size from. */
const burstFrom = Math.floor(count / 2);
const burst = trying ? Math.min(Math.max(4, Math.round(fps)), count - burstFrom) : 0;
const inBurst = (i) => i >= burstFrom && i < burstFrom + burst;
if (trying) mkdirSync(pictures + '-burst');
const captions = [];
for (let i = 0; i < count; i++) {
  const s = i * perPicture;
  await scene.each?.(t, s);
  await page.evaluate((seconds) => {
    const steps = Math.max(1, Math.round(seconds * 30));
    for (let k = 0; k < steps; k++) globalThis.__step((seconds * 1000) / steps);
  }, perPicture);
  if (trying && inBurst(i)) await page.screenshot({ path: join(pictures + '-burst', `${String(i).padStart(4, '0')}.png`), clip });
  if (trying && !keep.has(i)) continue;
  await page.screenshot({ path: join(pictures, `${String(i).padStart(4, '0')}.png`), clip });
  captions.push(scene.caption?.(s) ?? '');
}
if (scene.caption) writeFileSync(join(pictures, 'captions.json'), JSON.stringify(captions));

// ---------- Six moments side by side, to look at ----------

const files = readdirSync(pictures).filter((f) => f.endsWith('.png')).sort();
const six = Array.from({ length: 6 }, (_, i) => files[Math.round((i * (files.length - 1)) / 5)]);
const sheet = await page.context().browser().newPage({ viewport: { width: 1500, height: 1000 } });
await sheet.setContent(`<body style="margin:0;background:#333;display:grid;grid-template-columns:repeat(3,1fr);gap:6px">${six
  .map((f) => `<img style="width:100%;image-rendering:pixelated" src="data:image/png;base64,${readFileSync(join(pictures, f)).toString('base64')}">`)
  .join('')}`);
mkdirSync(pictures + '-sheet', { recursive: true });
await sheet.screenshot({ path: join(pictures + '-sheet', 'sheet.png'), fullPage: true });
console.log('look at', join(pictures + '-sheet', 'sheet.png'));
console.log('pictures in', pictures);

if (trying) {
  // The first picture is stored whole, the others only where they differ: so one alone, then the burst.
  const whole = join(pictures + '-burst', 'whole.gif');
  const first = readdirSync(pictures + '-burst').sort()[0];
  const alone = mkdtempSync(join(tmpdir(), 'gif-one-'));
  copyFileSync(join(pictures + '-burst', first), join(alone, first));
  makeGif(alone, whole);
  const one = statSync(whole).size;
  makeGif(pictures + '-burst', whole);
  const megabytes = (one + ((statSync(whole).size - one) / Math.max(1, burst - 1)) * (count - 1)) / 1e6;
  console.log(`GUESS: ${width} pixels wide, about ${megabytes.toFixed(1)} MB (from a second in the middle; very different moments can make it wrong)`);
  if (megabytes > LIMITS.megabytes) over.push(`the file would be about ${megabytes.toFixed(0)} MB (limit ${LIMITS.megabytes}; Discord takes 10 without Nitro): fewer sectors, a lower fps, a smaller width or more speed`);
  check();
} else {
  mkdirSync(folder, { recursive: true });
  console.log(makeGif(pictures, gif));
}
await close();
