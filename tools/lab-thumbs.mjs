// Takes the small pictures of the lab's list (lab/thumbs/). Needs the dev server (npm run dev).
//   npm run lab-thumbs                 all of them
//   npm run lab-thumbs -- sounds tally only these (an id from lab/pages.js)

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { PAGES } from '../lab/pages.js';

const LAB = join(import.meta.dirname, '..', 'lab');
const URL_BASE = process.env.GAME_URL ?? 'http://localhost:5173';
/** What each picture shows: the part of the page that sets it apart. `at`: an element, and in it the left, top and width (as shares of
 * its width; it's always 8 wide by 5 high). `first`: what to do before. A page that isn't here gets a picture of its top. */
const SHOW = {
  localization: {
    first: async (page) => {
      for (const [i, text] of ['Programme de restauration', 'Heure de la station', 'Rotation'].entries()) await page.locator('textarea[lang=fr]').nth([0, 2, 3][i]).fill(text);
    },
    at: ['table', 0.255, 0.07, 0.5],
  },
  'how-it-was-made': { at: ['#slime .big', 0.08, 0, 0.84], first: async (page) => { await page.locator('#slime .steps button').nth(7).click(); await page.waitForTimeout(600); } },
  tuning: { at: ['table', 0.5, 0.07, 0.36] },
  'chip-rack': { at: ['#stage', 0.13, 0.05, 0.74], first: async (page) => { await page.locator('#enter').click(); await page.waitForTimeout(1200); } },
  'orbiter-rooms': { at: ['#view', 0.1, 0, 0.88], first: async (page) => { await page.locator('.cards button', { hasText: 'Step back' }).click(); await page.waitForTimeout(550); } },
  'planet-sky': { at: ['#view', 0.12, 0, 0.76], first: async (page) => { await page.waitForTimeout(1500); } },
  topographic: { at: ['#view > canvas', 0.2, 0, 0.7] },
  'frozen-lakes': { at: ['#views', 0, 0, 1], first: async (page) => { await page.locator('#show button', { hasText: 'All' }).click(); await page.waitForTimeout(1500); } },
  aurorae: { at: ['#views canvas', 0.02, 0.06, 0.96], first: async (page) => { await page.locator('#show button', { hasText: 'All' }).click(); await page.locator('#time input').evaluate((e) => { e.value = 400; e.dispatchEvent(new Event('input')); }); await page.waitForTimeout(600); } },
  archive: { at: ['.graph', 0, 0, 0.62] },
  'siphon-beams': { at: ['#views > div:last-child canvas', 0, 0.58, 1], first: async (page) => { await page.locator('#zoom input').evaluate((e) => { e.value = 7; e.dispatchEvent(new Event('input')); }); await page.waitForTimeout(500); } },
  'thermal-siphon': { at: ['#cards', 0, 0, 0.6] },
  'status-card': { at: ['#view', 0, 0, 1], first: async (page) => { await page.waitForTimeout(2500); } },
  'command-center': { at: ['.window', 0, 0, 1] },
  'upgrade-cards': { at: ['#states', 0, 0, 1] },
  pace: { at: ['#view', 0, 0, 0.62] },
  'plant-colours': { at: ['#view', 0.02, 0.02, 0.96], first: async (page) => { await page.locator('#all').click(); await page.waitForTimeout(1200); } },
  'planet-colours': { at: ['#view', 0.22, 0.02, 0.56], first: async (page) => { await page.waitForTimeout(800); } },
  'zoom-control': { at: ['#view', 0, 0.02, 0.5], first: async (page) => { await page.waitForTimeout(2500); } },
  'welcome-rings': {
    first: async (page) => {
      await page.locator('#screen [aria-label^="Stronger"]').click();
      await page.waitForTimeout(2500);
    },
    at: ['#screen', 0.14, 0.05, 0.72],
  },
  'boot-console': {
    first: async (page) => {
      await page.locator('input[type=range]').first().evaluate((e) => {
        e.value = String(Number(e.max) * 0.55);
        e.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await page.waitForTimeout(500);
    },
    at: ['#screen', 0, 0.12, 0.6],
  },
  'resource-bar': { at: ['.card.picked', 0.01, 0.57, 0.5] },
  'build-bar': { at: ['.bar.lit', 0, -0.13, 0.55] },
  sounds: { at: ['.versions', 0, -0.03, 0.4] },
  'land-zoom': { at: ['#big', 0.2, 0, 0.8] },
  'slime-zoom': { at: ['#big', 0, 0, 0.8] },
  tally: { at: ['canvas', 0.23, 0, 0.53] },
};

const asked = process.argv.slice(2);
const unknown = asked.filter((id) => !PAGES.some((p) => p.id === id));
if (unknown.length) throw new Error(`Not in lab/pages.js: ${unknown.join(', ')}`);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium', args: ['--no-sandbox'] });
const painter = await browser.newPage();

async function take({ id, href }) {
  const page = await browser.newPage({ viewport: { width: 960, height: 3200 }, deviceScaleFactor: 2 });
  await page.goto(new URL(href, `${URL_BASE}/lab/`).href);
  await page.waitForTimeout(1500);
  const { first, at } = SHOW[id] ?? {};
  await first?.(page);
  let clip = { x: 0, y: 0, width: 960, height: 600 };
  if (at) {
    const box = await page.locator(at[0]).first().boundingBox();
    const [x, y, width] = at.slice(1).map((share) => share * box.width);
    clip = { x: box.x + x, y: box.y + y, width, height: (width * 5) / 8 };
  }
  const picture = (await page.screenshot({ clip })).toString('base64');
  await page.close();
  // (Made smaller, as WebP: a few kilobytes each.)
  const small = await painter.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: 480, height: 300 });
    const g = canvas.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, 480, 300);
    return canvas.toDataURL('image/webp', 0.82).split(',')[1];
  }, picture);
  const file = Buffer.from(small, 'base64');
  writeFileSync(join(LAB, 'thumbs', `${id}.webp`), file);
  console.log(`${id}: ${Math.round(file.length / 1024)} KB`);
}
await Promise.all(PAGES.filter((p) => !asked.length || asked.includes(p.id)).map(take));
await browser.close();
