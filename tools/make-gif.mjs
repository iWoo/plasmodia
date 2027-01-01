// Makes an animated GIF from a folder of pictures (PNG, in name order), for sharing on Discord and social media.
//   node tools/make-gif.mjs <folder> <out.gif> [--width 640] [--ms 80] [--last 1000] [--back] [--steady 6] [--sharp]
// --ms: how long each picture shows (GIFs count in steps of 10). --last: how long the last one does.
// --back: plays forwards, then backwards. --steady: colour changes this small (0 to 255) are left out, for a smaller file.
// --sharp: for making small pictures bigger, by a whole number: the pixels stay square.
// (To film the game: the /gif skill, .claude/skills/gif/.)
// A captions.json in the folder (a list of texts, one a picture) is written in the bottom left corner.
// Discord takes files up to 10 MB from people without Nitro: it says how big the result is.

import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const [folder, out, ...rest] = process.argv.slice(2);
if (!folder || !out) throw new Error('node tools/make-gif.mjs <folder> <out.gif> [options]');
const option = (name, usual) => (rest.includes(`--${name}`) ? Number(rest[rest.indexOf(`--${name}`) + 1]) : usual);
const WIDTH = option('width', 640);
const MS = option('ms', 80);
const LAST = option('last', MS);
const STEADY = option('steady', 6);

// ---------- The pictures, made smaller in an invisible browser ----------

const files = readdirSync(folder).filter((f) => f.endsWith('.png')).sort();
const captions = existsSync(join(folder, 'captions.json')) ? JSON.parse(readFileSync(join(folder, 'captions.json'), 'utf8')) : [];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium', args: ['--no-sandbox'] });
const page = await browser.newPage();
let height = 0;
const frames = [];
for (const [i, file] of files.entries()) {
  const got = await page.evaluate(
    async ([data, width, caption, sharp]) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const c = document.createElement('canvas');
      c.width = width;
      c.height = Math.round((image.height * width) / image.width);
      const g = c.getContext('2d', { alpha: false, willReadFrequently: true });
      g.imageSmoothingEnabled = !sharp;
      g.imageSmoothingQuality = 'high';
      g.drawImage(image, 0, 0, c.width, c.height);
      if (caption) {
        g.font = 'bold 15px ui-monospace, Consolas, monospace';
        g.lineWidth = 4;
        g.strokeStyle = '#000';
        g.strokeText(caption, 12, c.height - 13);
        g.fillStyle = '#fff';
        g.fillText(caption, 12, c.height - 13);
      }
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let text = '';
      for (let k = 0; k < d.length; k += 32768) text += String.fromCharCode(...d.subarray(k, k + 32768));
      return { height: c.height, data: btoa(text) };
    },
    [readFileSync(join(folder, file)).toString('base64'), WIDTH, captions[i] ?? '', rest.includes('--sharp')],
  );
  height = got.height;
  frames.push(Buffer.from(got.data, 'base64'));
}
await browser.close();
if (rest.includes('--back')) frames.push(...frames.slice(1, -1).reverse());

// ---------- One palette for all of them: 255 colours, and see-through for "unchanged" ----------

const BITS = 6;
const keyOf = (r, g, b) => ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
const counts = new Uint32Array(1 << (BITS * 3));
for (const f of frames) for (let k = 0; k < f.length; k += 4) counts[keyOf(f[k], f[k + 1], f[k + 2])]++;
const partsOf = (key) => [(key >> 12) * 4 + 2, ((key >> 6) & 63) * 4 + 2, (key & 63) * 4 + 2];

/** A group of colours: how many pixels, their average, and how far they're spread (its widest channel). */
function group(keys) {
  const sum = [0, 0, 0];
  const squares = [0, 0, 0];
  let n = 0;
  for (const key of keys) {
    // (Rare colours count for more than their pixels: small bright things matter.)
    const weight = Math.sqrt(counts[key]);
    n += weight;
    partsOf(key).forEach((v, c) => {
      sum[c] += v * weight;
      squares[c] += v * v * weight;
    });
  }
  const mean = sum.map((s) => s / n);
  const spread = squares.map((s, c) => s - n * mean[c] ** 2);
  const channel = spread.indexOf(Math.max(...spread));
  return { keys, mean, channel, spread: keys.length > 1 ? spread[channel] : 0 };
}
const used = [];
counts.forEach((n, key) => n && used.push(key));
const groups = [group(used)];
while (groups.length < 255) {
  const at = groups.reduce((best, g, i) => (g.spread > groups[best].spread ? i : best), 0);
  const { keys, mean, channel, spread } = groups[at];
  if (spread <= 0) break;
  const low = keys.filter((k) => partsOf(k)[channel] <= mean[channel]);
  const high = keys.filter((k) => partsOf(k)[channel] > mean[channel]);
  if (!low.length || !high.length) {
    groups[at].spread = 0;
    continue;
  }
  groups.splice(at, 1, group(low), group(high));
}
const palette = groups.map((g) => g.mean.map(Math.round));
const nearest = new Uint8Array(counts.length);
for (const key of used) {
  const [r, g, b] = partsOf(key);
  let best = Infinity;
  palette.forEach((p, i) => {
    const d = 2 * (p[0] - r) ** 2 + 4 * (p[1] - g) ** 2 + 3 * (p[2] - b) ** 2;
    if (d < best) [best, nearest[key]] = [d, i];
  });
}
const CLEAR = 255;

// ---------- The file ----------

const u16 = (n) => [n & 255, (n >> 8) & 255];

/** GIF's own compression (LZW), in blocks of up to 255 bytes. */
function pack(pixels) {
  const bytes = [];
  let bits = 0;
  let held = 0;
  let size = 9;
  const write = (code) => {
    held |= code << bits;
    bits += size;
    while (bits >= 8) {
      bytes.push(held & 255);
      held >>>= 8;
      bits -= 8;
    }
  };
  let table = new Map();
  let next = 258;
  write(256);
  let run = pixels[0];
  for (let i = 1; i < pixels.length; i++) {
    const longer = (run << 8) | pixels[i];
    const known = table.get(longer);
    if (known !== undefined) {
      run = known;
      continue;
    }
    write(run);
    if (next < 4096) {
      table.set(longer, next);
      if (next === 1 << size && size < 12) size++;
      next++;
    } else {
      write(256);
      table = new Map();
      next = 258;
      size = 9;
    }
    run = pixels[i];
  }
  write(run);
  // (The code after the last one may already need the next size.)
  if (next === 1 << size && size < 12) size++;
  write(257);
  if (bits) bytes.push(held & 255);
  const blocks = [];
  for (let i = 0; i < bytes.length; i += 255) blocks.push(Buffer.from([Math.min(255, bytes.length - i)]), Buffer.from(bytes.slice(i, i + 255)));
  return Buffer.concat([Buffer.from([8]), ...blocks, Buffer.from([0])]);
}

const table = Buffer.alloc(768);
palette.forEach((p, i) => table.set(p, i * 3));
const parts = [Buffer.from('GIF89a'), Buffer.from([...u16(WIDTH), ...u16(height), 0xf7, 0, 0]), table, Buffer.from([0x21, 0xff, 11]), Buffer.from('NETSCAPE2.0'), Buffer.from([3, 1, 0, 0, 0])];
/** What's on the screen so far. */
const shown = Buffer.from(frames[0]);
frames.forEach((f, n) => {
  const pixels = new Uint8Array(WIDTH * height).fill(CLEAR);
  let [left, top, right, bottom] = n ? [WIDTH, height, 0, 0] : [0, 0, WIDTH - 1, height - 1];
  for (let i = 0; i < pixels.length; i++) {
    const k = i * 4;
    if (n && Math.abs(f[k] - shown[k]) <= STEADY && Math.abs(f[k + 1] - shown[k + 1]) <= STEADY && Math.abs(f[k + 2] - shown[k + 2]) <= STEADY) continue;
    pixels[i] = nearest[keyOf(f[k], f[k + 1], f[k + 2])];
    shown[k] = f[k];
    shown[k + 1] = f[k + 1];
    shown[k + 2] = f[k + 2];
    const x = i % WIDTH;
    const y = (i - x) / WIDTH;
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  // (Nothing changed: one see-through pixel, to keep the time.)
  if (right < left) [left, top, right, bottom] = [0, 0, 0, 0];
  const [w, h] = [right - left + 1, bottom - top + 1];
  const cut = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) cut.set(pixels.subarray((top + y) * WIDTH + left, (top + y) * WIDTH + left + w), y * w);
  const wait = Math.round((n === frames.length - 1 ? LAST : MS) / 10);
  parts.push(Buffer.from([0x21, 0xf9, 4, 0x05, ...u16(wait), CLEAR, 0]), Buffer.from([0x2c, ...u16(left), ...u16(top), ...u16(w), ...u16(h), 0]), pack(cut));
});
parts.push(Buffer.from([0x3b]));
const file = Buffer.concat(parts);
writeFileSync(out, file);
console.log(`${out}: ${WIDTH}x${height}, ${frames.length} pictures, ${(file.length / 1024 / 1024).toFixed(1)} MB${file.length > 10 * 1024 * 1024 ? ' (too big for Discord without Nitro)' : ''}`);
