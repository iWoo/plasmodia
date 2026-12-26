// Opens the game in an invisible browser, runs some steps, and saves screenshots.
// Lets Claude see the game. Needs the dev server running (npm run dev).
//
//   node tools/screenshot.mjs --out screenshots [steps...]
//
// Steps (run in order):
//   wait:1500          wait 1.5 seconds
//   press:Equal*10     press a key (here 10 times). Key names: KeyW, Space, Equal, Minus, KeyG...
//   hold:KeyD:800      hold a key for 0.8 seconds
//   keydown:KeyD       start holding a key (screenshots taken now show it held)
//   keyup:KeyD         let go of a key
//   mouse:900,300      move the mouse to x,y (pixels from the top-left of the page)
//   down / up          press / release the left mouse button
//   rclick             right-click (ability)
//   wheel:down         one mouse-wheel step (down or up)
//   reload             reload the page (saved games in browser storage are kept)
//   setting:sharp=0    set one of the game's Options (as saved in browser storage), then reload
//                      so the game starts with it. E.g. sharp=0 is Sharpness: Lighter.
//   tap:200,400        tap with a finger (needs --mobile)
//   touchdrag:200,400,250,300   drag one finger from x1,y1 to x2,y2 (needs --mobile)
//   pinch:195,400,out  pinch two fingers apart (out = zoom in) or together (in) around x,y (needs --mobile)
//   pinch:195,400,in,25  the same, each finger moving only 25 pixels (a smaller pinch; default 120)
//
// --mobile: act like an iPhone 13 held upright (390x844, touch screen, 3x pixels).
//           Add --size 844x390 for the phone held sideways.
//   shot:name          save a screenshot as <out>/name.png
//   memory:name        print how much memory the page uses now (after clearing out garbage):
//                      JavaScript, its raw data (pixel arrays), and every picture (canvas) still kept
// With no steps: wait 1.5 s, then take one screenshot called "game".
//
// --profile <folder>: keep the browser's storage (the saved game) in this folder between runs,
//           to look at the same planet again. End a run with "reload" so the game saves first.

import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  if (i === -1) return fallback;
  const value = args[i + 1];
  args.splice(i, 2);
  return value;
};
const outDir = opt('--out', 'screenshots');
const url = opt('--url', 'http://localhost:5173');
const mobile = args.includes('--mobile');
if (mobile) args.splice(args.indexOf('--mobile'), 1);
const [width, height] = opt('--size', mobile ? '390x844' : '1280x720').split('x').map(Number);
const profile = opt('--profile', null);
const steps = args.length ? args : ['wait:1500', 'shot:game'];

mkdirSync(outDir, { recursive: true });
const launch = {
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
  // The container has no sandbox support; fine since we only open our own local game.
  args: ['--no-sandbox'],
};
const screen = mobile
  ? { viewport: { width, height }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }
  : { viewport: { width, height }, deviceScaleFactor: 1 };
const browser = profile ? null : await chromium.launch(launch);
const context = profile ? await chromium.launchPersistentContext(profile, { ...launch, ...screen }) : await browser.newContext(screen);
// For memory:name: keep a weak list of every picture (canvas) the page makes, so their size can be added up.
await context.addInitScript(() => {
  const made = [];
  window.__canvases = made;
  const create = Document.prototype.createElement;
  Document.prototype.createElement = function (tag, ...rest) {
    const el = create.call(this, tag, ...rest);
    if (String(tag).toLowerCase() === 'canvas') {
      // Where in the game's code it was made (for the memory list).
      const line = (new Error().stack ?? '').split('\n').find((l) => l.includes('/src/')) ?? '';
      el.__madeAt = (line.match(/src\/[^?:)]+(?:\?[^:)]*)?:(\d+)/) ?? [''])[0].replace(/\?[^:]*/, '');
      made.push(new WeakRef(el));
    }
    return el;
  };
  if (typeof OffscreenCanvas !== 'undefined') {
    const Real = OffscreenCanvas;
    window.OffscreenCanvas = class extends Real {
      constructor(w, h) {
        super(w, h);
        made.push(new WeakRef(this));
      }
    };
  }
});
try {
  const page = await context.newPage();
  // Several fingers at once need the browser's own touch commands.
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, points) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  /** Moves fingers smoothly from one set of points to another, in 10 small steps. */
  const slide = async (from, to) => {
    for (let k = 1; k <= 10; k++) {
      await touch('touchMove', from.map(([x, y], i) => [x + ((to[i][0] - x) * k) / 10, y + ((to[i][1] - y) * k) / 10]));
      await page.waitForTimeout(16);
    }
  };
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') console.log(`[browser ${m.type()}] ${m.text()}`);
  });
  // Confirmation pop-ups ("End this expedition?") are answered OK, and noted.
  page.on('dialog', (d) => {
    console.log(`[pop-up answered OK] ${d.message()}`);
    d.accept();
  });
  page.on('pageerror', (e) => console.log(`[page error] ${e.message}`));
  page.on('response', (r) => {
    if (r.status() >= 400) console.log(`[missing file] ${r.status()} ${r.url()}`);
  });
  await page.goto(url, { waitUntil: 'networkidle' });
  let mouseX = width / 2 + 100;
  let mouseY = height / 2;
  // (A phone has no mouse pointer.)
  if (!mobile) await page.mouse.move(mouseX, mouseY);

  for (const step of steps) {
    const [cmd, ...rest] = step.split(':');
    const arg = rest.join(':');
    if (cmd === 'wait') await page.waitForTimeout(Number(arg));
    else if (cmd === 'press') {
      const [key, times = '1'] = arg.split('*');
      for (let i = 0; i < Number(times); i++) await page.keyboard.press(key);
    } else if (cmd === 'hold') {
      const [key, ms] = arg.split(':');
      await page.keyboard.down(key);
      await page.waitForTimeout(Number(ms));
      await page.keyboard.up(key);
    } else if (cmd === 'keydown') await page.keyboard.down(arg);
    else if (cmd === 'keyup') await page.keyboard.up(arg);
    else if (cmd === 'mouse') {
      [mouseX, mouseY] = arg.split(',').map(Number);
      await page.mouse.move(mouseX, mouseY);
    } else if (cmd === 'down') await page.mouse.down();
    else if (cmd === 'up') await page.mouse.up();
    else if (cmd === 'tap') {
      const [x, y] = arg.split(',').map(Number);
      await page.touchscreen.tap(x, y);
      await page.waitForTimeout(50);
    } else if (cmd === 'touchdrag') {
      const [x1, y1, x2, y2] = arg.split(',').map(Number);
      await touch('touchStart', [[x1, y1]]);
      await slide([[x1, y1]], [[x2, y2]]);
      await touch('touchEnd', []);
      await page.waitForTimeout(50);
    } else if (cmd === 'pinch') {
      const [x, y, dir, move = '120'] = arg.split(',');
      const cx = Number(x);
      const cy = Number(y);
      const near = [[cx - 20, cy], [cx + 20, cy]];
      const far = [[cx - 20 - Number(move), cy], [cx + 20 + Number(move), cy]];
      const [from, to] = dir === 'in' ? [far, near] : [near, far];
      await touch('touchStart', from);
      await slide(from, to);
      await touch('touchEnd', []);
      await page.waitForTimeout(100);
    } else if (cmd === 'setting') {
      const [key, value] = arg.split('=');
      // (Same names as src/engine/settings.ts: GAME_ID, a dot, then the setting.)
      await page.evaluate(([k, v]) => localStorage.setItem(`plasmodia.${k}`, v), [key, value]);
      await page.reload({ waitUntil: 'networkidle' });
      if (!mobile) await page.mouse.move(mouseX, mouseY);
    } else if (cmd === 'reload') {
      await page.reload({ waitUntil: 'networkidle' });
      if (!mobile) await page.mouse.move(mouseX, mouseY);
    } else if (cmd === 'rclick') await page.mouse.click(mouseX, mouseY, { button: 'right' });
    else if (cmd === 'wheel') {
      await page.mouse.wheel(0, arg === 'up' ? -100 : 100);
      await page.waitForTimeout(200); // let the game see this step before the next one
    }
    else if (cmd === 'memory') {
      await cdp.send('HeapProfiler.enable');
      await cdp.send('HeapProfiler.collectGarbage');
      await page.waitForTimeout(300);
      await cdp.send('HeapProfiler.collectGarbage');
      const heap = await cdp.send('Runtime.getHeapUsage');
      const pics = await page.evaluate(() => {
        const live = window.__canvases.map((r) => r.deref()).filter((c) => c && c.width * c.height > 0);
        const sizes = live.map((c) => ({ w: c.width, h: c.height, at: c.__madeAt || (c === document.querySelector('canvas') ? 'screen' : '?'), bytes: c.width * c.height * 4 })).sort((a, b) => b.bytes - a.bytes);
        return { count: sizes.length, bytes: sizes.reduce((n, c) => n + c.bytes, 0), top: sizes.slice(0, 8).map((c) => `${c.w}x${c.h} ${c.at}`) };
      });
      const mb = (n) => (n / 1048576).toFixed(1);
      const arrays = heap.backingStorageSize ?? 0;
      console.log(
        `[memory ${arg}] total ${mb(heap.usedSize + arrays + pics.bytes)} MB = JavaScript ${mb(heap.usedSize)} + raw data ${mb(arrays)} + pictures ${mb(pics.bytes)} (${pics.count} canvases)\n    biggest: ${pics.top.join(' | ')}`,
      );
    } else if (cmd === 'shot') {
      const file = join(outDir, `${arg || 'shot'}.png`);
      await page.screenshot({ path: file });
      console.log(`saved ${file}`);
    } else throw new Error(`Unknown step "${step}"`);
  }
} finally {
  await context.close();
  await browser?.close();
}
