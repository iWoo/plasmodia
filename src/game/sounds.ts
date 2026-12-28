// The game's short sounds, as recipes (engine/synth.ts), picked on the preview page (previews/sounds/).
// The numbers in tuned() are that page's sliders, as copied from it.
// A sound file in the manifest with the same name replaces one.

import { tuned } from '../engine/soundTune';
import type { Recipe, Voice } from '../engine/synth';

/** One note: semitones above the D above middle C, when (seconds), how loud, how long. */
type Note = [semitones: number, at: number, gain: number, length: number];
type Instrument = Omit<Recipe, 'voices'> & { play: (freq: number, at: number, gain: number, length: number) => Voice[] };

/** Clear, soft bells in a large room. */
const GLASS: Instrument = {
  play: (freq, at, gain, len) => [
    { wave: 'sine', freq, at, attack: 0.008, decay: 1.1 * len, gain, fm: { ratio: 2.01, depth: 0.9, decay: 0.35 }, pan: -0.15 },
    { wave: 'sine', freq: freq * 2.003, at, attack: 0.015, decay: 0.6 * len, gain: gain * 0.18, pan: 0.3 },
  ],
  room: { mix: 0.3, seconds: 2 },
};

/** Slow, rounded synth swells. */
const WARM: Instrument = {
  play: (freq, at, gain, len) => [
    { wave: 'sawtooth', freq: freq * 0.997, at, attack: 0.07 * len, decay: 0.9 * len, gain: gain * 0.5, lowpass: { from: 1300, to: 350 }, pan: -0.35 },
    { wave: 'sawtooth', freq: freq * 1.003, at, attack: 0.09 * len, decay: 0.9 * len, gain: gain * 0.5, lowpass: { from: 1100, to: 350 }, pan: 0.35 },
    { wave: 'sine', freq, at, attack: 0.05 * len, decay: 0.8 * len, gain: gain * 0.5 },
  ],
  room: { mix: 0.22, seconds: 1.6 },
};

/** Small, clean data tones with a distant echo. */
const SIGNAL: Instrument = {
  play: (freq, at, gain, len) => [
    { wave: 'sine', freq, at, attack: 0.012, hold: 0.035 * len, decay: 0.24 * len, gain },
    { wave: 'triangle', freq: freq * 2, at, attack: 0.015, decay: 0.12 * len, gain: gain * 0.12, lowpass: { from: 2400, to: 1200 } },
  ],
  echo: { time: 0.17, feedback: 0.42, mix: 0.3 },
  room: { mix: 0.14, seconds: 1.4 },
};

/** `level`: how loud, beside the other sounds (1 = the loudest). */
function tune({ play, echo, room }: Instrument, level: number, notes: Note[]): Recipe {
  return { voices: notes.flatMap(([n, at, gain, length]) => play(293.66 * 2 ** (n / 12), at, gain, length)), echo, room, loudness: 0.1 * level };
}

/** A tone that catches, repeats, and comes through. */
const STUTTER: Recipe = {
  voices: [
    ...[0, 0.045, 0.09, 0.15].map((at, i): Voice => ({
      wave: 'sine',
      freq: 740,
      at,
      attack: 0.003,
      hold: 0.016,
      decay: 0.018,
      gain: 0.5 + i * 0.08,
      fm: { ratio: 1.41, depth: 0.7 - i * 0.18, decay: 0.05 },
      pan: i % 2 ? 0.3 : -0.3,
    })),
    { wave: 'sine', freq: 740, at: 0.23, attack: 0.006, hold: 0.07, decay: 0.24, gain: 0.85 },
    { wave: 'noise', at: 0.13, attack: 0.001, decay: 0.02, gain: 0.35, band: { from: 3000, to: 2000, q: 2 } },
  ],
  room: { mix: 0.14, seconds: 0.9 },
  loudness: 0.1,
};

/** A scatter of tiny glints, left to right. */
const CRYSTAL: Recipe = {
  voices: [1175, 1480, 1319, 1760, 1976].map((freq, i) => ({
    wave: 'sine',
    freq,
    at: i * 0.07 + (i % 2) * 0.02,
    attack: 0.006,
    decay: 0.55,
    gain: 0.55 - i * 0.05,
    fm: { ratio: 2.76, depth: 0.35, decay: 0.12 },
    pan: -0.6 + i * 0.3,
  })),
  room: { mix: 0.35, seconds: 2.2 },
  loudness: 0.095,
};

/** One ping that sags, with a fading echo. */
const SONAR: Recipe = {
  voices: [
    { wave: 'sine', freq: 622, to: 554, glide: 0.5, at: 0, attack: 0.012, hold: 0.05, decay: 0.6, gain: 0.9 },
    { wave: 'sine', freq: 311, to: 277, glide: 0.5, at: 0, attack: 0.02, decay: 0.5, gain: 0.35 },
  ],
  echo: { time: 0.38, feedback: 0.4, mix: 0.35 },
  room: { mix: 0.25, seconds: 1.8 },
  loudness: 0.1,
};

/**
 * While Telemetry is invested by holding: a tone at every 10% of the price, up to 90%, in semitones below
 * sfx.orbiter's pitch. They climb, and sfx.orbiter, the same tone far higher, follows at 100%. One soft
 * tone (sfx.invest: Stutter catching, and barely coming through; made at INVEST_BASE), played higher or lower.
 */
const INVEST_BASE = -20;
const INVEST_STEPS = [-29, -27, -24, -22, -20, -17, -15, -12, -10];
/** The pitch to play sfx.invest at for step 1 to 9 (10% to 90%). */
export const investPitch = (step: number) => 2 ** (((INVEST_STEPS[step - 1] ?? INVEST_BASE) - INVEST_BASE) / 12);

const INVEST: Recipe = {
  voices: [
    { wave: 'sine', freq: 740, at: 0, attack: 0.003, hold: 0.016, decay: 0.018, gain: 0.5, fm: { ratio: 1.41, depth: 0.7, decay: 0.05 }, pan: -0.3 },
    { wave: 'sine', freq: 740, at: 0.045, attack: 0.003, hold: 0.016, decay: 0.018, gain: 0.6, fm: { ratio: 1.41, depth: 0.5, decay: 0.05 }, pan: 0.3 },
    { wave: 'sine', freq: 740, at: 0.1, attack: 0.006, hold: 0.02, decay: 0.12, gain: 0.7 },
  ],
  room: { mix: 0.14, seconds: 0.9 },
  loudness: 0.035,
};

/** A small, rounded tone with a trace behind it (Ping on the preview page). */
const PING: Recipe = {
  voices: [
    { wave: 'sine', freq: 880, at: 0, attack: 0.006, hold: 0.045, decay: 0.12, gain: 0.9 },
    { wave: 'sine', freq: 1764, at: 0, attack: 0.006, decay: 0.06, gain: 0.12, pan: 0.2 },
  ],
  echo: { time: 0.12, feedback: 0.3, mix: 0.18 },
  room: { mix: 0.1, seconds: 0.7 },
  loudness: 0.07,
};

/** A telephone dial running back: seven even ticks and a stop. */
const DIAL: Recipe = {
  voices: [
    ...[0, 1, 2, 3, 4, 5, 6, 7].flatMap((i): Voice[] => {
      const last = i === 7;
      const at = last ? 0.5 : i * 0.066;
      const gain = last ? 1 : 0.7;
      return [
        { wave: 'noise', at, attack: 0.0008, decay: last ? 0.03 : 0.012, gain, band: { from: last ? 1400 : 2000, to: 1200, q: 1.8 } },
        { wave: 'triangle', freq: last ? 340 : 560, at, attack: 0.001, decay: last ? 0.07 : 0.025, gain: gain * 0.6 },
      ];
    }),
    { wave: 'noise', at: 0, attack: 0.02, hold: 0.43, decay: 0.04, gain: 0.16, band: { from: 1000, to: 1200, q: 2 }, throb: { rate: 30, depth: 0.8 } },
  ],
  speaker: { drive: 1.3, high: 3000 },
  room: { mix: 0.06, seconds: 0.35 },
  loudness: 0.045,
};

/** A small buzzer soldered to a circuit board: two short buzzes (Board buzzer on the preview page). */
const BUZZER: Recipe = {
  voices: [[0, 0.07], [0.15, 0.13]].flatMap(([at, hold]): Voice[] => [
    { wave: 'square', freq: 392, to: 410, glide: 0.02, at, attack: 0.004, hold, decay: 0.018, gain: 0.5, throb: { rate: 98, depth: 0.45 }, wobble: [{ rate: 31, cents: 16 }] },
    { wave: 'square', freq: 397, at, attack: 0.004, hold, decay: 0.018, gain: 0.25 },
  ]),
  speaker: { drive: 1.6, low: 480, high: 2600, ring: 1700, ringGain: 7 },
  room: { mix: 0.05, seconds: 0.3 },
  loudness: 0.07,
};

/** A radio tuned across a station: a whistle dives, passes and climbs away (Dial sweep on the preview page). */
const SWEEP: Recipe = {
  voices: [
    { wave: 'sine', freq: 1900, to: 230, glide: 0.42, at: 0, attack: 0.05, hold: 0.32, decay: 0.08, gain: 0.55, wobble: [{ rate: 6, cents: 18 }] },
    { wave: 'sine', freq: 240, to: 1500, glide: 0.4, at: 0.46, attack: 0.05, hold: 0.2, decay: 0.25, gain: 0.5, wobble: [{ rate: 6, cents: 18 }] },
    { wave: 'noise', at: 0, attack: 0.08, hold: 0.6, decay: 0.3, gain: 0.35, band: { from: 1700, to: 1300, q: 0.8 }, throb: { rate: 11, depth: 0.4 } },
  ],
  speaker: { drive: 1.5, low: 320, high: 2800 },
  room: { mix: 0.05, seconds: 0.4 },
  loudness: 0.07,
};

/** A heavy metal switch: the spring loads, then snaps over (Toggle on the preview page). */
const TOGGLE: Recipe = {
  voices: [
    { wave: 'noise', at: 0, attack: 0.001, decay: 0.012, gain: 0.25, band: { from: 2400, to: 1800, q: 2 } },
    { wave: 'noise', at: 0.055, attack: 0.0008, decay: 0.02, gain: 1, band: { from: 2100, to: 1300, q: 1.1 } },
    ...[[1310, 0.05, 0.3], [2170, 0.035, 0.2], [430, 0.06, 0.6]].map(([freq, decay, gain]): Voice => ({ wave: 'sine', freq, at: 0.055, attack: 0.001, decay, gain })),
  ],
  speaker: { drive: 1.3, high: 4200, ring: 1500, ringGain: 3 },
  room: { mix: 0.08, seconds: 0.35 },
  loudness: 0.045,
};

/** The welcome screen's and the startup log's moments: which sound, and how loud (picked on previews/welcome-rings/ and previews/boot-console/). */
export type Signal = 'false' | 'empty' | 'found' | 'press' | 'white' | 'link' | 'line' | 'check' | 'number' | 'welcome';
export const SIGNALS: Record<Signal, { sound: string; volume: number }> = {
  // (The search: a wrong signal, nothing there, and the right one.)
  false: { sound: 'sfx.buzzer', volume: 0.6 },
  empty: { sound: 'sfx.buzzer', volume: 0.24 },
  found: { sound: 'sfx.sweep', volume: 0.6 },
  press: { sound: 'sfx.toggle', volume: 0.7 },
  white: { sound: 'sfx.ping.plain', volume: 0.4 },
  link: { sound: 'sfx.sweep', volume: 0.5 },
  line: { sound: 'sfx.toggle', volume: 0.05 },
  // (A check that passes, or a percentage that's done counting; and a number of the statistics coming clear.)
  check: { sound: 'sfx.ping', volume: 0.05 },
  number: { sound: 'sfx.ping.plain', volume: 0.05 },
  // (Stutter is quieter here than after an orbiter upgrade, as on the preview page.)
  welcome: { sound: 'sfx.orbiter', volume: 0.1 * 0.7 },
};

// ---------- The Cortex (picked on previews/chip-rack/; how loud: CONFIG.ui.cortex.volume) ----------

/** A dry click: a very short burst of noise. */
const click = (at: number, gain: number, from: number, to: number, decay: number): Voice => ({ wave: 'noise', at, attack: 0.0008, decay, gain, band: { from, to, q: 1.6 } });
const tone = (at: number, gain: number, freq: number, decay: number, more: Partial<Voice> = {}): Voice => ({ wave: 'sine', at, attack: 0.002, decay, gain, freq, ...more });

export type CortexSound = 'turn' | 'snap' | 'fit' | 'remove';
const CORTEX: Record<`sfx.cortex.${CortexSound}`, Recipe> = {
  /** Glass bead: a side going past. */
  'sfx.cortex.turn': { voices: [tone(0, 0.8, 1568, 0.09), tone(0, 0.2, 3140, 0.04)], room: { mix: 0.12, seconds: 0.5 }, loudness: 0.056 },
  /** Clunk and latch: snapping into place. */
  'sfx.cortex.snap': { voices: [tone(0, 1, 260, 0.2, { to: 110, glide: 0.12 }), click(0, 0.9, 1100, 800, 0.05), click(0.055, 0.6, 3200, 2600, 0.03)], room: { mix: 0.08, seconds: 0.5 }, loudness: 0.16 },
  /** Synapse: fitting a chip. */
  'sfx.cortex.fit': {
    voices: [click(0, 0.5, 2200, 1500, 0.02), tone(0.02, 0.7, 587, 0.22, { to: 880, glide: 0.07 }), tone(0.08, 0.5, 1175, 0.35, { pan: 0.3 }), tone(0.12, 0.25, 1760, 0.4, { pan: -0.3 })],
    echo: { time: 0.13, feedback: 0.35, mix: 0.22 },
    room: { mix: 0.16, seconds: 1 },
    loudness: 0.128,
  },
  /** Synapse, fading: taking one out. */
  'sfx.cortex.remove': {
    voices: [click(0, 0.4, 2000, 1500, 0.02), tone(0.01, 0.7, 880, 0.26, { to: 440, glide: 0.14 }), tone(0.1, 0.35, 587, 0.3, { to: 392, glide: 0.12, pan: -0.3 })],
    echo: { time: 0.13, feedback: 0.3, mix: 0.2 },
    room: { mix: 0.16, seconds: 0.9 },
    loudness: 0.112,
  },
};

/** Vent and clunk: between the orbiter's rooms. A vent lets out its air, and a heavy airlock door settles into place as the move ends. */
const DOOR: Recipe = {
  voices: [
    { wave: 'noise', at: 0, attack: 0.07, hold: 0.06, decay: 0.3, gain: 0.95, band: { from: 1500, to: 520, q: 0.7 } },
    { wave: 'noise', at: 0.02, attack: 0.1, decay: 0.3, gain: 0.45, band: { from: 480, to: 300, q: 0.8 }, pan: 0.2 },
    // (The low thump, and a higher one that small speakers can play too.)
    tone(0.34, 1, 105, 0.3, { to: 46, glide: 0.1 }),
    tone(0.34, 0.55, 190, 0.14, { to: 92, glide: 0.07 }),
    { wave: 'noise', at: 0.34, attack: 0.001, decay: 0.05, gain: 0.45, band: { from: 420, to: 240, q: 1 } },
    tone(0.43, 0.3, 82, 0.14, { to: 52, glide: 0.06 }),
  ],
  room: { mix: 0.18, seconds: 1.1 },
  loudness: 0.12,
};

const LOOP = 16;
const hum = (gain: number, freq: number, more: Partial<Voice> = {}): Voice => ({ wave: 'sine', freq, at: 0, attack: 2, hold: LOOP - 2, decay: 4, gain, ...more });
/** Thinking: the Cortex's background. A low hum and air, with small, far tones here and there. */
export const CORTEX_LOOP: Recipe = {
  voices: [
    hum(0.4, 110),
    hum(0.2, 220, { throb: { rate: 0.125, depth: 0.8 } }),
    // (Two noises half a loop apart, so one covers the other's join.)
    ...[0, LOOP / 2].map((at): Voice => ({ wave: 'noise', at, attack: 3, hold: LOOP / 2 - 3, decay: 6, gain: 0.35, band: { from: 300, to: 300, q: 0.8 }, pan: at ? -0.4 : 0.4 })),
    ...[[0.9, 1175, -0.6], [1.1, 1568, -0.4], [3.7, 880, 0.5], [6.2, 1319, 0.1], [6.35, 1760, 0.3], [6.5, 1175, 0.5], [9.4, 784, -0.5], [12.1, 1568, 0.6], [12.3, 1047, 0.4], [14.2, 1319, -0.2]].map(([at, freq, pan]) => tone(at, 0.13, freq, 0.5, { attack: 0.01, pan })),
  ],
  echo: { time: 0.31, feedback: 0.45, mix: 0.4 },
  room: { mix: 0.2, seconds: 2 },
  loudness: 0.07,
  loop: LOOP,
};

// (Made one after another, in this order: the welcome screen's first.)
export const SOUNDS: Record<string, Recipe> = {
  'sfx.buzzer': tuned(BUZZER, { pitch: 24, length: 1.1, soften: 20, bright: 0.3, noise: 0, reverb: 0.6, volume: 0.75 }),
  'sfx.sweep': tuned(SWEEP, { pitch: 24, length: 2, noise: 0, throb: 1, throbRate: 76, room: 0 }),
  'sfx.toggle': tuned(TOGGLE, { pitch: -5, length: 0.6, bright: 0.3, noise: 0 }),
  'sfx.ping.plain': PING,
  'sfx.chip': tuned(tune(SIGNAL, 0.9, [[14, 0, 0.8, 0.7], [14, 0.08, 0.8, 0.7], [21, 0.16, 0.8, 1.3]]), { length: 1.9, volume: 0.55 }),
  'sfx.dial': tuned(DIAL, { pitch: 24, length: 3, soften: 10, noise: 0, reverb: 0.3, reverbLength: 3 }),
  'sfx.ping': tuned(PING, { pitch: 24, length: 1.35, bright: 0.3, rough: 2.5, reverb: 0.3, volume: 2 }),
  'sfx.orbiter': tuned(STUTTER, { pitch: 24, soften: 5, bright: 1.35, noise: 0, volume: 0.65 }),
  'sfx.invest': tuned(INVEST, { pitch: 24 + INVEST_BASE, soften: 5, bright: 1.35 }),
  'sfx.place': tuned(tune(SIGNAL, 0.7, [[7, 0, 0.8, 1], [0, 0.075, 1, 1]]), { pitch: -9, length: 0.6, volume: 2 }),
  'sfx.slot': tuned(CRYSTAL, { pitch: -13, length: 2, bright: 0.95, noise: 0, room: 0.95 }),
  'sfx.slime': tuned(SONAR, { pitch: -14, length: 1.45, bright: 3, throb: 1, throbRate: 10, room: 0.35 }),
  'sfx.upgrade': tuned(tune(SIGNAL, 0.85, [[0, 0, 0.8, 1], [4, 0.09, 0.8, 1], [7, 0.18, 0.8, 1], [12, 0.27, 1, 1.4]]), { pitch: 23, length: 0.3, bright: 0.95, noise: 0.95, room: 1.7, volume: 0.55 }),
  'sfx.research': tuned(tune(GLASS, 1, [[0, 0, 0.8, 1], [7, 0.17, 0.8, 1], [14, 0.34, 0.8, 1], [16, 0.55, 0.7, 1.6]]), { pitch: -7, length: 1.3, soften: 120, bright: 2.35, noise: 0, room: 0, volume: 0.6 }),
  'sfx.weather': tuned(tune(WARM, 1, [[-3, 0, 0.9, 1.2], [4, 0, 0.6, 1.2], [-3, 0.6, 0.9, 1.4], [4, 0.6, 0.6, 1.4]]), { pitch: 24, length: 0.3, soften: 120, bright: 0.3, rough: 1.75, throb: 1, volume: 0.5 }),
  'sfx.door': DOOR,
  ...CORTEX,
};
