// Generates simple placeholder PNGs in public/assets/. Never overwrites unless run with --force.
import { deflateSync } from 'node:zlib';
import { writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT_DIR = fileURLToPath(new URL('../public/assets/', import.meta.url));
const FORCE = process.argv.includes('--force');

// ---------- Tiny PNG writer ----------
const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function encodePng(img) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(img.w, 0);
  ihdr.writeUInt32BE(img.h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((img.w * 4 + 1) * img.h);
  for (let y = 0; y < img.h; y++) {
    raw[y * (img.w * 4 + 1)] = 0; // filter: none
    Buffer.from(img.data.buffer, y * img.w * 4, img.w * 4).copy(raw, y * (img.w * 4 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- Simple pixel canvas ----------
class Img {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.data = new Uint8Array(w * h * 4);
  }
  inside(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }
  set(x, y, c) {
    if (!this.inside(x, y)) return;
    this.data.set(c, (y * this.w + x) * 4);
  }
  alpha(x, y) {
    return this.inside(x, y) ? this.data[(y * this.w + x) * 4 + 3] : 0;
  }
  // Copy another image into this one at (ox, oy).
  blit(src, ox, oy) {
    for (let y = 0; y < src.h; y++)
      for (let x = 0; x < src.w; x++) {
        const i = (y * src.w + x) * 4;
        if (src.data[i + 3]) this.set(ox + x, oy + y, src.data.subarray(i, i + 4));
      }
  }
}

const hex = (s, a = 255) => [
  parseInt(s.slice(1, 3), 16),
  parseInt(s.slice(3, 5), 16),
  parseInt(s.slice(5, 7), 16),
  a,
];
const CLEAR = [0, 0, 0, 0];

function save(file, img) {
  const path = join(OUT_DIR, file);
  if (existsSync(path) && !FORCE) return console.log(`kept    ${file}`);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, encodePng(img));
  console.log(`created ${file}`);
}

/** Draw from rows of text: each letter is a colour in `colors`, anything else is see-through. */
function fromText(rows, colors) {
  rows.forEach((r, i) => { if (r.length !== rows[0].length) throw new Error(`row ${i} is ${r.length} wide, not ${rows[0].length}`); });
  const img = new Img(rows[0].length, rows.length);
  rows.forEach((row, y) => [...row].forEach((c, x) => img.set(x, y, colors[c] ? hex(colors[c]) : CLEAR)));
  return img;
}

/** A filled circle with a dark outline. */
function ball(size, rx, fill) {
  const img = new Img(size, size);
  const m = (size - 1) / 2;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const d = Math.hypot((x - m) / rx, (y - m) / m);
      if (d <= 1.05) img.set(x, y, hex(d > 0.75 ? '#202030' : fill));
    }
  return img;
}

const OUTLINE = '#202030';

// The ground: a 16x16 repeating tile of reddish alien soil, darker on two edges to show the grid.
const ground = new Img(16, 16);
for (let y = 0; y < 16; y++)
  for (let x = 0; x < 16; x++) {
    const speck = (x * 7 + y * 13 + x * y) % 11;
    const c = x === 0 || y === 0 ? '#58322a' : speck === 0 ? '#5e352c' : speck === 5 ? '#7a4a3e' : '#6a3e34';
    ground.set(x, y, hex(c));
  }
save('ground.png', ground);

// Buildings: 16x16 each (one grid tile).
save('buildings/command-module.png', fromText([
  '.......rr.......',
  '.......oo.......',
  '.....oooooo.....',
  '....ollllllo....',
  '...ollggggllo...',
  '..olggbbbbgglo..',
  '..olgbbbbbbglo..',
  '.olgggggggggglo.',
  '.oggggggggggggo.',
  'oooooooooooooooo',
  'oddddddddddddddo',
  'odyyddddddddyydo',
  'oddddddddddddddo',
  'oooooooooooooooo',
  '.oo..........oo.',
  '................',
], { o: OUTLINE, l: '#d0d8e0', g: '#9aa6b2', b: '#4aa8ff', r: '#ff5050', d: '#5a6470', y: '#ffd24a' }));

save('buildings/solar-panel.png', fromText([
  '................',
  'oooooooooooooooo',
  'oppcppcppcppcppo',
  'oppcppcppcppcppo',
  'occcccccccccccco',
  'oppcppcppcppcppo',
  'oppcppcppcppcppo',
  'occcccccccccccco',
  'oppcppcppcppcppo',
  'oppcppcppcppcppo',
  'oooooooooooooooo',
  '.......ss.......',
  '.......ss.......',
  '.......ss.......',
  '.....oooooo.....',
  '................',
], { o: OUTLINE, p: '#2a4a8a', c: '#6aa0ff', s: '#8a96a2' }));

save('buildings/mine.png', fromText([
  '.......oo.......',
  '......oyyo......',
  '......oyyo......',
  '.....otttto.....',
  '....ot.yy.to....',
  '....ot.yy.to....',
  '...ot..yy..to...',
  '...ot..yy..to...',
  '..ot...yy...to..',
  '..ot...yy...to..',
  '.oooooooooooooo.',
  'ommmkmmmmmkmmmmo',
  'omkmmmmkmmmmmkmo',
  'ommmmmkmmmkmmmmo',
  'oooooooooooooooo',
  '................',
], { o: OUTLINE, y: '#ffd24a', t: '#8a96a2', k: '#3a2620', m: '#a0704a' }));

save('buildings/water-generator.png', fromText([
  '................',
  '....oooooooo....',
  '...oaaaaaaaao...',
  '..oaAAaaaaaaao..',
  '..oaAaaaaaaaao..',
  '..oaAaaaaaaaao..',
  '..oaaaaaaaaaao..',
  '..otttttttttto..',
  '..oaaaaaaaaaao..',
  '..oaAaaaaaaaao..',
  '..oaaaaaaaaaao..',
  '...oaaaaaaaao...',
  '....oooooooo....',
  '.....t....t.....',
  '....ooo..ooo....',
  '................',
], { o: OUTLINE, a: '#4ad0e0', A: '#a0f0ff', t: '#8a96a2' }));

save('buildings/bio-generator.png', fromText([
  '................',
  '.....oooooo.....',
  '...ooeeeeeeoo...',
  '..oeeeeGeeeeeo..',
  '.oeeeeGGGeeeeeo.',
  '.oeeGeeLeeeGeeo.',
  'oeeGGGeLeeGGGeeo',
  'oeeeLeeLeeeLeeeo',
  'oeeeLeGLGeeLeeeo',
  'oLLLLLLLLLLLLLLo',
  'okkkkkkkkkkkkkko',
  'oooooooooooooooo',
  '.ot..........to.',
  '................',
  '................',
  '................',
], { o: OUTLINE, e: '#9ad8c0', G: '#5ac85a', L: '#2a7a3a', k: '#5a3a24', t: '#8a96a2' }));

// Slime mould: a 16x16 tile that joins up seamlessly with its neighbours (yellow, with darker veins).
const slime = new Img(16, 16);
for (let y = 0; y < 16; y++)
  for (let x = 0; x < 16; x++) {
    const vein = (x + Math.round(3 * Math.sin(y / 2.5))) % 8 === 0 || (y + Math.round(3 * Math.sin(x / 2.5))) % 8 === 0;
    const blob = (x * 5 + y * 3 + x * y) % 13 === 0;
    slime.set(x, y, hex(vein ? '#8a8a1a' : blob ? '#f0f080' : '#c8c832'));
  }
save('slime/slime.png', slime);

// A slime vent: a dark crater with a glowing middle, 2 frames side by side that pulse.
const vent = new Img(32, 16);
[0, 1].forEach((frame) => {
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const d = Math.hypot(x - 7.5, y - 7.5);
      const glow = frame ? 3.5 : 2.5;
      const c = d < glow ? '#fff0a0' : d < glow + 1.5 ? '#e0c030' : d < 6.5 ? '#3a2a10' : d < 7.5 ? '#6a5a18' : null;
      if (c) vent.set(frame * 16 + x, y, hex(c));
    }
});
save('slime/vent.png', vent);

// The Research Lab: a white building with a glowing green flask on the roof.
save('buildings/research-lab.png', fromText([
  '......oooo......',
  '......ogglo.....',
  '.....oggggo.....',
  '....oggGGggo....',
  '....oooooooo....',
  '.oooooooooooooo.',
  '.owwwwwwwwwwwwo.',
  '.owbbwwwwwwbbwo.',
  '.owbbwwwwwwbbwo.',
  '.owwwwwwwwwwwwo.',
  '.owwwwooooowwwo.',
  '.owbbwodddowbbo.',
  '.owwwwodddowwwo.',
  '.oooooooooooooo.',
  '................',
  '................',
], { o: OUTLINE, w: '#e0e8f0', b: '#4aa8ff', g: '#5ac85a', G: '#b0ff9a', l: '#ffffff', d: '#5a6470' }));

// Computer chips: 16x16, a dark green board with gold pins and a coloured core (one colour per chip kind).
function chip(core) {
  return fromText([
    '................',
    '...y.y.y.y.y....',
    '..ooooooooooo...',
    '.yoBBBBBBBBBoy..',
    '..oBcccccccBo...',
    '.yoBcCCCCCcBoy..',
    '..oBcCCCCCcBo...',
    '.yoBcCCCCCcBoy..',
    '..oBcCCCCCcBo...',
    '.yoBcccccccBoy..',
    '..oBBBBBBBBBo...',
    '..ooooooooooo...',
    '...y.y.y.y.y....',
    '................',
    '................',
    '................',
  ], { o: OUTLINE, y: '#ffd24a', B: '#1e5a3a', c: '#202030', C: core });
}
save('chips/yield.png', chip('#ffd24a'));
save('chips/cost.png', chip('#7dff8a'));
save('chips/durability.png', chip('#4aa8ff'));
