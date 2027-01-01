// The part of the measuring that knows this game. measure.mjs beside it is the same for every game, and needs from here:
//   VIEWS             the usual --zooms and --times to look at (names of your choice)
//   open(save, timed) opens a test game with a lot in it (or a copy of the save); gives back { page, ... }. With timed, also has:
//                       every layer drawn through globalThis.__layer?.(name, draw, args) (draw itself while that isn't there),
//                       globalThis.__ctx() give the canvas context they paint on, and globalThis.__drew?.() called after each frame
//   show(t, zoom, time)  brings the running game to that view
//   freeze(t)         stops every clock, for still pictures
//   still(t, zoom, time) draws that view once, and gives it back as a PNG data URL
//   saveText(t)       (optional) a save of the test game as text, if its map is a new one each time
//   opening(prepare)  (optional) opens a new game like a player does; prepare(page) is called before it loads. Sets
//                       globalThis.__from (performance.now) in the page when the part to measure begins
//   close()           closes the test browser
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { openGame, finish } from '../../../tools/game-test.mjs';

export const VIEWS = { zooms: '8px,16px,32px', times: 'noon,afternoon,night' };
export const close = finish;
/** How far the sun's highest point is from the station (tiles; the planet is 800 round). */
const NOON_FROM = { noon: 0, afternoon: -130, night: 400 };


/** The test game, with a copy of the save if there is one. */
export async function open(save, timed) {
  if (timed) hookLayers();
  const t = await openGame({ screen: 'phone', stage: save ? 'early' : 'late', conditions: save ? [] : ['slime', 'rain'] });
  if (save) {
    const done = await t.rules(['saveFile'], async ({ saveFile, g }, text) => {
      const game = await saveFile.readSaveFile(text);
      return !!game.loaded && g.importGame(game);
    }, fs.readFileSync(save, 'utf8'));
    t.need('the save opens', done);
  }
  console.log('buildings:', await t.page.evaluate(() => globalThis.__g.world.buildings.length));
  if (timed) {
    t.need('the layers are timed (has render.ts changed a lot?)', (await t.page.evaluate(() => globalThis.__made)) > 10);
    await t.page.evaluate(() => {
      globalThis.__ctx = () => globalThis.__g.renderer.ctx;
      const redraw = globalThis.__g.redraw.constructor.prototype;
      const drawn = redraw.drawn;
      redraw.drawn = function (u) {
        globalThis.__drew?.();
        return drawn.call(this, u);
      };
    });
  }
  return t;
}


/** A new game from the welcome screen: measured from when its rings join (then the name flies and the planet appears). */
export async function opening(prepare) {
  const launch = chromium.launch.bind(chromium);
  chromium.launch = async (o) => {
    const browser = await launch(o);
    const newContext = browser.newContext.bind(browser);
    browser.newContext = async (size) => {
      const context = await newContext(size);
      await context.addInitScript(() => {
        const look = () => {
          if (document.querySelector('.welcome.connected')) globalThis.__from = performance.now();
          else requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
      });
      const newPage = context.newPage.bind(context);
      context.newPage = async () => {
        const page = await newPage();
        await prepare(page);
        return page;
      };
      return context;
    };
    return browser;
  };
  return openGame({ screen: 'phone', deploy: false });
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

/** A save of the test game, as text. */
export const saveText = (t) => t.page.evaluate(() => globalThis.__g.exportGame());

export async function show(t, zoom, time) {
  await t.zoom(zoom);
  await look(t, time);
}

/** No clocks running, no rain. */
export const freeze = (t) =>
  t.page.evaluate(() => {
    globalThis.__g.stopLoop();
    globalThis.__g.world.weather.storms.length = 0;
    globalThis.__g.world.time = 20000;
    performance.now = () => 50000;
  });

export async function still(t, zoom, time) {
  await look(t, time);
  return t.rules(['render'], ({ render, g }, step) => {
    const r = g.renderer;
    r.farFrame = 1;
    r.setZoom(step, true);
    r.camX = g.camX;
    r.camY = g.camY;
    const pointer = { hover: null, placing: null, placeOk: false, selected: null, selectedSalvage: null };
    for (let n = 0; n < 400; n++) if (!render.drawWorld(r, g.assets, g.world, pointer, 0.016, null).unfinished && n > 3) break;
    return g.canvas.toDataURL('image/png');
  }, parseFloat(zoom) / 32);
}

/** Has every layer that render.ts draws report to __layer, new ones too (in the test browser only). */
function hookLayers() {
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
