// The Thermal View's colours (CONFIG.thermal.colours in src/game/config.ts), as a picture.
//
// The picture is public/assets/ui/thermal-scale.png: one pixel tall, one pixel per colour,
// coldest on the left and hottest on the right. Edit it in any paint program (keep it one
// pixel tall; it can be any width), then read it back into config.ts:
//
//   node tools/thermal-colours.mjs           read the picture into config.ts
//   node tools/thermal-colours.mjs --image   make the picture from config.ts (overwrites it)
//
// If you change how many colours there are, check CONFIG.thermal.anchors: each anchor names
// the colour number (1 = the leftmost) that sits at its temperature.

import fs from 'node:fs';
import zlib from 'node:zlib';

const CONFIG_FILE = 'src/game/config.ts';
const IMAGE_FILE = 'public/assets/ui/thermal-scale.png';
// The colours list inside `thermal: { ... }` in config.ts.
const LIST = /(\n  thermal: \{[\s\S]*?\n    colours: \[)([\s\S]*?)(\],)/;

const source = fs.readFileSync(CONFIG_FILE, 'utf8');
const found = source.match(LIST);
if (!found) throw new Error(`Couldn't find thermal.colours in ${CONFIG_FILE}`);

if (process.argv.includes('--image')) {
  const colours = [...found[2].matchAll(/'#([0-9a-fA-F]{6})'/g)].map((m) => m[1]);
  fs.mkdirSync('public/assets/ui', { recursive: true });
  fs.writeFileSync(IMAGE_FILE, encodePng(colours));
  console.log(`Wrote ${colours.length} colours to ${IMAGE_FILE}`);
} else {
  const colours = decodePng(fs.readFileSync(IMAGE_FILE));
  const lines = [];
  for (let i = 0; i < colours.length; i += 8) lines.push('      ' + colours.slice(i, i + 8).map((c) => `'#${c}'`).join(', ') + ',');
  fs.writeFileSync(CONFIG_FILE, source.replace(LIST, (_, a, _old, c) => `${a}\n${lines.join('\n')}\n    ${c}`));
  console.log(`Read ${colours.length} colours from ${IMAGE_FILE} into ${CONFIG_FILE}`);
}

// ---------- A small PNG reader and writer (just enough for this picture) ----------

/** The top row's colours, as 6-digit hex (no #). Reads 8-bit greyscale, RGB, palette, grey+alpha and RGBA pictures. */
function decodePng(buf) {
  let width = 0;
  let type = 0;
  let depth = 0;
  let palette = null;
  const data = [];
  for (let at = 8; at < buf.length; ) {
    const len = buf.readUInt32BE(at);
    const kind = buf.toString('ascii', at + 4, at + 8);
    const body = buf.subarray(at + 8, at + 8 + len);
    if (kind === 'IHDR') {
      width = body.readUInt32BE(0);
      depth = body[8];
      type = body[9];
      if (body[12] !== 0) throw new Error('Save the picture without interlacing.');
    } else if (kind === 'PLTE') palette = body;
    else if (kind === 'IDAT') data.push(body);
    at += 12 + len;
  }
  if (depth !== 8) throw new Error('Save the picture with 8 bits per channel.');
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
  const raw = zlib.inflateSync(Buffer.concat(data));
  // The first row only, unfiltered (its filter can only look left: there's no row above).
  const row = Buffer.alloc(width * channels);
  const filter = raw[0];
  for (let i = 0; i < row.length; i++) {
    const x = raw[1 + i];
    const left = i >= channels ? row[i - channels] : 0;
    row[i] = (filter === 1 || filter === 4 ? x + left : filter === 3 ? x + (left >> 1) : x) & 255;
  }
  const hex = (r, g, b) => [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
  const out = [];
  for (let x = 0; x < width; x++) {
    const p = x * channels;
    if (type === 3) out.push(hex(palette[row[p] * 3], palette[row[p] * 3 + 1], palette[row[p] * 3 + 2]));
    else if (type === 0 || type === 4) out.push(hex(row[p], row[p], row[p]));
    else out.push(hex(row[p], row[p + 1], row[p + 2]));
  }
  return out;
}

/** A one-pixel-tall RGB picture of these colours. */
function encodePng(colours) {
  const row = Buffer.alloc(1 + colours.length * 3);
  colours.forEach((c, i) => row.set([0, 2, 4].map((k) => parseInt(c.slice(k, k + 2), 16)), 1 + i * 3));
  const header = Buffer.alloc(13);
  header.writeUInt32BE(colours.length, 0);
  header.writeUInt32BE(1, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(row)), chunk('IEND', Buffer.alloc(0))]);
}

function chunk(kind, body) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(body.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([Buffer.from(kind, 'ascii'), body])));
  return Buffer.concat([len, Buffer.from(kind, 'ascii'), body, crc]);
}

function crc32(buf) {
  let c = ~0;
  for (const byte of buf) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return ~c >>> 0;
}
