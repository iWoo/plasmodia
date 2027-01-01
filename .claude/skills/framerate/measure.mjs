// Measures a game's drawing in a test browser. How to use it: SKILL.md, beside this file.
// The same for every game: what's particular to this one (how to open it, its zooms, its layers) is in game.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import * as game from './game.mjs';

const { VIEWS, open, show, freeze, still, close } = game;

const args = process.argv.slice(2);
const option = (name, usual) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? usual;
const [what, ...rest] = args.filter((a) => !a.startsWith('--'));
const zooms = option('zooms', VIEWS.zooms).split(',');
const times = option('times', VIEWS.times).split(',');
/** Where a run's numbers are kept in its folder, for compare. */
const NUMBERS = 'layers.json';
const OPENING = 'opening.json';

async function layers(folder, save) {
  const t = await open(save, true);
  await t.page.evaluate(() => {
    const P = CanvasRenderingContext2D.prototype;
    const all = (globalThis.__all = {});
    const get = (k) => (all[k] ??= { ms: 0, draws: 0, spare: 0 });
    const painted = new WeakSet();
    let now = 'rest';
    for (const name of ['drawImage', 'putImageData', 'fillRect']) {
      const was = P[name];
      P[name] = function (...a) {
        if (name === 'drawImage') {
          get(now).draws++;
          if (painted.delete(a[0])) get(now).spare++;
        }
        painted.add(this.canvas);
        return was.apply(this, a);
      };
    }
    globalThis.__frames = 0;
    globalThis.__drew = () => globalThis.__frames++;
    globalThis.__layer = (name, draw, a) => {
      const ctx = globalThis.__ctx();
      const outer = now;
      // (Reading a pixel back makes the browser finish painting first.)
      ctx.getImageData(0, 0, 1, 1);
      const from = performance.now();
      now = name;
      const result = draw(...a);
      ctx.getImageData(0, 0, 1, 1);
      now = outer;
      get(name).ms += performance.now() - from;
      return result;
    };
  });
  const views = {};
  for (const time of times)
    for (const zoom of zooms) {
      await show(t, zoom, time);
      await t.page.waitForTimeout(1500);
      const r = await t.page.evaluate(async () => {
        for (const k in globalThis.__all) delete globalThis.__all[k];
        globalThis.__frames = 0;
        const from = performance.now();
        await new Promise((done) => setTimeout(done, 2500));
        return { all: structuredClone(globalThis.__all), drawn: globalThis.__frames, ms: performance.now() - from };
      });
      const frames = Math.max(1, r.drawn);
      const view = { fps: (r.drawn / r.ms) * 1000, layers: {} };
      for (const [name, l] of Object.entries(r.all)) view.layers[name] = { ms: l.ms / frames, draws: l.draws / frames, spare: l.spare / frames };
      views[`${time}, ${zoom}`] = view;
      console.log(`\n${time}, ${zoom}: ${Math.round(view.fps)} frames a second`);
      const rows = Object.entries(view.layers).filter(([, l]) => l.ms > 0.25 || l.spare > 2).sort((a, b) => b[1].ms - a[1].ms);
      for (const [name, l] of rows) console.log(`  ${name.padEnd(20)} ${l.ms.toFixed(1).padStart(5)} ms  ${l.draws.toFixed(0).padStart(4)} draws  ${l.spare.toFixed(0).padStart(4)} spare`);
    }
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, NUMBERS), JSON.stringify(views, null, 1));
  await close();
}

/** The game's first seconds: its longest frames (freezes), and what ran in each. The processor is slowed down (--slow=4), like a phone's. */
async function opening(folder) {
  const SECONDS = 9;
  let cdp;
  const t = await game.opening(async (page) => {
    await page.addInitScript(() => {
      const frames = (globalThis.__times = []);
      const next = (at) => {
        frames.push(at);
        requestAnimationFrame(next);
      };
      requestAnimationFrame(next);
    });
    cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: +option('slow', '4') });
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 400 });
    await cdp.send('Profiler.start');
  });
  await t.page.waitForFunction((ms) => performance.now() > globalThis.__from + ms, SECONDS * 1000);
  // (Something to recognise in the profile, to put its clock and the page's together.)
  const mark = await t.page.evaluate(() => {
    function __mark() {
      const from = performance.now();
      while (performance.now() - from < 20);
      return from;
    }
    return __mark();
  });
  const { profile } = await cdp.send('Profiler.stop');
  const { from, times } = await t.page.evaluate(() => ({ from: globalThis.__from, times: globalThis.__times }));
  const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
  const parent = new Map(profile.nodes.flatMap((n) => (n.children ?? []).map((c) => [c, n.id])));
  const chain = (id) => {
    const names = [];
    for (let n = id; n && names.length < 3; n = parent.get(n)) if (nodes.get(n).callFrame.functionName) names.push(nodes.get(n).callFrame.functionName);
    return names.join(' < ');
  };
  let clock = profile.startTime;
  const samples = profile.samples.map((id, i) => ({ at: (clock += profile.timeDeltas[i]) / 1000, ms: profile.timeDeltas[i] / 1000, what: chain(id) }));
  const shift = mark - samples.find((s) => s.what.startsWith('__mark')).at;
  const frames = [];
  for (let i = 1; i < times.length; i++) if (times[i] > from && times[i - 1] < from + SECONDS * 1000) frames.push({ at: (times[i - 1] - from) / 1000, ms: times[i] - times[i - 1] });
  for (const f of [...frames].sort((a, b) => b.ms - a.ms).slice(0, 5).sort((a, b) => a.at - b.at)) {
    console.log(`\n${f.at.toFixed(2)} s: a frame of ${Math.round(f.ms)} ms`);
    const sums = new Map();
    const start = from + f.at * 1000;
    for (const s of samples) if (s.at + shift >= start && s.at + shift < start + f.ms) sums.set(s.what, (sums.get(s.what) ?? 0) + s.ms);
    for (const [name, ms] of [...sums].sort((a, b) => b[1] - a[1]).slice(0, 5)) console.log(`  ${ms.toFixed(0).padStart(5)} ms  ${name}`);
  }
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, OPENING), JSON.stringify(frames));
  await close();
}

function compareOpening(before, after) {
  const [a, b] = [before, after].map((f) => JSON.parse(fs.readFileSync(path.join(f, OPENING), 'utf8')));
  console.log('| Opening | Before | After | Change |\n|---|---|---|---|');
  const row = (name, of, unit, wobble) => console.log(`| ${name} | ${Math.round(of(a))} | ${Math.round(of(b))}${unit} | ${change(of(a), of(b), wobble)} |`);
  row('longest frame', (l) => Math.max(...l.map((f) => f.ms)), ' ms', 20);
  row('frames over 200 ms', (l) => l.filter((f) => f.ms > 200).length, '', 1);
  row('frames in the first 2 seconds', (l) => l.filter((f) => f.at < 2).length, '', 3);
}

/** One save for before and after: without it, two runs may not have the same map. */
async function makeSave(file) {
  if (!game.saveText) return console.log('Not needed here: every test game has the same map.');
  const t = await open(null, false);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, await game.saveText(t));
  await close();
}

async function pictures(folder, save) {
  fs.mkdirSync(folder, { recursive: true });
  const t = await open(save, false);
  await freeze(t);
  for (const time of times)
    for (const zoom of zooms) {
      const url = await still(t, zoom, time);
      fs.writeFileSync(path.join(folder, `${time}-${zoom}.png`), Buffer.from(url.split(',')[1], 'base64'));
    }
  await close();
}

/** "-75%", or "same" when it's too small to tell from the usual wobble between two runs. */
function change(before, after, wobble) {
  if (Math.abs(after - before) < Math.max(wobble, before * 0.05)) return 'same';
  if (before < wobble) return 'new';
  const percent = Math.round((after / before - 1) * 100);
  return `${percent > 0 ? '+' : '\u2212'}${Math.abs(percent)}%`;
}

/** Before and after, as a table to paste into the notes. Frames: more is better. The rest: less is better. */
function compareNumbers(before, after) {
  const [a, b] = [before, after].map((f) => JSON.parse(fs.readFileSync(path.join(f, NUMBERS), 'utf8')));
  console.log('| View | What | Before | After | Change |\n|---|---|---|---|---|');
  for (const view of Object.keys(a).filter((v) => b[v])) {
    const row = (name, from, to, unit, digits, wobble) => console.log(`| ${view} | ${name} | ${from.toFixed(digits)} | ${to.toFixed(digits)}${unit} | ${change(from, to, wobble)} |`);
    row('frames a second', a[view].fps, b[view].fps, '', 0, 1);
    const none = { ms: 0, draws: 0, spare: 0 };
    const names = [...new Set([...Object.keys(a[view].layers), ...Object.keys(b[view].layers)])];
    const pairs = names.map((name) => [name, a[view].layers[name] ?? none, b[view].layers[name] ?? none]);
    for (const [name, from, to] of pairs.sort((x, y) => Math.max(y[1].ms, y[2].ms) - Math.max(x[1].ms, x[2].ms))) {
      if (Math.max(from.ms, to.ms) >= 0.5) row(name, from.ms, to.ms, ' ms', 1, 0.3);
      if (Math.max(from.spare, to.spare) > 2) row(`${name}: spare pictures`, from.spare, to.spare, '', 0, 1);
    }
  }
}

/** How much of each still picture looks different. */
async function comparePictures(before, after, names) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  for (const name of names) {
    const both = [before, after].map((f) => `data:image/png;base64,${fs.readFileSync(path.join(f, name)).toString('base64')}`);
    const r = await page.evaluate(async (urls) => {
      const [a, b] = await Promise.all(urls.map(async (url) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        const c = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
        const ctx = c.getContext('2d');
        ctx.drawImage(image, 0, 0);
        return ctx.getImageData(0, 0, c.width, c.height);
      }));
      if (a.width !== b.width || a.height !== b.height) return null;
      let seen = 0;
      let most = 0;
      for (let i = 0; i < a.data.length; i += 4) {
        const d = Math.max(...[0, 1, 2].map((k) => Math.abs(a.data[i + k] - b.data[i + k])));
        if (d > 3) seen++;
        most = Math.max(most, d);
      }
      return { share: (400 * seen) / a.data.length, most };
    }, both);
    console.log(`${name.padEnd(22)} ${r ? `${r.share.toFixed(2)}% of the pixels differ (by up to ${r.most} of 255)` : 'not the same size'}`);
  }
  await browser.close();
}

async function compare(before, after) {
  const has = (name) => [before, after].every((f) => fs.existsSync(path.join(f, name)));
  const names = fs.readdirSync(before).filter((f) => f.endsWith('.png') && has(f));
  if (has(NUMBERS)) compareNumbers(before, after);
  if (has(OPENING)) compareOpening(before, after);
  if (names.length) await comparePictures(before, after, names);
  if (!has(NUMBERS) && !has(OPENING) && !names.length) console.log('Nothing to compare: neither numbers nor pictures are in both folders.');
}

if (what === 'save' && rest[0]) await makeSave(rest[0]);
else if (what === 'layers' && rest[0]) await layers(rest[0], rest[1]);
else if (what === 'opening' && rest[0]) await opening(rest[0]);
else if (what === 'pictures' && rest[0]) await pictures(rest[0], rest[1]);
else if (what === 'compare' && rest[1]) await compare(rest[0], rest[1]);
else console.log('Use: save <file> | layers <folder> [save] | pictures <folder> [save] | opening <folder> | compare <before> <after>   (--zooms=8px,16px --times=noon,night)');
