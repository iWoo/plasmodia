// The game's sounds as recipes (synth.js), to choose from on the sound preview page: five versions of each
// (FAMILIES), and for the sounds where none of those fitted, newer ones (MORE). `chosen`: the version in the
// game, as event:version. Nothing is thrown away: unused ones can be picked for any sound on the page,
// and a new sound only needs a new entry in SOUND_EVENTS (its own versions can go in MORE).
//
// Each version has its own instrument, so one version of everything sounds like one family. All notes
// come from one scale, counted in semitones from the D above low C on a piano's middle octave. Nothing
// relies on notes below about 200 Hz: phone speakers can't play them.
const pitch = (semitones) => 293.66 * 2 ** (semitones / 12);
export const FAMILIES = [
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
export const SOUND_EVENTS = [
  {
    id: 'place', chosen: 'place:9', name: 'Building placed', when: 'Each time you put a building down. Heard most often, so it is the shortest and quietest.', level: 0.7,
    tunes: [
      [[0, 0, 1, 0.45], [7, 0.06, 0.4, 0.4]],
      [[-5, 0, 1, 0.4], [2, 0, 0.6, 0.4]],
      [[-5, 0, 1, 0.8]],
      [[0, 0, 1, 0.4]],
      [[7, 0, 0.8], [0, 0.075, 1]],
    ],
  },
  {
    id: 'upgrade', chosen: 'upgrade:4', name: 'Building upgraded', when: 'When an upgrade is bought: a small step up.', level: 0.85,
    tunes: [
      [[0, 0, 0.8, 0.6], [7, 0.1, 0.8, 0.7], [14, 0.21, 0.7, 0.9]],
      [[-5, 0, 0.9, 0.6], [2, 0.13, 0.9, 0.7], [9, 0.26, 0.8, 0.9]],
      [[0, 0], [5, 0.12], [12, 0.24, 0.9, 1.3]],
      [[0, 0, 0.9, 0.5], [7, 0.17, 1, 0.8]],
      [[0, 0, 0.8], [4, 0.09, 0.8], [7, 0.18, 0.8], [12, 0.27, 1, 1.4]],
    ],
  },
  {
    id: 'research', chosen: 'research:0', name: 'Research complete', when: 'A technology is finished: the longest and most rewarding.', level: 1,
    tunes: [
      [[0, 0, 0.8], [7, 0.17, 0.8], [14, 0.34, 0.8], [16, 0.55, 0.7, 1.6]],
      [[-5, 0, 0.8, 1.5], [2, 0.1, 0.8, 1.6], [9, 0.2, 0.7, 1.7], [14, 0.32, 0.6, 1.8]],
      [[0, 0], [7, 0.17], [14, 0.34], [19, 0.51, 0.8, 2]],
      [[0, 0, 0.8, 1.2], [7, 0.15, 0.8, 1.4], [16, 0.3, 0.7, 1.7]],
      [[12, 0, 0.8], [7, 0.12, 0.8], [14, 0.24, 0.8], [19, 0.42, 0.9, 2.2], [16, 0.42, 0.5, 2.2]],
    ],
  },
  {
    id: 'chip', chosen: 'chip:4', name: 'Chip finished', when: 'The lab has made a chip: small and precise.', level: 0.9,
    tunes: [
      [[12, 0, 0.8, 0.5], [19, 0.09, 0.8, 0.8]],
      [[7, 0, 0.9, 0.5], [12, 0.12, 0.9, 0.8]],
      [[7, 0, 0.8, 0.7], [7, 0.1, 0.8, 0.7], [14, 0.2, 1, 1.2]],
      [[12, 0, 0.9, 0.4], [19, 0.12, 0.8, 0.7]],
      [[14, 0, 0.8, 0.7], [14, 0.08, 0.8, 0.7], [21, 0.16, 0.8, 1.3]],
    ],
  },
  {
    id: 'slot', chosen: 'slot:9', name: 'Chip slot unlocked', when: 'A new chip slot opens: something unfolding.', level: 0.95,
    tunes: [
      [[0, 0, 0.8, 0.7], [12, 0.2, 0.7, 1.2], [19, 0.22, 0.5, 1.3]],
      [[-5, 0, 0.9, 0.7], [7, 0.24, 0.8, 1.3], [12, 0.26, 0.6, 1.3]],
      [[0, 0, 0.9], [12, 0.2, 0.9, 1.6], [7, 0.2, 0.6, 1.6]],
      [[-5, 0, 0.8, 0.7], [7, 0.2, 0.9, 1.2], [14, 0.32, 0.6, 1.2]],
      [[7, 0, 0.8], [12, 0.15, 0.8, 1.6], [19, 0.15, 0.6, 1.6]],
    ],
  },
  {
    id: 'orbiter', chosen: 'orbiter:1', name: 'Orbiter upgraded', when: 'A permanent upgrade in far orbit: lower and wider, for something big and far away.', level: 1,
    tunes: [
      [[-5, 0, 0.9, 1.6], [2, 0.05, 0.7, 1.6], [9, 0.4, 0.6, 1.7]],
      [[-5, 0, 0.9, 2], [2, 0.1, 0.7, 2], [4, 0.45, 0.6, 1.9]],
      [[-5, 0, 1, 1.8], [2, 0.26, 0.8, 1.8], [-5, 0.52, 0.7, 2.2]],
      [[-5, 0, 1, 2], [2, 0.25, 0.8, 2]],
      [[-5, 0, 0.9, 1.8], [2, 0.22, 0.9, 1.8], [9, 0.44, 0.7, 2.4]],
    ],
  },
  {
    id: 'slime', chosen: 'slime:7', name: 'Slime warning', when: 'Slime is growing near a building: a falling, slightly uneasy pair. Noticeable, not an alarm.', level: 1,
    tunes: [
      [[8, 0, 0.9, 0.7], [3, 0.24, 0.9, 1.1]],
      [[3, 0, 0.9, 0.9], [2, 0.34, 0.9, 1.3]],
      [[3, 0, 1, 1.1], [3, 0.19, 0.8, 1.1], [0, 0.38, 1, 1.7]],
      [[8, 0, 0.9, 0.7], [2, 0.28, 1, 1.2]],
      [[8, 0, 0.9], [3, 0.14, 0.9, 1.3], [8, 0.46, 0.7], [3, 0.6, 0.7, 1.5]],
    ],
  },
  {
    id: 'weather', chosen: 'weather:1', name: 'Weather warning', when: 'A heatwave or cold snap is on its way: two slow, level calls.', level: 1,
    tunes: [
      [[2, 0, 0.9, 0.9], [9, 0.02, 0.4, 0.9], [2, 0.42, 0.8, 1.3], [9, 0.44, 0.4, 1.3]],
      [[-3, 0, 0.9, 1.2], [4, 0, 0.6, 1.2], [-3, 0.6, 0.9, 1.4], [4, 0.6, 0.6, 1.4]],
      [[-3, 0, 1, 1.4], [2, 0.22, 0.8, 1.4], [-3, 0.6, 0.9, 1.6]],
      [[-3, 0, 1, 1.5], [2, 0.5, 1, 1.9]],
      [[2, 0, 0.9, 1.8], [2, 0.32, 0.9, 1.8], [9, 0.64, 0.7, 2]],
    ],
  },
];
/**
 * Second round: each is its own small sound instead of a tune on a shared instrument.
 * Version 5 onward, by event.
 */
export const MORE = {
  place: [
    { name: 'Touchdown', about: 'A soft, heavy landing with a puff of dust',
      voices: [
        { wave: 'sine', freq: 330, to: 205, glide: 0.09, at: 0, attack: 0.004, decay: 0.32, gain: 1 },
        { wave: 'triangle', freq: 520, to: 260, glide: 0.05, at: 0, attack: 0.002, decay: 0.09, gain: 0.3, lowpass: { from: 1400, to: 500 } },
        { wave: 'noise', at: 0.02, attack: 0.03, decay: 0.34, gain: 0.4, band: { from: 900, to: 380, q: 0.8 } },
      ], room: { mix: 0.12, seconds: 0.8 } },
    { name: 'Magnetic lock', about: 'A quick pull, then a muted clunk',
      voices: [
        { wave: 'sawtooth', freq: 220, to: 415, glide: 0.13, at: 0, attack: 0.1, decay: 0.05, gain: 0.35, lowpass: { from: 500, to: 1300 } },
        { wave: 'sine', freq: 440, to: 262, glide: 0.03, at: 0.14, attack: 0.002, decay: 0.2, gain: 1 },
        { wave: 'noise', at: 0.14, attack: 0.001, decay: 0.035, gain: 0.6, band: { from: 2100, to: 1300, q: 1.5 } },
      ], room: { mix: 0.12, seconds: 0.7 } },
    { name: 'Airlock', about: 'A short breath of pressure that settles',
      voices: [
        { wave: 'noise', at: 0, attack: 0.03, decay: 0.26, gain: 1.2, band: { from: 2600, to: 900, q: 1.1 }, pan: -0.2 },
        { wave: 'noise', at: 0.02, attack: 0.04, decay: 0.3, gain: 0.9, band: { from: 1700, to: 600, q: 1.4 }, pan: 0.2 },
        { wave: 'sine', freq: 294, to: 247, glide: 0.06, at: 0.2, attack: 0.006, decay: 0.22, gain: 0.7 },
      ], room: { mix: 0.16, seconds: 0.9 } },
    { name: 'Hologram', about: 'Light gathering into something solid',
      voices: [
        ...[1480, 1175, 988].map((freq, i) => ({ wave: 'sine', freq, to: freq / 2, glide: 0.14, at: i * 0.018, attack: 0.02, decay: 0.2, gain: 0.32, pan: (i - 1) * 0.5 })),
        { wave: 'sine', freq: 294, at: 0.13, attack: 0.012, decay: 0.34, gain: 0.8 },
        { wave: 'sine', freq: 440, at: 0.13, attack: 0.012, decay: 0.24, gain: 0.3 },
      ], room: { mix: 0.2, seconds: 1 } },
    { name: 'Ceramic', about: 'Two small, dry taps, like fitted tiles',
      voices: [[0, 640, 0.7], [0.085, 480, 1]].flatMap(([at, freq, gain]) => [
        { wave: 'sine', freq, at, attack: 0.002, decay: 0.1, gain, fm: { ratio: 1.47, depth: 0.7, decay: 0.05 } },
        { wave: 'noise', at, attack: 0.001, decay: 0.02, gain: gain * 0.4, band: { from: 3000, to: 1800, q: 1.2 } },
      ]), room: { mix: 0.14, seconds: 0.6 } },
    { name: 'Power on', about: 'A low hum waking up',
      voices: [
        { wave: 'sawtooth', freq: 196, to: 220, glide: 0.2, at: 0, attack: 0.14, decay: 0.4, gain: 0.5, lowpass: { from: 350, to: 1100 }, pan: -0.25 },
        { wave: 'sawtooth', freq: 197.5, to: 221.5, glide: 0.2, at: 0, attack: 0.16, decay: 0.4, gain: 0.5, lowpass: { from: 350, to: 1000 }, pan: 0.25 },
        { wave: 'sine', freq: 392, to: 440, glide: 0.2, at: 0.03, attack: 0.15, decay: 0.35, gain: 0.45 },
      ], room: { mix: 0.12, seconds: 0.8 } },
  ],
  slot: [
    { name: 'Iris', about: 'A panel slides open and light comes through',
      voices: [
        { wave: 'noise', at: 0, attack: 0.22, decay: 0.3, gain: 1.1, band: { from: 500, to: 3200, q: 1.6 } },
        { wave: 'sine', freq: 440, at: 0.24, attack: 0.05, decay: 1, gain: 0.7, pan: -0.3 },
        { wave: 'sine', freq: 659.3, at: 0.28, attack: 0.07, decay: 1.1, gain: 0.5, pan: 0.3 },
      ], room: { mix: 0.28, seconds: 1.8 } },
    { name: 'Tumblers', about: 'Three quiet clicks of a lock, then it gives',
      voices: [
        ...[0, 0.09, 0.18].flatMap((at, i) => [
          { wave: 'sine', freq: 520 + i * 90, at, attack: 0.002, decay: 0.05, gain: 0.6, pan: (i - 1) * 0.3 },
          { wave: 'noise', at, attack: 0.001, decay: 0.02, gain: 0.45, band: { from: 2600, to: 1700, q: 1.5 } },
        ]),
        { wave: 'sine', freq: 294, to: 440, glide: 0.12, at: 0.31, attack: 0.03, decay: 0.8, gain: 0.85 },
        { wave: 'triangle', freq: 880, at: 0.4, attack: 0.05, decay: 0.6, gain: 0.14 },
      ], room: { mix: 0.22, seconds: 1.4 } },
    { name: 'Bloom', about: 'One warm chord that opens up and fades',
      voices: [220, 330, 440, 554.4].flatMap((freq, i) => [
        { wave: 'sawtooth', freq: freq * 0.998, at: i * 0.05, attack: 0.3, decay: 1.1, gain: 0.3, lowpass: { from: 350, to: 2200 }, pan: -0.5 + i * 0.2 },
        { wave: 'sine', freq: freq * 1.002, at: i * 0.05, attack: 0.25, decay: 1, gain: 0.3, pan: 0.5 - i * 0.2 },
      ]), room: { mix: 0.25, seconds: 1.8 } },
    { name: 'Lift', about: 'A single tone gliding up to rest',
      voices: [
        { wave: 'sine', freq: 294, to: 587.3, glide: 0.32, at: 0, attack: 0.08, hold: 0.2, decay: 0.9, gain: 0.8 },
        { wave: 'sine', freq: 295.5, to: 880, glide: 0.4, at: 0.04, attack: 0.12, hold: 0.2, decay: 0.8, gain: 0.3, pan: 0.35 },
        { wave: 'noise', at: 0.02, attack: 0.25, decay: 0.4, gain: 0.35, band: { from: 1200, to: 3600, q: 3 }, pan: -0.35 },
      ], echo: { time: 0.21, feedback: 0.3, mix: 0.18 }, room: { mix: 0.22, seconds: 1.6 } },
    { name: 'Crystal', about: 'A scatter of tiny glints, left to right',
      voices: [1175, 1480, 1319, 1760, 1976].map((freq, i) => (
        { wave: 'sine', freq, at: i * 0.07 + (i % 2) * 0.02, attack: 0.006, decay: 0.55, gain: 0.55 - i * 0.05, fm: { ratio: 2.76, depth: 0.35, decay: 0.12 }, pan: -0.6 + i * 0.3 }
      )), room: { mix: 0.35, seconds: 2.2 } },
    { name: 'Inhale', about: 'A swell drawn in, ending on a soft note',
      voices: [
        { wave: 'sawtooth', freq: 330, at: 0, attack: 0.5, decay: 0.08, gain: 0.45, lowpass: { from: 400, to: 1800 }, pan: -0.3 },
        { wave: 'noise', at: 0, attack: 0.5, decay: 0.08, gain: 0.8, band: { from: 700, to: 2600, q: 2.5 }, pan: 0.3 },
        { wave: 'sine', freq: 659.3, at: 0.53, attack: 0.008, decay: 0.8, gain: 0.8 },
        { wave: 'sine', freq: 330, at: 0.53, attack: 0.01, decay: 0.6, gain: 0.4 },
      ], room: { mix: 0.25, seconds: 1.6 } },
  ],
  slime: [
    { name: 'Bubbles', about: 'A few wet bubbles rising',
      voices: [[0, 250, 1], [0.13, 330, 0.7], [0.22, 285, 0.85], [0.41, 390, 0.6]].flatMap(([at, freq, gain], i) => [
        { wave: 'sine', freq, to: freq * 2.1, glide: 0.09, at, attack: 0.012, hold: 0.03, decay: 0.09, gain, pan: (i % 2 ? 1 : -1) * 0.3 },
        { wave: 'noise', at, attack: 0.01, decay: 0.05, gain: gain * 0.25, band: { from: 700, to: 1500, q: 4 } },
      ]), room: { mix: 0.18, seconds: 1 } },
    { name: 'Creep', about: 'A low, slow slide that never quite sits in tune',
      voices: [
        { wave: 'sawtooth', freq: 247, to: 220, glide: 0.9, at: 0, attack: 0.25, hold: 0.2, decay: 0.8, gain: 0.6, lowpass: { from: 900, to: 400 }, pan: -0.4 },
        { wave: 'sawtooth', freq: 253, to: 226, glide: 0.8, at: 0, attack: 0.3, hold: 0.2, decay: 0.8, gain: 0.6, lowpass: { from: 800, to: 400 }, pan: 0.4 },
        { wave: 'sine', freq: 494, to: 440, glide: 0.9, at: 0.1, attack: 0.3, decay: 0.8, gain: 0.25 },
      ], room: { mix: 0.2, seconds: 1.4 } },
    { name: 'Sonar', about: 'One ping that sags, with a fading echo',
      voices: [
        { wave: 'sine', freq: 622, to: 554, glide: 0.5, at: 0, attack: 0.012, hold: 0.05, decay: 0.6, gain: 0.9 },
        { wave: 'sine', freq: 311, to: 277, glide: 0.5, at: 0, attack: 0.02, decay: 0.5, gain: 0.35 },
      ], echo: { time: 0.38, feedback: 0.4, mix: 0.35 }, room: { mix: 0.25, seconds: 1.8 } },
    { name: 'Murmur', about: 'Something half alive: two hushed, throaty calls',
      voices: [0, 0.42].flatMap((at, i) => [
        { wave: 'sawtooth', freq: 208 - i * 12, to: 185 - i * 12, glide: 0.35, at, attack: 0.09, hold: 0.04, decay: 0.38, gain: 1.6, band: { from: 420, to: 820, q: 4 }, pan: -0.2 + i * 0.4 },
        { wave: 'sawtooth', freq: 209 - i * 12, to: 186 - i * 12, glide: 0.35, at, attack: 0.1, decay: 0.36, gain: 0.7, band: { from: 1500, to: 1100, q: 5 }, pan: 0.2 - i * 0.4 },
      ]), room: { mix: 0.24, seconds: 1.4 } },
    { name: 'Drip', about: 'Three drops in a cave, each lower',
      voices: [[0, 990, 0.8], [0.24, 740, 0.9], [0.52, 554, 1]].map(([at, freq, gain], i) => (
        { wave: 'sine', freq: freq * 0.8, to: freq, glide: 0.035, at, attack: 0.004, decay: 0.2, gain, pan: (i - 1) * 0.4 }
      )), echo: { time: 0.27, feedback: 0.35, mix: 0.25 }, room: { mix: 0.4, seconds: 2.2 } },
    { name: 'Sensor', about: 'A soft flutter from an instrument, slowing down',
      voices: [0, 0.07, 0.15, 0.24, 0.35, 0.49].flatMap((at, i) => [
        { wave: 'triangle', freq: 466 - i * 18, at, attack: 0.012, decay: 0.11, gain: 0.9 - i * 0.08, lowpass: { from: 1500, to: 700 }, pan: i % 2 ? 0.2 : -0.2 },
      ]), echo: { time: 0.19, feedback: 0.3, mix: 0.2 }, room: { mix: 0.18, seconds: 1.2 } },
  ],
};
/** What an event's version is called: 0 to 4 are FAMILIES, then MORE. */
export const versionsOf = (event) => [...FAMILIES, ...(MORE[event.id] ?? [])];
/** Every sound made so far, by key (event:version). */
export const LIBRARY = new Map(SOUND_EVENTS.flatMap((event) => versionsOf(event).map(({ name, about }, version) => [`${event.id}:${version}`, { event, version, name, about }])));
/** The recipe of a sound in the library, as loud as the event it's used for should be. */
export const recipeFor = (key, event) => ({ ...recipeOf(LIBRARY.get(key).event, LIBRARY.get(key).version), loudness: 0.1 * event.level });
/** The recipe of an event's version. */
export function recipeOf(event, version) {
  if (version >= FAMILIES.length) {
    const { voices, echo, room } = MORE[event.id][version - FAMILIES.length];
    return { voices, echo, room, loudness: 0.1 * event.level };
  }
  const { play, echo, room } = FAMILIES[version];
  return { voices: event.tunes[version].flatMap(([n, at, gain = 1, length = 1]) => play(pitch(n), at, gain, length)), echo, room, loudness: 0.1 * event.level };
}
