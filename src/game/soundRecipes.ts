// The game's sounds as recipes (engine/synth.ts): five versions of each, to choose from on the sound
// preview page (http://localhost:5173/sounds.html). The game doesn't play them yet.
//
// Each version has its own instrument, so one version of everything sounds like one family. All notes
// come from one scale, counted in semitones from the D above low C on a piano's middle octave. Nothing
// relies on notes below about 200 Hz: phone speakers can't play them.

import type { Recipe, Voice } from '../engine/synth';

/** A note: semitones from D, when (seconds), how strong (0 to 1), how long it rings (times the usual). */
type Note = [semitones: number, at: number, gain?: number, length?: number];

const pitch = (semitones: number) => 293.66 * 2 ** (semitones / 12);

interface Instrument {
  name: string;
  about: string;
  play: (freq: number, at: number, gain: number, length: number) => Voice[];
  echo?: Recipe['echo'];
  room: Recipe['room'];
}

export const FAMILIES: Instrument[] = [
  {
    name: 'Glass',
    about: 'Clear, soft bells in a large room',
    play: (f, at, gain, len) => [
      { wave: 'sine', freq: f, at, attack: 0.008, decay: 1.1 * len, gain, fm: { ratio: 2.01, depth: 0.9, decay: 0.35 }, pan: -0.15 },
      { wave: 'sine', freq: f * 2.003, at, attack: 0.015, decay: 0.6 * len, gain: gain * 0.18, pan: 0.3 },
    ],
    room: { mix: 0.3, seconds: 2 },
  },
  {
    name: 'Warm',
    about: 'Slow, rounded synth swells',
    play: (f, at, gain, len) => [
      { wave: 'sawtooth', freq: f * 0.997, at, attack: 0.07 * len, decay: 0.9 * len, gain: gain * 0.5, lowpass: { from: 1300, to: 350 }, pan: -0.35 },
      { wave: 'sawtooth', freq: f * 1.003, at, attack: 0.09 * len, decay: 0.9 * len, gain: gain * 0.5, lowpass: { from: 1100, to: 350 }, pan: 0.35 },
      { wave: 'sine', freq: f, at, attack: 0.05 * len, decay: 0.8 * len, gain: gain * 0.5 },
    ],
    room: { mix: 0.22, seconds: 1.6 },
  },
  {
    name: 'Pulse',
    about: 'Low, muted taps, like machinery behind a hull',
    play: (f, at, gain, len) => [
      { wave: 'triangle', freq: f * 1.35, to: f, glide: 0.035, at, attack: 0.004, decay: 0.42 * len, gain, lowpass: { from: 1800, to: 400 } },
      { wave: 'sine', freq: f / 2, at, attack: 0.006, decay: 0.3 * len, gain: gain * 0.5 },
      { wave: 'noise', at, attack: 0.002, decay: 0.05, gain: gain * 0.35, band: { from: 1500, to: 700, q: 1.2 } },
    ],
    echo: { time: 0.19, feedback: 0.25, mix: 0.16 },
    room: { mix: 0.16, seconds: 1 },
  },
  {
    name: 'Air',
    about: 'Breath and pressure, with a faint tone inside',
    play: (f, at, gain, len) => [
      { wave: 'noise', at, attack: 0.06 * len, decay: 0.6 * len, gain: gain * 2.2, band: { from: f * 1.6, to: f * 2.4, q: 7 }, pan: -0.25 },
      { wave: 'noise', at: at + 0.02, attack: 0.08 * len, decay: 0.7 * len, gain: gain * 1.6, band: { from: f * 3, to: f * 2, q: 9 }, pan: 0.25 },
      { wave: 'sine', freq: f, at, attack: 0.05 * len, decay: 0.75 * len, gain: gain * 0.55 },
    ],
    room: { mix: 0.3, seconds: 1.8 },
  },
  {
    name: 'Signal',
    about: 'Small, clean data tones with a distant echo',
    play: (f, at, gain, len) => [
      { wave: 'sine', freq: f, at, attack: 0.012, hold: 0.035 * len, decay: 0.24 * len, gain },
      { wave: 'triangle', freq: f * 2, at, attack: 0.015, decay: 0.12 * len, gain: gain * 0.12, lowpass: { from: 2400, to: 1200 } },
    ],
    echo: { time: 0.17, feedback: 0.42, mix: 0.3 },
    room: { mix: 0.14, seconds: 1.4 },
  },
];

export interface SoundEvent {
  id: string;
  name: string;
  when: string;
  /** Its loudness against the others (1 = a notification's). */
  level: number;
  /** Its tune in each family's version, in the order of FAMILIES. */
  tunes: Note[][];
}

export const SOUND_EVENTS: SoundEvent[] = [
  {
    id: 'place', name: 'Building placed', when: 'Each time you put a building down. Heard most often, so it is the shortest and quietest.', level: 0.7,
    tunes: [
      [[0, 0, 1, 0.45], [7, 0.06, 0.4, 0.4]],
      [[-5, 0, 1, 0.4], [2, 0, 0.6, 0.4]],
      [[-5, 0, 1, 0.8]],
      [[0, 0, 1, 0.4]],
      [[7, 0, 0.8], [0, 0.075, 1]],
    ],
  },
  {
    id: 'upgrade', name: 'Building upgraded', when: 'When an upgrade is bought: a small step up.', level: 0.85,
    tunes: [
      [[0, 0, 0.8, 0.6], [7, 0.1, 0.8, 0.7], [14, 0.21, 0.7, 0.9]],
      [[-5, 0, 0.9, 0.6], [2, 0.13, 0.9, 0.7], [9, 0.26, 0.8, 0.9]],
      [[0, 0], [5, 0.12], [12, 0.24, 0.9, 1.3]],
      [[0, 0, 0.9, 0.5], [7, 0.17, 1, 0.8]],
      [[0, 0, 0.8], [4, 0.09, 0.8], [7, 0.18, 0.8], [12, 0.27, 1, 1.4]],
    ],
  },
  {
    id: 'research', name: 'Research complete', when: 'A technology is finished: the longest and most rewarding.', level: 1,
    tunes: [
      [[0, 0, 0.8], [7, 0.17, 0.8], [14, 0.34, 0.8], [16, 0.55, 0.7, 1.6]],
      [[-5, 0, 0.8, 1.5], [2, 0.1, 0.8, 1.6], [9, 0.2, 0.7, 1.7], [14, 0.32, 0.6, 1.8]],
      [[0, 0], [7, 0.17], [14, 0.34], [19, 0.51, 0.8, 2]],
      [[0, 0, 0.8, 1.2], [7, 0.15, 0.8, 1.4], [16, 0.3, 0.7, 1.7]],
      [[12, 0, 0.8], [7, 0.12, 0.8], [14, 0.24, 0.8], [19, 0.42, 0.9, 2.2], [16, 0.42, 0.5, 2.2]],
    ],
  },
  {
    id: 'chip', name: 'Chip finished', when: 'The lab has made a chip: small and precise.', level: 0.9,
    tunes: [
      [[12, 0, 0.8, 0.5], [19, 0.09, 0.8, 0.8]],
      [[7, 0, 0.9, 0.5], [12, 0.12, 0.9, 0.8]],
      [[7, 0, 0.8, 0.7], [7, 0.1, 0.8, 0.7], [14, 0.2, 1, 1.2]],
      [[12, 0, 0.9, 0.4], [19, 0.12, 0.8, 0.7]],
      [[14, 0, 0.8, 0.7], [14, 0.08, 0.8, 0.7], [21, 0.16, 0.8, 1.3]],
    ],
  },
  {
    id: 'slot', name: 'Chip slot unlocked', when: 'A new chip slot opens: something unfolding.', level: 0.95,
    tunes: [
      [[0, 0, 0.8, 0.7], [12, 0.2, 0.7, 1.2], [19, 0.22, 0.5, 1.3]],
      [[-5, 0, 0.9, 0.7], [7, 0.24, 0.8, 1.3], [12, 0.26, 0.6, 1.3]],
      [[0, 0, 0.9], [12, 0.2, 0.9, 1.6], [7, 0.2, 0.6, 1.6]],
      [[-5, 0, 0.8, 0.7], [7, 0.2, 0.9, 1.2], [14, 0.32, 0.6, 1.2]],
      [[7, 0, 0.8], [12, 0.15, 0.8, 1.6], [19, 0.15, 0.6, 1.6]],
    ],
  },
  {
    id: 'orbiter', name: 'Orbiter upgraded', when: 'A permanent upgrade in far orbit: lower and wider, for something big and far away.', level: 1,
    tunes: [
      [[-5, 0, 0.9, 1.6], [2, 0.05, 0.7, 1.6], [9, 0.4, 0.6, 1.7]],
      [[-5, 0, 0.9, 2], [2, 0.1, 0.7, 2], [4, 0.45, 0.6, 1.9]],
      [[-5, 0, 1, 1.8], [2, 0.26, 0.8, 1.8], [-5, 0.52, 0.7, 2.2]],
      [[-5, 0, 1, 2], [2, 0.25, 0.8, 2]],
      [[-5, 0, 0.9, 1.8], [2, 0.22, 0.9, 1.8], [9, 0.44, 0.7, 2.4]],
    ],
  },
  {
    id: 'slime', name: 'Slime warning', when: 'Slime is growing near a building: a falling, slightly uneasy pair. Noticeable, not an alarm.', level: 1,
    tunes: [
      [[8, 0, 0.9, 0.7], [3, 0.24, 0.9, 1.1]],
      [[3, 0, 0.9, 0.9], [2, 0.34, 0.9, 1.3]],
      [[3, 0, 1, 1.1], [3, 0.19, 0.8, 1.1], [0, 0.38, 1, 1.7]],
      [[8, 0, 0.9, 0.7], [2, 0.28, 1, 1.2]],
      [[8, 0, 0.9], [3, 0.14, 0.9, 1.3], [8, 0.46, 0.7], [3, 0.6, 0.7, 1.5]],
    ],
  },
  {
    id: 'weather', name: 'Weather warning', when: 'A heatwave or cold snap is on its way: two slow, level calls.', level: 1,
    tunes: [
      [[2, 0, 0.9, 0.9], [9, 0.02, 0.4, 0.9], [2, 0.42, 0.8, 1.3], [9, 0.44, 0.4, 1.3]],
      [[-3, 0, 0.9, 1.2], [4, 0, 0.6, 1.2], [-3, 0.6, 0.9, 1.4], [4, 0.6, 0.6, 1.4]],
      [[-3, 0, 1, 1.4], [2, 0.22, 0.8, 1.4], [-3, 0.6, 0.9, 1.6]],
      [[-3, 0, 1, 1.5], [2, 0.5, 1, 1.9]],
      [[2, 0, 0.9, 1.8], [2, 0.32, 0.9, 1.8], [9, 0.64, 0.7, 2]],
    ],
  },
];

/** The recipe of an event's version (0 to 4: FAMILIES). */
export function recipeOf(event: SoundEvent, version: number): Recipe {
  const { play, echo, room } = FAMILIES[version];
  return { voices: event.tunes[version].flatMap(([n, at, gain = 1, length = 1]) => play(pitch(n), at, gain, length)), echo, room, loudness: 0.1 * event.level };
}
