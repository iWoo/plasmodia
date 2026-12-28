// The shared helper for testing the game in an invisible browser, with its own new game (nobody's
// save is touched). Rules and how to use it: docs/testing.md. Example: tools/game-test-check.mjs.
// Only run a test when the user has said yes. Needs the dev server (npm run dev).
//
//   import { openGame, openPage, finish } from '/workspace/tools/game-test.mjs';
//   const t = await openGame();                 // past the welcome screen, a Command Center landed
//   await t.station({ time: 'night', techs: ['climate'] });
//   const mine = await t.build('mine');         // placed and finished
//   await t.zoom('32px');  await t.clickBuilding(mine);
//   t.ok('card opens', await t.sees('Mine T1'));
//   await finish();

import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const URL_BASE = process.env.GAME_URL ?? 'http://localhost:5173';
const SCREENS = {
  computer: { viewport: { width: 1920, height: 1080 } },
  phone: { viewport: { width: 390, height: 664 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  sideways: { viewport: { width: 750, height: 342 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
};

let browser = null;
let failed = 0;
let passed = 0;
const started = Date.now();

/** Something is wrong with the test's own set-up, not (yet) with the game: stop there. */
class SetupError extends Error {}

/** Call last: closes the browser and says how it went. */
export async function finish() {
  await browser?.close();
  browser = null;
  console.log(`${failed ? `${failed} FAILED, ${passed} passed` : `all ${passed} passed`} (${Math.round((Date.now() - started) / 1000)}s)`);
  process.exit(failed ? 1 : 0);
}

/**
 * Opens any page of the dev server (a preview page, the tuning page).
 * screen: 'computer', 'phone', 'sideways' or { width, height }. shots: the folder for pictures.
 */
export async function openPage(path, { screen = 'computer', shots = 'screenshots', name = '' } = {}) {
  const t = await newTest(screen, shots, name);
  await t.page.goto(URL_BASE + path);
  return t;
}

/**
 * Opens the game, as a new player. deploy: false stops at far orbit, before the first landing.
 * stage: starts partway through instead ('early', 'middle' or 'late', see src/game/stages.ts), without the
 * welcome screen. conditions: things to add to it, such as ['heat', 'slime'] (the list: src/game/testGame.ts).
 */
export async function openGame({ screen = 'computer', shots = 'screenshots', name = '', deploy = true, stage = null, conditions = [] } = {}) {
  const t = await newTest(screen, shots, name);
  const { page } = t;
  // The running game, reachable as __g (only in this test browser). If its start ever changes, say so.
  let hooked = false;
  await page.route(/\/src\/game\/Game\.ts/, async (route) => {
    const answer = await route.fetch();
    const code = await answer.text();
    hooked = code.includes('this.stopLoop = startLoop(');
    await route.fulfill({ response: answer, body: code.replace('this.stopLoop = startLoop(', 'globalThis.__g = this;\n    this.stopLoop = startLoop(') });
  });
  if (stage) {
    await page.goto(`${URL_BASE}/?stage=${stage}&with=${conditions.join(',')}`);
    await t.until('the stage has opened', () => globalThis.__g, 60_000);
    const got = await t.rules(['testGame'], ({ testGame }) => testGame.TEST_GAME);
    t.need(`stage ${stage} with ${conditions.join(', ') || 'nothing added'} exists`, got?.stage === stage && conditions.every((c) => got.conditions.includes(c)), JSON.stringify(got));
    if (!conditions.includes('between')) await t.settled();
    return t;
  }
  await page.goto(URL_BASE);

  // The welcome screen: tap the real signal, then hold the button until the rings have joined.
  await t.aim(page.locator('.welcome-search [data-real]')).then((at) => t.tapAt(at));
  if (!hooked) throw new SetupError('Game.ts no longer starts with "this.stopLoop = startLoop(": update tools/game-test.mjs');
  // (The clocks are fully visible once the rings have opened: only then does holding count.)
  await t.until('the rings have opened', () => document.querySelector('.welcome-signal')?.dataset.says === 'welcome.signal.apart' && document.querySelector('.welcome-times').style.opacity === '1');
  await t.holdUntil(page.locator('.welcome-press label'), 'the rings have joined', () => document.querySelector('.welcome-press button')?.dataset.says === 'welcome.release');
  // (A phone whose sound is still asleep asks for one more tap.)
  await t.until('connected', () => !document.querySelector('.welcome') || document.querySelector('.welcome.connected') || document.querySelector('.welcome-press button').dataset.says === 'welcome.start');
  if (await page.evaluate(() => document.querySelector('.welcome-press button')?.dataset.says === 'welcome.start')) await t.tapAt({ x: 20, y: 20 });
  // (It stays, hidden, until the planet's name has faded.)
  await t.until('the welcome screen has gone', () => { const w = document.querySelector('.welcome'); return !w || w.style.visibility === 'hidden'; });
  // The planet's load-in and the startup log.
  await t.until('the planet has loaded', () => globalThis.__g && !document.querySelector('.welcome') && document.querySelector('button.deploy')?.getClientRects().length, 40_000);
  if (deploy) {
    await t.click('button.deploy');
    await t.until('the Command Center has landed', () => !globalThis.__g.stage, 30_000);
    await t.settled();
  }
  return t;
}

async function newTest(screen, shots, name) {
  browser ??= await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium', args: ['--no-sandbox'] });
  const size = typeof screen === 'string' ? SCREENS[screen] : { viewport: screen };
  if (!size) throw new SetupError(`no screen called "${screen}" (${Object.keys(SCREENS).join(', ')})`);
  const page = await (await browser.newContext(size)).newPage();
  page.setDefaultTimeout(15_000);
  const touch = !!size.hasTouch;
  const tag = name ? `${name}: ` : '';

  // Every module the page loaded, by its full address: importing the same address gives the game's own copy.
  const loaded = new Map();
  page.on('request', (r) => {
    const m = /\/(src\/.+?\.tsx?)(\?|$)/.exec(r.url());
    if (m) loaded.set(m[1], r.url());
  });
  let opened = false;
  let leaving = false;
  page.on('load', () => {
    if (opened && !leaving) t.ok('the page did not reload during the test (was a file saved?)', false);
    opened = true;
  });
  page.on('pageerror', (e) => t.ok('no errors in the browser', false, e.message));

  const t = {
    page,

    // ---------- Results ----------
    /** One check. A failure takes a picture there and then. */
    ok(what, good, detail = '') {
      console.log(good ? 'ok  ' : 'FAIL', tag + what, detail);
      if (good) return void passed++;
      failed++;
      t.shot(`fail-${failed}`).catch(() => {});
    },
    /** A starting condition: if it isn't so, the test stops, because its results would mean nothing. */
    need(what, good, detail = '') {
      if (!good) throw new SetupError(`${tag}set-up is wrong: ${what} ${detail}`);
    },
    async shot(file) {
      mkdirSync(shots, { recursive: true });
      await page.screenshot({ path: join(shots, `${name ? `${name}-` : ''}${file}.png`) });
    },

    // ---------- Waiting ----------
    /** Waits until something is so (a function that runs in the page), and says what it was if it never is. */
    async until(what, inPage, ms = 15_000, arg) {
      try {
        await page.waitForFunction(inPage, arg, { timeout: ms });
      } catch (e) {
        await t.shot('stuck').catch(() => {});
        throw new SetupError(`${tag}waited ${ms / 1000}s, but never: ${what} (${String(e.message).split('\n')[0]})`);
      }
    },
    /** Does something that's meant to open another page of the game, and waits for that one. */
    async leaves(what) {
      leaving = true;
      await Promise.all([page.waitForEvent('load'), what()]);
      leaving = false;
      await t.until('the game has opened', () => globalThis.__g, 60_000);
    },
    /** Waits until the zoom and the camera stand still, and the interface has caught up. */
    async settled() {
      await t.until('the view stands still', () => {
        const g = globalThis.__g;
        const now = [g.camX, g.camY, g.zoomIndex, g.renderer.scale].join();
        const still = !g.flying && !g.resizingGlobe && g.zoomWant === null && g.renderer.settled && now === globalThis.__view;
        globalThis.__view = now;
        globalThis.__still = still ? (globalThis.__still ?? 0) + 1 : 0;
        return globalThis.__still > 5;
      });
      await t.hud();
    },
    /** Waits until the interface shows the newest state (it's redrawn a few times a second). */
    async hud() {
      await page.waitForTimeout(400);
    },

    // ---------- Aiming ----------
    /** The middle of a button or part of the page (a selector or locator). Stops if there are several, or if something else lies on top. */
    async aim(target) {
      const l = typeof target === 'string' ? page.locator(target) : target;
      await l.first().waitFor({ state: 'visible' });
      const n = await l.count();
      t.need(`one match for ${target}`, n === 1, `there are ${n}`);
      await l.scrollIntoViewIfNeeded();
      const hit = await l.evaluate((el) => {
        const b = el.getBoundingClientRect();
        const at = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
        const top = document.elementFromPoint(at.x, at.y);
        return { ...at, clear: !!top && (el.contains(top) || top.contains(el)), top: top?.outerHTML.slice(0, 100) };
      });
      t.need(`nothing covers ${target}`, hit.clear, `on top: ${hit.top}`);
      return { x: hit.x, y: hit.y };
    },
    /** Clicks (or taps) a button: a selector, a locator, or its exact name. */
    async click(target) {
      await t.tapAt(await t.aim(target));
      await t.hud();
    },
    /** A button by its whole name, so that text elsewhere on the page can't match. */
    button: (label) => page.getByRole('button', { name: label, exact: true }),
    async tapAt({ x, y }) {
      if (touch) await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
    },
    /** Holds the mouse or a finger on something until a condition is met, then lets go. */
    async holdUntil(target, what, inPage) {
      const { x, y } = await t.aim(target);
      const touches = touch ? await page.context().newCDPSession(page) : null;
      const send = (type, touchPoints) => touches.send('Input.dispatchTouchEvent', { type, touchPoints });
      if (touches) await send('touchStart', [{ x, y }]);
      else {
        await page.mouse.move(x, y);
        await page.mouse.down();
      }
      await t.until(what, inPage);
      if (touches) await send('touchEnd', []);
      else await page.mouse.up();
    },
    /** Whether some text can be read on the page (a piece of it, or a pattern). */
    async sees(text) {
      const all = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ');
      return typeof text === 'string' ? all.includes(text) : text.test(all);
    },

    // ---------- The map ----------
    /** Where a map tile is on the screen now. Stops if it's off the screen, on the globe, or under a panel. */
    async tileAt(tx, ty) {
      const at = await page.evaluate(([x, y]) => {
        const g = globalThis.__g;
        if (g.globe) return { why: 'the globe is showing: zoom in first' };
        const ts = 32, wide = 800 * ts;
        // (The map goes round: the copy of the tile nearest to the camera.)
        let px = (x + 0.5) * ts;
        px += Math.round((g.camX - px) / wide) * wide;
        const p = g.renderer.worldToScreen(px, (y + 0.5) * ts);
        const c = g.canvas.getBoundingClientRect();
        const out = { x: p.x + c.left, y: p.y + c.top };
        const top = document.elementFromPoint(out.x, out.y);
        return { ...out, why: !top ? 'off the screen: use goTo first' : top === g.canvas ? '' : `covered by ${top.outerHTML.slice(0, 100)}` };
      }, [tx, ty]);
      t.need(`tile ${tx},${ty} can be clicked`, !at.why, at.why);
      return { x: at.x, y: at.y };
    },
    async clickTile(tx, ty) {
      await t.tapAt(await t.tileAt(tx, ty));
      await t.hud();
    },
    /** Clicks a building (as build() gave it), then makes sure that one is selected. */
    async clickBuilding(b) {
      await t.clickTile(b.tx, b.ty);
      const got = await page.evaluate(() => globalThis.__g.selected && { type: globalThis.__g.selected.type, tx: globalThis.__g.selected.tx, ty: globalThis.__g.selected.ty });
      t.need(`${b.type} is selected`, got?.type === b.type && got.tx === b.tx && got.ty === b.ty, JSON.stringify(got));
    },
    /** Moves the camera straight to a tile (close to the poles it stops at the map's edge). */
    async goTo({ tx, ty }) {
      await page.evaluate(([x, y]) => {
        globalThis.__g.camX = (x + 0.5) * 32;
        globalThis.__g.camY = (y + 0.5) * 32;
      }, [tx, ty]);
      await t.settled();
    },
    /** Goes to a zoom level by its name on the zoom control ('Far orbit', 'Orbit', '8px', '32px' ...). */
    async zoom(label) {
      const { i, labels } = await page.evaluate((l) => {
        // (The same in any language: by what the levels are called in the code, not their names on screen.)
        const labels = globalThis.__g.zoomHud().levels.map((x) => ({ far: 'Far orbit', orbit: 'Orbit' })[x.id] ?? x.id);
        const i = labels.indexOf(l);
        if (i >= 0) globalThis.__g.zoomTo(i);
        return { i, labels };
      }, label);
      t.need(`zoom ${label} exists on this screen`, i >= 0, labels.join(', '));
      await t.settled();
      const now = await t.zoomName();
      t.need(`zoomed to ${label}`, now === labels[i], `it's at ${now}`);
    },
    zoomName: () => page.evaluate(() => { const z = globalThis.__g.zoomHud(); const { id } = z.levels[z.current]; return { far: 'Far orbit', orbit: 'Orbit' }[id] ?? id; }),
    /** Turns the mouse wheel over empty map (never over a panel, which would scroll instead), and waits for the zoom. */
    async wheel(direction, steps = 1) {
      const at = await page.evaluate(() => {
        const c = globalThis.__g.canvas, w = innerWidth, h = innerHeight;
        for (const [x, y] of [[0.5, 0.5], [0.5, 0.35], [0.35, 0.5], [0.65, 0.5], [0.5, 0.65], [0.3, 0.3], [0.7, 0.3]]) if (document.elementFromPoint(x * w, y * h) === c) return [x * w, y * h];
        return null;
      });
      t.need('some of the map is free of panels', at);
      await page.mouse.move(...at);
      for (let i = 0; i < steps; i++) {
        await page.mouse.wheel(0, direction === 'in' ? -100 : 100);
        await t.settled();
      }
    },

    // ---------- The game's rules ----------
    /**
     * Runs a function in the page with the game's OWN copy of its modules, e.g.
     * t.rules(['world', 'ice'], ({ world, ice, w, g }, id) => ..., id). w: the world, g: the game.
     */
    async rules(modules, inPage, arg) {
      const urls = {};
      for (const m of modules) {
        const file = m.includes('/') ? m : `src/game/${m}.ts`;
        t.need(`the game has loaded ${file}`, loaded.has(file));
        urls[m] = loaded.get(file);
      }
      return page.evaluate(`(async () => {
        const urls = ${JSON.stringify(urls)}, m = { w: __g.world, g: __g };
        for (const k in urls) m[k] = await import(urls[k]);
        return (${inPage})(m, ${JSON.stringify(arg) ?? 'undefined'});
      })()`);
    },
    /**
     * A known starting point. time: 'noon' or 'night' at the Command Center (daylight stops the slime);
     * techs: research to have; weather: true leaves it on; resources: how much of each.
     */
    async station({ time = 'noon', techs = [], weather = false, resources = 50_000 } = {}) {
      const light = await t.rules(['world', 'sun'], ({ w, world, sun }, o) => {
        const unknown = o.techs.filter((id) => !world.isTech(id));
        if (unknown.length) return { unknown };
        for (const id of o.techs) if (!w.techs.includes(id)) w.techs.push(id);
        for (const r of Object.keys(w.resources)) if (r !== 'telemetry') w.resources[r] = o.resources;
        if (!o.weather) Object.assign(w.weather, { events: [], storms: [], nextIn: 1e9, nextStormIn: 1e9 });
        let best = 0;
        const from = (p) => Math.abs(sun.timeAt(p, w.home.tx) - (o.time === 'noon' ? 0.0 : 0.4));
        for (let p = 0; p < 1; p += 0.005) if (from(p) < from(best)) best = p;
        w.dayPhase = best;
        return { now: sun.daylight(w.dayPhase, w.home.tx), unknown };
      }, { time, techs, weather, resources });
      t.need('all of that research exists', !light.unknown.length, light.unknown.join(', '));
      t.need(`it's ${time}`, time === 'noon' ? light.now > 0.9 : light.now < 0.1, `daylight ${light.now}`);
      await t.run(1);
      await t.standing();
    },
    /** Stops if the Command Center has fallen: nothing after that is an ordinary expedition. */
    async standing() {
      const up = await page.evaluate(() => !globalThis.__g.stage && globalThis.__g.world.buildings.some((b) => b.type === 'command'));
      t.need('the Command Center stands', up, '(simulate less time, or use protect)');
    },
    /** Lets game time pass at once. protect: keep every building whole and the stores full, for long stretches. */
    async run(seconds, { protect = false } = {}) {
      await t.rules(['world'], ({ w, world }, o) => {
        const had = { ...w.resources };
        for (let s = 0; s < o.seconds; s += 0.25) {
          world.updateWorld(w, 0.25);
          if (!o.protect) continue;
          Object.assign(w.resources, had);
          for (const b of w.buildings) b.hp = Math.max(b.hp, world.maxHp(w, b));
        }
      }, { seconds, protect });
      await t.standing();
    },
    /** Builds as near to the Command Center as it can (at least `from` tiles away) and finishes it. Gives { type, tx, ty }. */
    async build(type, { from = 2, finish: done = true } = {}) {
      const r = await t.rules(['world'], ({ w, world }, o) => {
        let why = '';
        for (let d = o.from; d < o.from + 20; d++)
          for (let y = -d; y <= d; y++)
            for (let x = -d; x <= d; x++) {
              if (Math.max(Math.abs(x), Math.abs(y)) !== d) continue;
              const tx = (w.home.tx + x + 800) % 800, ty = w.home.ty + y;
              if (world.tryBuild(w, o.type, tx, ty)) {
                const b = w.buildings[w.buildings.length - 1];
                return { type: b.type, tx: b.tx, ty: b.ty, left: b.buildLeft };
              }
              why ||= world.placeProblem(w, o.type, tx, ty);
            }
        return { why };
      }, { type, from });
      t.need(`a place for ${type}`, r.type, r.why || '(is it researched and affordable?)');
      if (done) await t.run(r.left + 0.5);
      return { type: r.type, tx: r.tx, ty: r.ty };
    },
  };
  return t;
}

// A set-up mistake reads as one, not as a fault in the game.
process.on('uncaughtException', async (e) => {
  console.log(e instanceof SetupError ? `STOPPED: ${e.message}` : e.stack);
  await browser?.close().catch(() => {});
  process.exit(2);
});
