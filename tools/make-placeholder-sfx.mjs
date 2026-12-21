// Generates simple placeholder sounds in public/assets/sfx/. Never overwrites unless run with --force.
import { writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT_DIR = fileURLToPath(new URL('../public/assets/sfx/', import.meta.url));
const FORCE = process.argv.includes('--force');
const RATE = 44100;

// ---------- Tiny WAV writer (16-bit mono) ----------
function encodeWav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), i * 2));
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // fmt chunk size
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28); // bytes per second
  header.writeUInt16LE(2, 32); // bytes per sample
  header.writeUInt16LE(16, 34); // bits per sample
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

// ---------- Synth building blocks ----------

// Deterministic random numbers, so the sounds are the same every run.
function rng(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const wave = {
  sine: (p) => Math.sin(p * 2 * Math.PI),
  square: (p) => ((p % 1) < 0.5 ? 1 : -1),
  pulse: (p) => ((p % 1) < 0.25 ? 1 : -1),
  saw: (p) => 2 * (p % 1) - 1,
  triangle: (p) => 1 - 4 * Math.abs((p % 1) - 0.5),
};

/** An oscillator whose frequency can change over time: call it once per sample. */
function oscillator(type) {
  let phase = 0;
  return (freq) => {
    phase += freq / RATE;
    return wave[type](phase);
  };
}

/** One-pole low-pass filter (smooths out highs): call once per sample. */
function lowpass() {
  let y = 0;
  return (x, cutoff) => {
    y += (1 - Math.exp((-2 * Math.PI * cutoff) / RATE)) * (x - y);
    return y;
  };
}


/** Make a sound: `fn(t, k)` gives each sample (t = seconds, k = progress 0-1). */
function save(file, seconds, fn) {
  const path = join(OUT_DIR, file);
  if (existsSync(path) && !FORCE) return console.log(`kept    ${file}`);
  const n = Math.round(seconds * RATE);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, encodeWav(Array.from({ length: n }, (_, i) => fn(i / RATE, i / n))));
  console.log(`created ${file}`);
}

// Picking up a coin: two quick rising notes.
const osc = oscillator('square');
save('coin.wav', 0.25, (t, k) => osc(t < 0.07 ? 988 : 1319) * 0.3 * (1 - k));
