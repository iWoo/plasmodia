// Packs data small, as text, for saves (browser storage only takes text, and not much of it).
// packRuns: maps where neighbouring tiles are mostly alike. BitWriter/BitReader: many small numbers.
// textId: a check code, to tell whether a text is damaged. Nothing here knows about any one game.

/** Bytes -> base64 text. */
export function toBase64(bytes: Uint8Array | number[]): string {
  let text = '';
  for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text);
}

/** A short id worked out from a text (a stored one's, or an exported file's): the same text always has the same one, and a damaged one doesn't match. */
export function textId(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x1234567;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x5bd1e995) ^ (b >>> 15);
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

/** What packed runs start with (never found in base64), to tell them from other packings. */
const RUNS = 'R:';
/** The same, in an older way (each run was at most 16): still read. */
const SHORT_RUNS = 'r:';
/**
 * One small number (0 to 15) per tile -> text: neighbouring tiles are mostly the same, so each
 * run alike is one byte: the number, and how many (1 to 15). For 16 or more, that part is 15, and
 * the rest of the count follows, 7 bits a byte (lowest first; the top bit: there's more).
 */
export function packRuns(tiles: Uint8Array): string {
  const out: number[] = [];
  for (let i = 0; i < tiles.length; ) {
    let n = 1;
    while (i + n < tiles.length && tiles[i + n] === tiles[i]) n++;
    out.push((tiles[i] << 4) | (Math.min(n, 16) - 1));
    if (n >= 16) {
      let rest = n - 16;
      for (; rest > 127; rest >>= 7) out.push((rest & 127) | 128);
      out.push(rest);
    }
    i += n;
  }
  return RUNS + toBase64(out);
}

/** Is this text from packRuns? */
export const isRuns = (text: string) => text.startsWith(RUNS) || text.startsWith(SHORT_RUNS);

/** Back from packRuns. Null if it's damaged. */
export function unpackRuns(text: string, count: number): Uint8Array | null {
  const long = text.startsWith(RUNS);
  const runs = atob(text.slice(RUNS.length));
  const tiles = new Uint8Array(count);
  let at = 0;
  for (let k = 0; k < runs.length; k++) {
    const b = runs.charCodeAt(k);
    let n = (b & 15) + 1;
    if (long && n === 16) {
      let more = 128;
      for (let shift = 0; more & 128; shift += 7) {
        if (++k >= runs.length || shift > 21) return null;
        more = runs.charCodeAt(k);
        n += (more & 127) << shift;
      }
    }
    if (at + n > count) return null;
    tiles.fill(b >> 4, at, at + n);
    at += n;
  }
  return at === count ? tiles : null;
}

/** Bits a number takes (BitWriter.number). */
export const bitsFor = (n: number, k: number) => 2 * (31 - Math.clz32(n + (1 << k))) + 1 - k;

export class BitWriter {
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

export class BitReader {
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
      if (Number.isNaN(byte)) throw new Error('Damaged data');
      v = (v << 1) | ((byte >> (7 - (this.at & 7))) & 1);
      this.at++;
    }
    return v;
  }
  number(k: number) {
    let size = k;
    while (!this.bits(1)) if (++size > 20) throw new Error('Damaged data');
    return ((1 << size) | this.bits(size)) - (1 << k);
  }
}
