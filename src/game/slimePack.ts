// Packs the slime's patches small for saving (save.ts).
//
// Every slime tile but a patch's first grew from a tile next to it, so instead of its place on the
// map, a tile is saved as how many tiles earlier in the patch that one came, and which side of it
// it's on. Most of those numbers are small, and small numbers take fewer bits: about half as much
// as a place on the map. That also tells which tiles are slime, and where each grew from
// (World.slime and World.slimeFrom), so those only need saving for slime in no patch.
//
// The text: "p:", then base64 of: the number of tiles (20 bits), k (5 bits), and for each tile a
// number (see BitWriter.number): how many tiles earlier, then the direction (2 bits); or 0, then the
// direction (3 bits, 0 = none) and its place on the map (20 bits), when that tile isn't in the patch.

const PACKED = 'p:';
/** The step to the neighbour in each World.slimeFrom direction (world.ts SLIME_FROM): none, north, east, south, west. */
const DX = [0, 0, 1, 0, -1];
const DY = [0, -1, 0, 1, 0];

/** Bytes -> base64 text. */
export function toBase64(bytes: Uint8Array | number[]): string {
  let text = '';
  for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text);
}

/** Is this patch packed by packPatches (not an older save's)? */
export const isPackedPatch = (patch: unknown): patch is string => typeof patch === 'string' && patch.startsWith(PACKED);

/** Bits a number takes (BitWriter.number). */
const bitsFor = (n: number, k: number) => 2 * (31 - Math.clz32(n + (1 << k))) + 1 - k;

class BitWriter {
  readonly bytes: number[] = [];
  private held = 0;
  private count = 0;
  /** The lowest `n` bits of a value (up to 20). */
  bits(value: number, n: number) {
    this.held = (this.held << n) | value;
    this.count += n;
    while (this.count >= 8) {
      this.count -= 8;
      this.bytes.push((this.held >> this.count) & 255);
    }
    this.held &= (1 << this.count) - 1;
  }
  /** A number of any size, small ones in fewer bits (an "exponential-Golomb code"): numbers below 2^k take k + 1. */
  number(n: number, k: number) {
    const x = n + (1 << k);
    const size = 32 - Math.clz32(x);
    this.bits(0, size - 1 - k);
    this.bits(x, size);
  }
  finish() {
    if (this.count) this.bits(0, 8 - this.count);
    return this.bytes;
  }
}

class BitReader {
  private at = 0;
  private text: string;
  constructor(text: string) {
    this.text = text;
  }
  bits(n: number) {
    let v = 0;
    for (; n > 0; n--) {
      const byte = this.text.charCodeAt(this.at >> 3);
      // (Past the end.)
      if (Number.isNaN(byte)) throw new Error('Damaged slime patch');
      v = (v << 1) | ((byte >> (7 - (this.at & 7))) & 1);
      this.at++;
    }
    return v;
  }
  number(k: number) {
    let size = k;
    while (!this.bits(1)) if (++size > 20) throw new Error('Damaged slime patch');
    return ((1 << size) | this.bits(size)) - (1 << k);
  }
}

/** The tile next to tile i in a direction (the map wraps left-right). -1: off the map. */
function neighbour(i: number, dir: number, width: number, height: number) {
  const x = ((i % width) + DX[dir] + width) % width;
  const y = Math.floor(i / width) + DY[dir];
  return y < 0 || y >= height ? -1 : y * width + x;
}

/** Packs each patch, and gives the slime that's in none of them (`loose`, `looseFrom`: as World.slime and World.slimeFrom). */
export function packPatches(patches: number[][], slime: Uint8Array, slimeFrom: Uint8Array, width: number, height: number) {
  const loose = slime.slice();
  const looseFrom = slimeFrom.slice();
  // Each tile's place in its patch, counting from 1 (0: not come to yet, or in another patch).
  const place = new Int32Array(slime.length);
  const packed = patches.map((patch) => {
    // How many tiles earlier the one it grew from came (0: it isn't in the patch).
    const back = patch.map((i, n) => {
      const dir = slimeFrom[i];
      const from = dir ? neighbour(i, dir, width, height) : -1;
      const p = from < 0 ? 0 : place[from];
      place[i] = n + 1;
      return p ? n + 1 - p : 0;
    });
    // The k that makes it smallest.
    let k = 0;
    let least = Infinity;
    for (let t = 0; t <= 16; t++) {
      let bits = 0;
      for (const b of back) bits += bitsFor(b, t);
      if (bits >= least) continue;
      least = bits;
      k = t;
    }
    const out = new BitWriter();
    out.bits(patch.length, 20);
    out.bits(k, 5);
    patch.forEach((i, n) => {
      out.number(back[n], k);
      if (back[n]) out.bits(slimeFrom[i] - 1, 2);
      else {
        out.bits(slimeFrom[i], 3);
        out.bits(i, 20);
      }
    });
    for (const i of patch) place[i] = loose[i] = looseFrom[i] = 0;
    return PACKED + toBase64(out.finish());
  });
  return { patches: packed, loose, looseFrom };
}

/** Back from packPatches, for a map this size: the tiles in the order they grew, and each one's direction. Throws if it's damaged. */
export function unpackPatch(text: string, width: number, height: number): { tiles: number[]; from: number[] } {
  const read = new BitReader(atob(text.slice(PACKED.length)));
  const count = read.bits(20);
  const k = read.bits(5);
  const tiles: number[] = [];
  const from: number[] = [];
  for (let n = 0; n < count; n++) {
    const back = read.number(k);
    const dir = back ? read.bits(2) + 1 : read.bits(3);
    // (The other way from the one it grew from: directions 1-4 go round, so the opposite is 2 further.)
    const i = back ? neighbour(tiles[n - back] ?? NaN, ((dir + 1) % 4) + 1, width, height) : read.bits(20);
    if (!(i >= 0 && i < width * height) || dir > 4) throw new Error('Damaged slime patch');
    tiles.push(i);
    from.push(dir);
  }
  return { tiles, from };
}
