// Measures the game's drawing at iPhone 13 size, in a test game of its own. How to use it: SKILL.md, beside this file.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { openGame, openPage, finish } from '../../../tools/game-test.mjs';

const args = process.argv.slice(2);
const option = (name, usual) => (args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? usual).split(',');
const [what, ...rest] = args.filter((a) => !a.startsWith('--'));
const zooms = option('zooms', '8px,16px,32px');
const times = option('times', 'noon,afternoon,night');
/** How far the sun's highest point is from the station (tiles; the planet is 800 round). */
const NOON_FROM = { noon: 0, afternoon: -130, night: 400 };

/** The test game, with a copy of the save if there is one. */
async function open(save) {
  const t = await openGame({ screen: 'phone', stage: save ? 'early' : 'late', conditions: save ? [] : ['slime', 'rain'] });
  if (save) {
    const done = await t.rules(['saveFile'], async ({ saveFile, g }, text) => {
      const game = await saveFile.readSaveFile(text);
      return !!game.loaded && g.importGame(game);
    }, fs.readFileSync(save, 'utf8'));
    t.need('the save opens', done);
  }
  console.log('buildings:', await t.page.evaluate(() => globalThis.__g.world.buildings.length));
  return t;
}

/** Turns the planet to this time of day at the station, and looks at the station. */
const look = (t, time) =>
  t.rules(['sun'], ({ sun, g }, from) => {
    const home = g.world.buildings.find((b) => b.type === 'command');
    const away = (i) => Math.abs(((((sun.noonX(i / 800) - home.tx - from + 1200) % 800) + 800) % 800) - 400);
    let best = 0;
    for (let i = 1; i < 800; i++) if (away(i) < away(best)) best = i;
    g.world.dayPhase = best / 800;
    g.lastNoon = null;
    g.camX = (home.tx + 6) * 32;
    g.camY = (home.ty + 6) * 32;
  }, NOON_FROM[time]);

/** Has every layer that render.ts draws report to __layer, new ones too (in the test browser only). */
async function wrapLayers() {
  const launch = chromium.launch.bind(chromium);
  const isLayer = (name) => /^(draw(?!World|Globe|Morph)|shadows|sunOn|prepareSlime|updateWires|slimeFront)/.test(name);
  chromium.launch = async (o) => {
    const browser = await launch(o);
    const newContext = browser.newContext.bind(browser);
    browser.newContext = async (size) => {
      const context = await newContext(size);
      await context.route(/\/src\/game\/render\.ts/, async (route) => {
        const answer = await route.fetch();
        const made = [];
        let code = await answer.text();
        code = code.replace(/import \{([^}]*)\} from/g, (_, names) => {
          const list = names.split(',').map((n) => n.trim()).filter(Boolean);
          return `import { ${list.map((n) => (isLayer(n) ? (made.push(n), `${n} as ${n}__`) : n)).join(', ')} } from`;
        });
        code = code.replace(/^function (\w+)\(/gm, (all, n) => (isLayer(n) ? (made.push(n), `function ${n}__(`) : all));
        code += `\nglobalThis.__made = ${made.length};\n${made.map((n) => `function ${n}(...a) { return globalThis.__layer ? globalThis.__layer('${n}', ${n}__, a) : ${n}__(...a); }`).join('\n')}`;
        await route.fulfill({ response: answer, body: code });
      });
      return context;
    };
    return browser;
  };
}

async function layers(save) {
  await wrapLayers();
  const t = await open(save);
  t.need('the layers are timed (has render.ts changed a lot?)', (await t.page.evaluate(() => globalThis.__made)) > 10);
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
    globalThis.__layer = (name, draw, a) => {
      const ctx = globalThis.__g.renderer.ctx;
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
    const redraw = globalThis.__g.redraw.constructor.prototype;
    const drawn = redraw.drawn;
    redraw.drawn = function (u) {
      globalThis.__frames++;
      return drawn.call(this, u);
    };
  });
  for (const time of times)
    for (const zoom of zooms) {
      await t.zoom(zoom);
      await look(t, time);
      await t.page.waitForTimeout(1500);
      const r = await t.page.evaluate(async () => {
        for (const k in globalThis.__all) delete globalThis.__all[k];
        globalThis.__frames = 0;
        const from = performance.now();
        await new Promise((done) => setTimeout(done, 2500));
        return { all: structuredClone(globalThis.__all), frames: Math.max(1, globalThis.__frames), ms: performance.now() - from };
      });
      console.log(`\n${time}, ${zoom}: ${Math.round((r.frames / r.ms) * 1000)} frames a second`);
      const rows = Object.entries(r.all).map(([name, l]) => ({ name, ms: l.ms / r.frames, draws: l.draws / r.frames, spare: l.spare / r.frames }));
      for (const l of rows.filter((x) => x.ms > 0.25 || x.spare > 2).sort((a, b) => b.ms - a.ms)) console.log(`  ${l.name.padEnd(20)} ${l.ms.toFixed(1).padStart(5)} ms  ${l.draws.toFixed(0).padStart(4)} draws  ${l.spare.toFixed(0).padStart(4)} spare`);
    }
  await finish();
}

/** Still pictures of the station: no clocks running, no rain. */
async function pictures(folder, save) {
  fs.mkdirSync(folder, { recursive: true });
  const t = await open(save);
  await t.page.evaluate(() => {
    globalThis.__g.stopLoop();
    globalThis.__g.world.weather.storms.length = 0;
    globalThis.__g.world.time = 20000;
    performance.now = () => 50000;
  });
  for (const time of times)
    for (const zoom of zooms) {
      await look(t, time);
      const url = await t.rules(['render'], ({ render, g }, step) => {
        const r = g.renderer;
        r.farFrame = 1;
        r.setZoom(step, true);
        r.camX = g.camX;
        r.camY = g.camY;
        const pointer = { hover: null, placing: null, placeOk: false, selected: null, selectedSalvage: null };
        for (let n = 0; n < 400; n++) if (!render.drawWorld(r, g.assets, g.world, pointer, 0.016, null).unfinished && n > 3) break;
        return g.canvas.toDataURL('image/png');
      }, parseFloat(zoom) / 32);
      fs.writeFileSync(path.join(folder, `${time}-${zoom}.png`), Buffer.from(url.split(',')[1], 'base64'));
    }
  await finish();
}

async function compare(before, after) {
  const t = await openPage('/previews/pace/index.html');
  for (const name of fs.readdirSync(before).filter((f) => f.endsWith('.png'))) {
    const both = [before, after].map((f) => `data:image/png;base64,${fs.readFileSync(path.join(f, name)).toString('base64')}`);
    const r = await t.page.evaluate(async (urls) => {
      const [a, b] = await Promise.all(urls.map(async (url) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        const c = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
        const ctx = c.getContext('2d');
        ctx.drawImage(image, 0, 0);
        return ctx.getImageData(0, 0, c.width, c.height).data;
      }));
      let seen = 0;
      let most = 0;
      for (let i = 0; i < a.length; i += 4) {
        const d = Math.max(...[0, 1, 2].map((k) => Math.abs(a[i + k] - b[i + k])));
        if (d > 3) seen++;
        most = Math.max(most, d);
      }
      return { share: (400 * seen) / a.length, most };
    }, both);
    console.log(`${name.padEnd(22)} ${r.share.toFixed(2)}% of the pixels differ (by up to ${r.most} of 255)`);
  }
  await finish();
}

if (what === 'layers') await layers(rest[0]);
else if (what === 'pictures' && rest[0]) await pictures(rest[0], rest[1]);
else if (what === 'compare' && rest[1]) await compare(rest[0], rest[1]);
else console.log('Use: layers [save] | pictures <folder> [save] | compare <before> <after>   (--zooms=8px,16px --times=noon,night)');
