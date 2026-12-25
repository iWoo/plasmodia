// The game's short sounds, as recipes (engine/synth.ts), picked on the preview page (previews/sounds/).
// A sound file in the manifest with the same name replaces one.
//
// Not chosen yet, so silent: sfx.place (a building placed) and sfx.slot (a chip slot opened).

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

export const SOUNDS: Record<string, Recipe> = {
  'sfx.upgrade': tune(SIGNAL, 0.85, [[0, 0, 0.8, 1], [4, 0.09, 0.8, 1], [7, 0.18, 0.8, 1], [12, 0.27, 1, 1.4]]),
  'sfx.research': tune(GLASS, 1, [[0, 0, 0.8, 1], [7, 0.17, 0.8, 1], [14, 0.34, 0.8, 1], [16, 0.55, 0.7, 1.6]]),
  'sfx.chip': tune(SIGNAL, 0.9, [[14, 0, 0.8, 0.7], [14, 0.08, 0.8, 0.7], [21, 0.16, 0.8, 1.3]]),
  'sfx.orbiter': tune(WARM, 1, [[-5, 0, 0.9, 2], [2, 0.1, 0.7, 2], [4, 0.45, 0.6, 1.9]]),
  'sfx.weather': tune(WARM, 1, [[-3, 0, 0.9, 1.2], [4, 0, 0.6, 1.2], [-3, 0.6, 0.9, 1.4], [4, 0.6, 0.6, 1.4]]),
};
