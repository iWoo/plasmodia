// The game's short sounds, as recipes (engine/synth.ts), picked on the preview page (previews/sounds/).
// A sound file in the manifest with the same name replaces one.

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

/** Two small, dry taps, like fitted tiles. */
const CERAMIC: Recipe = {
  voices: [
    [0, 640, 0.7],
    [0.085, 480, 1],
  ].flatMap(([at, freq, gain]): Voice[] => [
    { wave: 'sine', freq, at, attack: 0.002, decay: 0.1, gain, fm: { ratio: 1.47, depth: 0.7, decay: 0.05 } },
    { wave: 'noise', at, attack: 0.001, decay: 0.02, gain: gain * 0.4, band: { from: 3000, to: 1800, q: 1.2 } },
  ]),
  room: { mix: 0.14, seconds: 0.6 },
  loudness: 0.07,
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
 * While Telemetry is invested by holding: a tone at every 10% of the price, up to 90%, in semitones like
 * the notes above. They climb to the lowest note of sfx.orbiter, which follows at 100%. One soft
 * tone (sfx.invest, made at INVEST_BASE), played higher or lower.
 */
const INVEST_BASE = -15;
const INVEST_STEPS = [-24, -22, -20, -17, -15, -12, -10, -8, -5];
/** The pitch to play sfx.invest at for step 1 to 9 (10% to 90%). */
export const investPitch = (step: number) => 2 ** (((INVEST_STEPS[step - 1] ?? INVEST_BASE) - INVEST_BASE) / 12);

export const SOUNDS: Record<string, Recipe> = {
  'sfx.invest': tune(WARM, 0.4, [[INVEST_BASE, 0, 0.8, 0.4]]),
  'sfx.place': CERAMIC,
  'sfx.slot': CRYSTAL,
  'sfx.slime': SONAR,
  'sfx.upgrade': tune(SIGNAL, 0.85, [[0, 0, 0.8, 1], [4, 0.09, 0.8, 1], [7, 0.18, 0.8, 1], [12, 0.27, 1, 1.4]]),
  'sfx.research': tune(GLASS, 1, [[0, 0, 0.8, 1], [7, 0.17, 0.8, 1], [14, 0.34, 0.8, 1], [16, 0.55, 0.7, 1.6]]),
  'sfx.chip': tune(SIGNAL, 0.9, [[14, 0, 0.8, 0.7], [14, 0.08, 0.8, 0.7], [21, 0.16, 0.8, 1.3]]),
  'sfx.orbiter': tune(WARM, 1, [[-5, 0, 0.9, 2], [2, 0.1, 0.7, 2], [4, 0.45, 0.6, 1.9]]),
  'sfx.weather': tune(WARM, 1, [[-3, 0, 0.9, 1.2], [4, 0, 0.6, 1.2], [-3, 0.6, 0.9, 1.4], [4, 0.6, 0.6, 1.4]]),
};
