// The end of the modem's handshake: the same notes from the left and, a little later, from the right, until there's no
// "later" and both are one. Each style is a recipe for one note, so the Sounds page's sliders work on it as they do there.
import { render } from '../sounds/synth.js';
import { real, tuned } from '../sounds/tune.js';

/** The notes both sides send, in Hz. */
export const PATTERN = [900, 600, 1200, 900, 1350, 600];
/** As loud as this on average, at its loudest moment (before the modem's own volume). */
const LOUD = 0.2;

/** `pace`: seconds between notes. `lag`: how late the right side starts out. `apart`: how far each side is out of tune at first (100 = a semitone). */
export const ENDINGS = {
  twin: { name: 'closing the delay', about: 'Plain, round notes', pace: 0.19, lag: 0.15, apart: 0, note: (f) => ({
    voices: [{ wave: 'sine', freq: f, at: 0, attack: 0.012, hold: 0.045, decay: 0.09, gain: 1 }],
    room: { mix: 0.05, seconds: 0.4 },
  }) },
  glass: { name: 'glass threads', about: 'Thin, bright chimes that ring into each other', pace: 0.21, lag: 0.17, apart: 12, note: (f) => ({
    voices: [
      { wave: 'sine', freq: f, at: 0, attack: 0.003, decay: 0.42, gain: 0.8, fm: { ratio: 3.53, depth: 0.5, decay: 0.12 } },
      { wave: 'sine', freq: f * 2.76, at: 0, attack: 0.002, decay: 0.2, gain: 0.16 },
      { wave: 'noise', at: 0, attack: 0.001, decay: 0.012, gain: 0.12, band: { from: 5200, to: 3600, q: 2 } },
    ],
    reverb: { kind: 'plate', mix: 0.3, seconds: 1.2 },
  }) },
  packets: { name: 'data packets', about: 'Quick, dry bursts, like a clean digital link', pace: 0.17, lag: 0.13, apart: 0, note: (f) => ({
    voices: [0, 0.028, 0.056].flatMap((at, i) => [
      { wave: 'triangle', freq: f * [1, 1.5, 1][i], at, attack: 0.002, hold: 0.008, decay: 0.022, gain: [0.7, 0.5, 0.9][i] },
      { wave: 'noise', at, attack: 0.001, decay: 0.009, gain: 0.45, band: { from: 3400, to: 2400, q: 1.6 } },
    ]),
    room: { mix: 0.08, seconds: 0.3 },
  }) },
  tide: { name: 'warm tide', about: 'Soft, low swells that drift into tune', pace: 0.3, lag: 0.24, apart: 35, note: (f) => ({
    voices: [
      { wave: 'triangle', freq: f / 2, at: 0, attack: 0.11, hold: 0.09, decay: 0.38, gain: 0.8, lowpass: { from: 1500, to: 800 } },
      { wave: 'sine', freq: f * 0.75, at: 0.02, attack: 0.13, hold: 0.06, decay: 0.34, gain: 0.4 },
      { wave: 'noise', at: 0, attack: 0.12, hold: 0.05, decay: 0.3, gain: 0.1, band: { from: 700, to: 1100, q: 1.2 } },
    ],
    reverb: { kind: 'hall', mix: 0.3, seconds: 1.6 },
  }) },
  voice: { name: 'distant voice', about: 'Half-heard syllables, as if someone answers', pace: 0.24, lag: 0.19, apart: 18, note: (f) => ({
    // (A buzz through two moving bands is how a mouth makes a vowel: here "oo" to "ah".)
    voices: [
      { wave: 'sawtooth', freq: f / 4, to: f / 4.3, glide: 0.2, at: 0, attack: 0.03, hold: 0.07, decay: 0.16, gain: 1, band: { from: 430, to: 780, q: 4 }, wobble: [{ rate: 5.5, cents: 14 }] },
      { wave: 'sawtooth', freq: f / 4, to: f / 4.3, glide: 0.2, at: 0, attack: 0.04, hold: 0.06, decay: 0.14, gain: 0.7, band: { from: 1000, to: 1350, q: 6 }, wobble: [{ rate: 5.5, cents: 14 }] },
      { wave: 'noise', at: 0, attack: 0.01, decay: 0.05, gain: 0.12, band: { from: 2600, to: 1900, q: 1.5 } },
    ],
    speaker: { drive: 1.2, low: 260, high: 3600, ring: 1200, ringGain: 2 }, reverb: { kind: 'hall', mix: 0.25, seconds: 1.3 },
  }) },
};

const made = new Map();
/** An ending with its slider changes, worked out as sounds: one for each of its notes. Kept, for the next time. */
export function prepare(id, changes = {}) {
  const c = real(changes);
  const key = `${id} ${JSON.stringify(Object.entries(c).sort())}`;
  if (!made.has(key)) {
    // (Only the last few: a slider being dragged passes through many.)
    if (made.size > 16) made.delete(made.keys().next().value);
    const { pace, lag, apart, note } = ENDINGS[id];
    const long = c.length ?? 1;
    made.set(key, Promise.all([...new Set(PATTERN)].map(async (f) => [f, await render(tuned({ ...note(f), loudness: LOUD }, c))])).then((notes) => ({
      notes: new Map(notes),
      pace: Math.max(0.07, pace * long),
      lag: Math.min(0.4, lag * long),
      apart,
      // The calm tone it ends on follows its pitch and volume.
      up: 2 ** ((c.pitch ?? 0) / 12),
      volume: c.volume ?? 1,
    })));
  }
  return made.get(key);
}
