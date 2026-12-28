// The game's sounds as recipes (synth.js), to choose from on the sound preview page: five versions of each
// (FAMILIES), and for the sounds where none of those fitted, newer ones (MORE). `chosen`: the version in the
// game, as event:version. Nothing is thrown away: unused ones can be picked for any sound on the page,
// and a new sound only needs a new entry in SOUND_EVENTS (its own versions can go in MORE). Every sound the game
// plays belongs here, so it can be tuned.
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
    id: 'place', chosen: 'place:4', name: 'Building placed', when: 'Each time you put a building down. Heard most often, so it is the shortest and quietest.', level: 0.7,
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
    id: 'orbiter', chosen: 'beep:2', name: 'Orbiter upgraded', when: 'A permanent upgrade in far orbit: lower and wider, for something big and far away.', level: 1,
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
// The parts the Artillery family is built from. (The deepest part of a boom can't be heard on a phone's
// speaker, so each is pushed hard, which adds the higher tones that a small speaker can play.)
const BLAST = { drive: 2.6, low: 45, high: 11000, ring: 420, ringGain: 3 };
const AFAR = { drive: 2, low: 42, high: 850, ring: 300, ringGain: 4 };
/** A gun going off close by: the crack, the burst of gas, and the blow. `long`: how drawn out it is. */
const shot = (at, gain, pitch = 1, long = 1, pan = 0) => [
  { wave: 'noise', at, attack: 0.0005, decay: 0.05, gain: gain * 3, band: { from: 3200 * pitch, to: 1300 * pitch, q: 0.5 }, pan },
  { wave: 'noise', at: at + 0.002, attack: 0.002, hold: 0.02, decay: 0.32 * long, gain: gain * 3, lowpass: { from: 2600 * pitch, to: 260 * pitch }, pan },
  { wave: 'sine', freq: 190 * pitch, to: 42 * pitch, glide: 0.14 * long, at, attack: 0.002, hold: 0.04 * long, decay: 0.5 * long, gain: gain * 0.7, pan: pan * 0.4 },
  { wave: 'triangle', freq: 420 * pitch, to: 95 * pitch, glide: 0.11 * long, at, attack: 0.001, decay: 0.2 * long, gain: gain * 0.9, pan },
];
/** The air and ground still moving after it. */
const rumble = (at, seconds, gain) => [
  { wave: 'noise', at, attack: 0.08, hold: seconds * 0.15, decay: seconds, gain, lowpass: { from: 600, to: 150 }, throb: { rate: 13, to: 5, depth: 0.45 }, pan: -0.3 },
  { wave: 'noise', at: at + 0.05, attack: 0.12, hold: seconds * 0.1, decay: seconds * 0.8, gain: gain * 0.8, lowpass: { from: 450, to: 130 }, throb: { rate: 9, to: 4, depth: 0.5 }, pan: 0.4 },
];
/** A gun a long way off: the high tones never arrive, and the start is blurred. */
const far = (at, gain, pitch = 1, pan = 0) => [
  { wave: 'sine', freq: 98 * pitch, to: 44 * pitch, glide: 0.22, at, attack: 0.022, hold: 0.05, decay: 0.55, gain: gain * 0.6, pan: pan * 0.5 },
  { wave: 'noise', at, attack: 0.03, hold: 0.04, decay: 0.55, gain: gain * 3, lowpass: { from: 620 * pitch, to: 170 * pitch }, pan },
  { wave: 'triangle', freq: 150 * pitch, to: 80 * pitch, glide: 0.18, at, attack: 0.02, decay: 0.28, gain: gain * 0.4, pan },
];

/** The slider settings chosen for the sounds made for an event, by key (for `tuned()` in tune.js; the recipes stay as first made). */
const TUNES = {
  'place:4': { pitch: -9, length: 0.6, volume: 2 },
  'place:9': { pitch: -13, length: 0.65, bright: 3, room: 0 },
  'upgrade:4': { pitch: 23, length: 0.3, bright: 0.95, noise: 0.95, room: 1.7, volume: 0.55 },
  'research:0': { pitch: -7, length: 1.3, soften: 120, bright: 2.35, noise: 0, room: 0, volume: 0.6 },
  'chip:4': { length: 1.9, volume: 0.55 },
  'slot:9': { pitch: -13, length: 2, bright: 0.95, noise: 0, room: 0.95 },
  'orbiter:1': { pitch: 6, length: 0.7, soften: 40, bright: 0.9 },
  'slime:7': { pitch: -14, length: 1.45, bright: 3, throb: 1, throbRate: 10, room: 0.35 },
  'weather:1': { pitch: 24, length: 0.3, soften: 120, bright: 0.3, rough: 1.75, throb: 1, volume: 0.5 },
};

/**
 * Sounds made as a family of their own, not for one of the game's sounds: any of them can be picked for any.
 * Artillery: big guns, close by and far off.
 * Glitch and tech: old electric machines, each built from what makes the noise in the real one (a motor, a coil, a
 * contact), most through a small speaker. `tune`: the slider settings chosen for it (for `tuned()` in
 * tune.js); its recipe stays as first made. Ping and Stutter are from a first, cleaner round; the rest of it is in git.
 */
export const SETS = [
  { id: 'whirr', set: 'Glitch and tech', name: 'Whirrs', when: 'Electric motors, reels and fans.', level: 0.7, sounds: [
    { name: 'Tape reel', about: 'A tape machine clunks into gear and runs up to speed, a little unevenly',
      tune: { pitch: -21, length: 3, bright: 1.65, noise: 0, throb: 1, throbRate: 10, room: 0, volume: 1.15, speaker: 'tiny' },
      voices: [
        { wave: 'sine', freq: 330, to: 220, glide: 0.03, at: 0, attack: 0.002, decay: 0.1, gain: 0.7 },
        { wave: 'noise', at: 0, attack: 0.001, decay: 0.025, gain: 0.5, band: { from: 1500, to: 900, q: 1.4 } },
        { wave: 'sawtooth', freq: 120, to: 240, glide: 0.4, at: 0.05, attack: 0.12, hold: 0.55, decay: 0.35, gain: 0.45, lowpass: { from: 1100, to: 900 }, wobble: [{ rate: 5.5, cents: 22 }, { rate: 13, cents: 9 }] },
        { wave: 'noise', at: 0.08, attack: 0.25, hold: 0.45, decay: 0.35, gain: 0.35, band: { from: 1300, to: 1900, q: 1.5 }, throb: { rate: 9, depth: 0.55 } },
      ], speaker: { drive: 1.4, ring: 700 }, room: { mix: 0.06, seconds: 0.5 } },
    { name: 'Stepper', about: 'A plotter motor: fast steps out, a stop, and slower steps back',
      tune: { pitch: 24, length: 1.4, bright: 0.3, noise: 0, rough: 6, throb: 1, room: 3, volume: 1.6 },
      voices: [
        { wave: 'sawtooth', freq: 90, to: 210, glide: 0.18, at: 0, attack: 0.006, hold: 0.24, decay: 0.03, gain: 0.8, band: { from: 900, to: 1500, q: 1.3 } },
        { wave: 'square', freq: 180, to: 420, glide: 0.18, at: 0, attack: 0.006, hold: 0.24, decay: 0.03, gain: 0.2, lowpass: { from: 1300, to: 1000 } },
        { wave: 'sawtooth', freq: 140, at: 0.36, attack: 0.006, hold: 0.13, decay: 0.03, gain: 0.8, band: { from: 1100, to: 900, q: 1.3 } },
        { wave: 'square', freq: 280, at: 0.36, attack: 0.006, hold: 0.13, decay: 0.03, gain: 0.2, lowpass: { from: 1200, to: 900 } },
      ], speaker: { drive: 1.6, ring: 850 }, room: { mix: 0.07, seconds: 0.4 } },
    { name: 'Rack fan', about: 'A cabinet fan switched on, blades chopping the air over a mains hum',
      tune: { pitch: 24, length: 0.3, soften: 120, bright: 3, noise: 0, rough: 6, room: 0, speaker: 'none' },
      voices: [
        { wave: 'noise', at: 0, attack: 0.4, hold: 0.35, decay: 0.7, gain: 0.8, band: { from: 420, to: 900, q: 0.9 }, throb: { rate: 14, to: 27, depth: 0.7 } },
        { wave: 'sawtooth', freq: 120, at: 0, attack: 0.05, hold: 0.7, decay: 0.6, gain: 0.3, lowpass: { from: 700, to: 500 }, wobble: [{ rate: 0.9, cents: 6 }] },
        { wave: 'triangle', freq: 290, to: 560, glide: 0.6, at: 0, attack: 0.35, hold: 0.35, decay: 0.6, gain: 0.2, wobble: [{ rate: 7, cents: 14 }] },
      ], speaker: { drive: 1.2, low: 200, ring: 600, ringGain: 3 }, room: { mix: 0.1, seconds: 0.7 } },
    { name: 'Dial sweep', about: 'A radio tuned across a station: a whistle dives, passes and climbs away in the hiss',
      tune: { pitch: 24, length: 2, noise: 0, throb: 1, throbRate: 76, room: 0 },
      voices: [
        { wave: 'sine', freq: 1900, to: 230, glide: 0.42, at: 0, attack: 0.05, hold: 0.32, decay: 0.08, gain: 0.55, wobble: [{ rate: 6, cents: 18 }] },
        { wave: 'sine', freq: 240, to: 1500, glide: 0.4, at: 0.46, attack: 0.05, hold: 0.2, decay: 0.25, gain: 0.5, wobble: [{ rate: 6, cents: 18 }] },
        { wave: 'noise', at: 0, attack: 0.08, hold: 0.6, decay: 0.3, gain: 0.35, band: { from: 1700, to: 1300, q: 0.8 }, throb: { rate: 11, depth: 0.4 } },
      ], speaker: { drive: 1.5, low: 320, high: 2800 }, room: { mix: 0.05, seconds: 0.4 } },
    { name: 'Projector', about: 'Film ticking through a gate, with the motor behind it, running down',
      tune: { pitch: -24, length: 1.5, bright: 3, noise: 0.3, room: 0, speaker: 'radio' },
      voices: [
        ...[0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.302, 0.358, 0.42, 0.492, 0.58, 0.695].flatMap((at, i) => [
          { wave: 'noise', at, attack: 0.001, decay: 0.022, gain: 0.8 - (i % 2) * 0.25, band: { from: 1900 - (i % 2) * 500, to: 1100, q: 1.6 } },
          { wave: 'sine', freq: 360 - (i % 2) * 50, at, attack: 0.001, decay: 0.03, gain: 0.35 },
        ]),
        { wave: 'sawtooth', freq: 160, to: 95, glide: 0.75, at: 0, attack: 0.03, hold: 0.3, decay: 0.45, gain: 0.25, lowpass: { from: 900, to: 400 }, wobble: [{ rate: 10, cents: 20 }] },
      ], speaker: { drive: 1.5, ring: 900 }, room: { mix: 0.08, seconds: 0.5 } },
  ] },
  { id: 'click', set: 'Glitch and tech', name: 'Clicks', when: 'Switches, relays and contacts.', level: 0.45, sounds: [
    { name: 'Toggle', about: 'A heavy metal switch: the spring loads, then snaps over',
      tune: { pitch: -5, length: 0.6, bright: 0.3, noise: 0 },
      voices: [
        { wave: 'noise', at: 0, attack: 0.001, decay: 0.012, gain: 0.25, band: { from: 2400, to: 1800, q: 2 } },
        { wave: 'noise', at: 0.055, attack: 0.0008, decay: 0.02, gain: 1, band: { from: 2100, to: 1300, q: 1.1 } },
        ...[[1310, 0.05, 0.3], [2170, 0.035, 0.2], [430, 0.06, 0.6]].map(([freq, decay, gain]) => ({ wave: 'sine', freq, at: 0.055, attack: 0.001, decay, gain })),
      ], speaker: { drive: 1.3, high: 4200, ring: 1500, ringGain: 3 }, room: { mix: 0.08, seconds: 0.35 } },
    { name: 'Relay coil', about: 'A coil hums, pulls its contact shut, and lets go',
      tune: { pitch: -16, length: 0.7, bright: 0.3 },
      voices: [
        { wave: 'sawtooth', freq: 120, at: 0, attack: 0.015, hold: 0.2, decay: 0.03, gain: 0.22, lowpass: { from: 900, to: 800 } },
        ...[[0.03, 1], [0.043, 0.45], [0.05, 0.2], [0.24, 0.6]].flatMap(([at, gain]) => [
          { wave: 'noise', at, attack: 0.0008, decay: 0.014, gain, band: { from: 2300, to: 1500, q: 1.6 } },
          { wave: 'sine', freq: 620, to: 480, glide: 0.02, at, attack: 0.001, decay: 0.035, gain: gain * 0.6 },
        ]),
      ], speaker: { drive: 1.4 }, room: { mix: 0.06, seconds: 0.3 } },
    { name: 'Rotary dial', about: 'A telephone dial running back: seven even ticks and a stop',
      tune: { pitch: 24, length: 3, soften: 10, noise: 0, reverb: 0.3, reverbLength: 3 },
      voices: [
        ...Array.from({ length: 7 }, (_, i) => [i * 0.066, 0.7]).concat([[0.5, 1]]).flatMap(([at, gain], i) => [
          { wave: 'noise', at, attack: 0.0008, decay: i === 7 ? 0.03 : 0.012, gain, band: { from: i === 7 ? 1400 : 2000, to: 1200, q: 1.8 } },
          { wave: 'triangle', freq: i === 7 ? 340 : 560, at, attack: 0.001, decay: i === 7 ? 0.07 : 0.025, gain: gain * 0.6 },
        ]),
        { wave: 'noise', at: 0, attack: 0.02, hold: 0.43, decay: 0.04, gain: 0.16, band: { from: 1000, to: 1200, q: 2 }, throb: { rate: 30, depth: 0.8 } },
      ], speaker: { drive: 1.3, high: 3000 }, room: { mix: 0.06, seconds: 0.35 } },
    { name: 'Counter tube', about: 'A radiation counter: bare pops at uneven moments',
      tune: { pitch: 3, length: 0.8, soften: 15, bright: 3, noise: 0 },
      voices: [[0, 1], [0.07, 0.8], [0.095, 0.9], [0.21, 1], [0.35, 0.85], [0.372, 0.7], [0.4, 0.9], [0.56, 1]].flatMap(([at, gain]) => [
        { wave: 'triangle', freq: 1050, to: 700, glide: 0.004, at, attack: 0.0004, decay: 0.009, gain },
        { wave: 'noise', at, attack: 0.0004, decay: 0.005, gain: gain * 0.5, band: { from: 2600, to: 2000, q: 1 } },
      ]), speaker: { drive: 2.2, low: 400, ring: 1300, ringGain: 7 }, room: { mix: 0.03, seconds: 0.3 } },
    { name: 'Solenoid', about: 'A magnet throws a steel bolt: a dull thunk with a ring in the frame',
      tune: { pitch: 24, length: 3, noise: 0, room: 0, reverb: 0.2 },
      voices: [
        { wave: 'sawtooth', freq: 120, at: 0, attack: 0.02, hold: 0.02, decay: 0.05, gain: 0.3, lowpass: { from: 800, to: 500 } },
        { wave: 'sine', freq: 420, to: 215, glide: 0.035, at: 0.04, attack: 0.001, decay: 0.16, gain: 1 },
        { wave: 'noise', at: 0.04, attack: 0.001, decay: 0.03, gain: 0.8, band: { from: 1300, to: 700, q: 1 } },
        { wave: 'sine', freq: 987, at: 0.042, attack: 0.001, decay: 0.2, gain: 0.13 },
        { wave: 'sine', freq: 1523, at: 0.042, attack: 0.001, decay: 0.12, gain: 0.09 },
      ], speaker: { drive: 1.7, low: 190, ring: 500, ringGain: 3 }, room: { mix: 0.1, seconds: 0.5 } },
  ] },
  { id: 'beep', set: 'Glitch and tech', name: 'Beeps', when: 'Tone generators and buzzers.', level: 0.7, sounds: [
    { name: 'Ping', about: 'One small, rounded tone with a trace behind it',
      tune: { pitch: 24, length: 1.35, bright: 0.3, rough: 2.5, reverb: 0.3, volume: 2 },
      voices: [
        { wave: 'sine', freq: 880, at: 0, attack: 0.006, hold: 0.045, decay: 0.12, gain: 0.9 },
        { wave: 'sine', freq: 1764, at: 0, attack: 0.006, decay: 0.06, gain: 0.12, pan: 0.2 },
      ], echo: { time: 0.12, feedback: 0.3, mix: 0.18 }, room: { mix: 0.1, seconds: 0.7 } },
    { name: 'Test tone', about: 'A bench tone generator: a knob clicks, and a plain tone warms up and drifts',
      tune: { pitch: -24, length: 0.65, bright: 0.3, noise: 3, rough: 6, volume: 0.75 },
      voices: [
        { wave: 'noise', at: 0, attack: 0.001, decay: 0.012, gain: 0.35, band: { from: 1900, to: 1300, q: 1.5 } },
        { wave: 'sine', freq: 588, to: 600, glide: 0.12, at: 0.03, attack: 0.02, hold: 0.42, decay: 0.05, gain: 0.7, wobble: [{ rate: 1.7, cents: 7 }, { rate: 4.3, cents: 3 }] },
        { wave: 'sine', freq: 120, at: 0.03, attack: 0.02, hold: 0.42, decay: 0.05, gain: 0.25 },
        { wave: 'noise', at: 0.47, attack: 0.001, decay: 0.01, gain: 0.25, band: { from: 1700, to: 1200, q: 1.5 } },
      ], speaker: { drive: 1.8, low: 220, ring: 900, ringGain: 3 } },
    { name: 'Stutter', about: 'A tone that catches, repeats, and comes through',
      tune: { pitch: 24, soften: 5, bright: 1.35, noise: 0, volume: 0.65 },
      voices: [
        ...[0, 0.045, 0.09, 0.15].map((at, i) => ({ wave: 'sine', freq: 740, at, attack: 0.003, hold: 0.016, decay: 0.018, gain: 0.5 + i * 0.08, fm: { ratio: 1.41, depth: 0.7 - i * 0.18, decay: 0.05 }, pan: i % 2 ? 0.3 : -0.3 })),
        { wave: 'sine', freq: 740, at: 0.23, attack: 0.006, hold: 0.07, decay: 0.24, gain: 0.85 },
        { wave: 'noise', at: 0.13, attack: 0.001, decay: 0.02, gain: 0.35, band: { from: 3000, to: 2000, q: 2 } },
      ], room: { mix: 0.14, seconds: 0.9 } },
    { name: 'Board buzzer', about: 'A small buzzer soldered to a circuit board: two short, rough buzzes',
      tune: { pitch: 24, length: 1.1, soften: 20, bright: 0.3, noise: 0, reverb: 0.6, volume: 0.75 },
      voices: [[0, 0.07], [0.15, 0.13]].flatMap(([at, hold]) => [
        { wave: 'square', freq: 392, to: 410, glide: 0.02, at, attack: 0.004, hold, decay: 0.018, gain: 0.5, throb: { rate: 98, depth: 0.45 }, wobble: [{ rate: 31, cents: 16 }] },
        { wave: 'square', freq: 397, at, attack: 0.004, hold, decay: 0.018, gain: 0.25 },
      ]), speaker: { drive: 1.6, low: 480, high: 2600, ring: 1700, ringGain: 7 }, room: { mix: 0.05, seconds: 0.3 } },
    { name: 'Dual tone', about: 'Telephone keypad tones: three pairs of plain notes down a line',
      tune: { pitch: 24, length: 0.85, soften: 20, bright: 2.35, noise: 0, volume: 0.75 },
      voices: [[0, 770, 1336], [0.13, 697, 1209], [0.26, 852, 1477]].flatMap(([at, a, b]) => [a, b].map((freq) => (
        { wave: 'sine', freq, at, attack: 0.004, hold: 0.07, decay: 0.012, gain: 0.45, wobble: [{ rate: 2.3, cents: 3 }] }
      ))), speaker: { drive: 1.5, low: 320, high: 2900, ring: 1000, ringGain: 2 } },
  ] },
  { id: 'near', set: 'Artillery', name: 'Nearby', when: 'Big guns close by: a crack, a blow you feel, and the air rushing back.', level: 1.15, sounds: [
    { name: 'Field gun', about: 'One clean shot: a hard crack, a punch, and a short tail across open ground',
      tune: { pitch: -24, bright: 0.3 },
      voices: [...shot(0, 1), ...rumble(0.03, 0.9, 0.4)], speaker: BLAST, reverb: { kind: 'hall', mix: 0.3, seconds: 1.8 } },
    null, // (Discarded. Its number stays empty, so the others keep theirs.)
    { name: 'Quick battery', about: 'Four guns firing one after another, no two quite alike',
      tune: { pitch: -24, length: 3, bright: 0.3 },
      voices: [[0, 1, 1, -0.5], [0.21, 0.8, 1.12, 0.2], [0.39, 0.9, 0.92, 0.55], [0.63, 1, 0.84, -0.1]].flatMap(([at, gain, pitch, pan]) => shot(at, gain, pitch, 0.75, pan)).concat(rumble(0.65, 1, 0.4)),
      speaker: BLAST, reverb: { kind: 'hall', mix: 0.28, seconds: 1.8 } },
    null, // (Discarded. Its number stays empty, so the others keep theirs.)
    { name: 'Shell burst', about: 'A falling whistle, the burst, and earth pattering back down',
      tune: { pitch: 24, length: 1.25, bright: 0.3, noise: 3, rough: 6, room: 0, volume: 0.75 },
      voices: [
        { wave: 'sine', freq: 1500, to: 520, glide: 0.8, at: 0, attack: 0.45, hold: 0.27, decay: 0.05, gain: 0.13, wobble: [{ rate: 9, cents: 20 }] },
        { wave: 'noise', at: 0, attack: 0.6, hold: 0.14, decay: 0.05, gain: 0.16, band: { from: 1700, to: 700, q: 2 } },
        ...shot(0.8, 1, 0.8, 1.3), ...rumble(0.83, 1.3, 0.6),
        ...[0.38, 0.47, 0.53, 0.64, 0.7, 0.83, 0.91, 1.06, 1.2, 1.42].map((after, n) => ({ wave: 'noise', at: 0.8 + after, attack: 0.002, decay: 0.05 + (n % 3) * 0.02, gain: 0.2 - n * 0.013, band: { from: 1100 - (n % 4) * 190, to: 500, q: 1.3 }, pan: ((n * 0.37) % 1.4) - 0.7 })),
      ], speaker: BLAST, reverb: { kind: 'hall', mix: 0.25, seconds: 1.6 } },
  ] },
  { id: 'distant', set: 'Artillery', name: 'Distant', when: 'The same guns from far off: no crack, only what carries, arriving soft and late.', level: 0.8, sounds: [
    { name: 'Far thud', about: 'A single muffled boom from beyond the ridge',
      voices: far(0, 1), speaker: AFAR, reverb: { kind: 'hall', mix: 0.5, seconds: 2.4 } },
    { name: 'Rolling boom', about: 'One shot that rolls around the hills like thunder and dies away',
      tune: { pitch: -3, length: 0.3, bright: 1.5, noise: 2.1 },
      voices: [...far(0, 1, 0.9), ...[[0.34, 0.55, -0.6], [0.72, 0.7, 0.5], [1.18, 0.42, -0.3], [1.75, 0.3, 0.7], [2.4, 0.16, 0]].map(([at, gain, pan]) => ({ wave: 'noise', at, attack: 0.16, hold: 0.05, decay: 0.75, gain: gain * 2.4, lowpass: { from: 480, to: 160 }, pan }))],
      speaker: AFAR, reverb: { kind: 'hall', mix: 0.55, seconds: 3.6 } },
    { name: 'Horizon barrage', about: 'Many guns over the horizon, uneven, near and nearer still, then quiet',
      tune: { pitch: -19, bright: 0.95, noise: 0.65, volume: 2 },
      voices: [[0, 0.5, 1.1, -0.7], [0.26, 0.35, 0.95, 0.3], [0.41, 0.6, 1, -0.2], [0.83, 0.45, 1.2, 0.7], [0.97, 0.8, 0.85, 0], [1.4, 0.4, 1.05, -0.5], [1.52, 0.65, 0.92, 0.5], [2.05, 1, 0.78, -0.1], [2.62, 0.3, 1.1, 0.6]].flatMap(([at, gain, pitch, pan]) => far(at, gain, pitch, pan)),
      speaker: AFAR, reverb: { kind: 'hall', mix: 0.45, seconds: 2.4 } },
    { name: 'Valley echo', about: 'A shot down a valley, thrown back from the far wall, twice',
      tune: { pitch: -24, length: 0.3, bright: 3, room: 0 },
      voices: [...far(0, 1, 1.15), { wave: 'noise', at: 0, attack: 0.006, decay: 0.08, gain: 0.5, band: { from: 700, to: 350, q: 0.9 } }],
      speaker: AFAR, echo: { time: 0.62, feedback: 0.42, mix: 0.6 }, reverb: { kind: 'hall', mix: 0.4, seconds: 2.2 } },
    { name: 'Through the hull', about: 'Felt more than heard, from inside: a low blow, and loose fittings rattling after it',
      voices: [...far(0, 1, 0.8), ...Array.from({ length: 9 }, (_, n) => ({ wave: 'triangle', freq: 410 + (n % 3) * 64, at: 0.09 + n * (0.034 + n * 0.0022), attack: 0.001, decay: 0.03, gain: 0.17 * 0.82 ** n, pan: 0.4 }))],
      speaker: { ...AFAR, high: 1500, ring: 160 }, reverb: { kind: 'room', mix: 0.45, seconds: 0.9 } },
  ] },
];
// ---------- Sounds with versions of their own (the Cortex's are also on previews/chip-rack/) ----------
/** A dry click: a very short burst of noise. */
const click = (at, gain, from, to = from * 0.6, decay = 0.02) => ({ wave: 'noise', at, attack: 0.0008, decay, gain, band: { from, to, q: 1.6 } });
const tone = (at, gain, freq, to, glide, decay, more) => ({ wave: 'sine', at, attack: 0.002, decay, gain, freq, to, glide, ...more });

// Loops: what rings on after the end is laid over the start in the game.
const LOOP = 16;
/** Air or a tone through the whole loop. (Two noises half a loop apart, so one covers the other's join.) */
const air = (gain, from, q, pan, more) => [0, LOOP / 2].map((at) => ({ wave: 'noise', at, attack: 3, hold: LOOP / 2 - 3, decay: 6, gain, band: { from, to: from, q }, pan: at ? -pan : pan, ...more }));
const hum = (gain, freq, more) => ({ wave: 'sine', freq, at: 0, attack: 2, hold: LOOP - 2, decay: 4, gain, ...more });

SOUND_EVENTS.push(
  { id: 'invest', chosen: 'invest:0', name: 'Telemetry invested', when: 'While you hold to invest Telemetry in the orbiter: a tone at each tenth of the price, climbing. Here: the one at 50%.', level: 0.35, sounds: [
    { name: 'Catch', about: 'Stutter, barely coming through', tune: { pitch: 4, soften: 5, bright: 1.35 }, voices: [
      { wave: 'sine', freq: 740, at: 0, attack: 0.003, hold: 0.016, decay: 0.018, gain: 0.5, fm: { ratio: 1.41, depth: 0.7, decay: 0.05 }, pan: -0.3 },
      { wave: 'sine', freq: 740, at: 0.045, attack: 0.003, hold: 0.016, decay: 0.018, gain: 0.6, fm: { ratio: 1.41, depth: 0.5, decay: 0.05 }, pan: 0.3 },
      { wave: 'sine', freq: 740, at: 0.1, attack: 0.006, hold: 0.02, decay: 0.12, gain: 0.7 },
    ], room: { mix: 0.14, seconds: 0.9 } },
  ] },
  { id: 'shipDoor', chosen: 'shipDoor:0', name: 'Orbiter: between the rooms', when: 'Going from Telemetry to the Cortex or back. The move takes 0.4 seconds, and the door settles as it ends.', level: 1.2, sounds: [
    { name: 'Vent and clunk', about: 'A vent opens softly, and a heavy airlock door settles into place', voices: [
      { wave: 'noise', at: 0, attack: 0.07, hold: 0.06, decay: 0.3, gain: 0.95, band: { from: 1500, to: 520, q: 0.7 } },
      { wave: 'noise', at: 0.02, attack: 0.1, decay: 0.3, gain: 0.45, band: { from: 480, to: 300, q: 0.8 }, pan: 0.2 },
      tone(0.34, 1, 105, 46, 0.1, 0.3), tone(0.34, 0.55, 190, 92, 0.07, 0.14),
      { wave: 'noise', at: 0.34, attack: 0.001, decay: 0.05, gain: 0.45, band: { from: 420, to: 240, q: 1 } },
      tone(0.43, 0.3, 82, 52, 0.06, 0.14),
    ], room: { mix: 0.18, seconds: 1.1 } },
    { name: 'Sliding panel', about: 'A quiet motor, and a soft stop', voices: [{ wave: 'sawtooth', freq: 210, to: 330, glide: 0.25, at: 0, attack: 0.06, hold: 0.12, decay: 0.12, gain: 0.3, lowpass: { from: 500, to: 1100 } }, { wave: 'noise', at: 0, attack: 0.08, decay: 0.3, gain: 0.35, band: { from: 900, to: 1500, q: 1 } }, tone(0.3, 0.9, 300, 150, 0.06, 0.14), { wave: 'noise', at: 0.3, attack: 0.001, decay: 0.03, gain: 0.5, band: { from: 1500, to: 900, q: 1 } }], room: { mix: 0.12, seconds: 0.7 } },
    { name: 'Airlock', about: 'A burst of air, then the door', voices: [{ wave: 'noise', at: 0, attack: 0.01, decay: 0.4, gain: 1, band: { from: 3200, to: 1100, q: 1 } }, tone(0.28, 1, 250, 105, 0.12, 0.25), { wave: 'noise', at: 0.28, attack: 0.001, decay: 0.05, gain: 0.7, band: { from: 1000, to: 600, q: 1 } }, { wave: 'noise', at: 0.36, attack: 0.02, decay: 0.3, gain: 0.3, band: { from: 2400, to: 900, q: 1 } }], room: { mix: 0.18, seconds: 1 } },
  ] },
  { id: 'cortexTurn', chosen: 'cortexTurn:2', name: 'Cortex: a side going past', when: 'While the column turns, once for each side. Played at full volume here: how loud it is in the game is set on the Cortex page.', level: 0.56, sounds: [
    { name: 'Ratchet', about: 'One dry tick', voices: [click(0, 1, 2600, 2000, 0.02)] },
    { name: 'Gear tooth', about: 'A tooth dropping into place', voices: [click(0, 0.8, 1300, 800, 0.03), tone(0, 0.5, 420, 300, 0.02, 0.05)] },
    { name: 'Glass bead', about: 'A tiny glass tap', voices: [tone(0, 0.8, 1568, undefined, undefined, 0.09), tone(0, 0.2, 3140, undefined, undefined, 0.04)], room: { mix: 0.12, seconds: 0.5 } },
    { name: 'Soft tap', about: 'A muted knock', voices: [tone(0, 1, 330, 240, 0.02, 0.07)] },
  ] },
  { id: 'cortexSnap', chosen: 'cortexSnap:0', name: 'Cortex: snapping into place', when: 'When the column stops at a building. Played at full volume here: how loud it is in the game is set on the Cortex page.', level: 1.6, sounds: [
    { name: 'Clunk and latch', about: 'A low clunk, then a latch', voices: [tone(0, 1, 260, 110, 0.12, 0.2), click(0, 0.9, 1100, 800, 0.05), click(0.055, 0.6, 3200, 2600, 0.03)], room: { mix: 0.08, seconds: 0.5 } },
    { name: 'Magnetic lock', about: 'A quick pull, then a muted clunk', voices: [{ wave: 'sawtooth', freq: 220, to: 415, glide: 0.07, at: 0, attack: 0.05, decay: 0.05, gain: 0.35, lowpass: { from: 500, to: 1300 } }, tone(0.07, 1, 440, 262, 0.03, 0.2), click(0.07, 0.6, 2100, 1300, 0.035)], room: { mix: 0.12, seconds: 0.7 } },
    { name: 'Steel bolt', about: 'Metal sliding home, with a ring', voices: [tone(0, 1, 420, 215, 0.035, 0.18), click(0, 0.8, 1300, 700, 0.03), tone(0.002, 0.16, 987, undefined, undefined, 0.35), tone(0.002, 0.1, 1523, undefined, undefined, 0.2)], room: { mix: 0.14, seconds: 0.8 } },
    { name: 'Vault door', about: 'Heavy, in a large hall', voices: [tone(0, 1, 230, 95, 0.15, 0.4), { wave: 'triangle', freq: 290, to: 210, glide: 0.1, at: 0, attack: 0.002, decay: 0.3, gain: 0.5 }, click(0, 0.6, 700, 400, 0.08), click(0.12, 0.4, 1800, 1200, 0.03)], reverb: { kind: 'hall', mix: 0.35, seconds: 1.8 } },
    { name: 'Air seal', about: 'A click and a breath of pressure', voices: [click(0, 0.6, 1500, 900, 0.03), tone(0, 0.8, 294, 220, 0.05, 0.16), { wave: 'noise', at: 0.04, attack: 0.02, decay: 0.32, gain: 0.8, band: { from: 2600, to: 900, q: 1.1 } }], room: { mix: 0.16, seconds: 0.8 } },
  ] },
  { id: 'cortexFit', chosen: 'cortexFit:1', name: 'Cortex: fitting a chip', when: 'A chip goes into a slot. Played at full volume here: how loud it is in the game is set on the Cortex page.', level: 1.28, sounds: [
    { name: 'Click in', about: 'Two clicks of a connector', voices: [click(0, 0.6, 2400, 1800, 0.015), click(0.05, 1, 2000, 1300, 0.025), tone(0.05, 0.6, 430, undefined, undefined, 0.07)], room: { mix: 0.06, seconds: 0.4 } },
    { name: 'Synapse', about: 'A spark, and a tone that climbs', voices: [click(0, 0.5, 2200, 1500, 0.02), tone(0.02, 0.7, 587, 880, 0.07, 0.22), tone(0.08, 0.5, 1175, undefined, undefined, 0.35, { pan: 0.3 }), tone(0.12, 0.25, 1760, undefined, undefined, 0.4, { pan: -0.3 })], echo: { time: 0.13, feedback: 0.35, mix: 0.22 }, room: { mix: 0.16, seconds: 1 } },
    { name: 'Power on', about: 'A low hum waking up', voices: [click(0, 0.5, 1600, 1100, 0.025), { wave: 'sawtooth', freq: 196, to: 294, glide: 0.18, at: 0.02, attack: 0.1, decay: 0.35, gain: 0.5, lowpass: { from: 350, to: 1300 } }, tone(0.05, 0.45, 392, 588, 0.18, 0.4, { attack: 0.1 })], room: { mix: 0.12, seconds: 0.8 } },
    { name: 'Ceramic', about: 'Two dry taps, like fitted tiles', voices: [[0, 640, 0.7], [0.085, 480, 1]].flatMap(([at, freq, gain]) => [tone(at, gain, freq, undefined, undefined, 0.1, { fm: { ratio: 1.47, depth: 0.7, decay: 0.05 } }), click(at, gain * 0.4, 3000, 1800)]), room: { mix: 0.14, seconds: 0.6 } },
    { name: 'Glass chime', about: 'Two clear bells', voices: [[0, 880], [0.07, 1319]].map(([at, freq]) => tone(at, 0.8, freq, undefined, undefined, 0.6, { fm: { ratio: 2.01, depth: 0.6, decay: 0.3 } })), room: { mix: 0.25, seconds: 1.5 } },
  ] },
  { id: 'cortexRemove', chosen: 'cortexRemove:1', name: 'Cortex: removing a chip', when: 'A chip comes out of a slot. Played at full volume here: how loud it is in the game is set on the Cortex page.', level: 1.12, sounds: [
    { name: 'Click out', about: 'The connector, backwards', voices: [click(0, 1, 1700, 2300, 0.02), tone(0, 0.5, 330, 430, 0.03, 0.06), click(0.06, 0.4, 2600, 2000, 0.012)], room: { mix: 0.06, seconds: 0.4 } },
    { name: 'Synapse, fading', about: 'The same spark, sinking', voices: [click(0, 0.4, 2000, 1500, 0.02), tone(0.01, 0.7, 880, 440, 0.14, 0.26), tone(0.1, 0.35, 587, 392, 0.12, 0.3, { pan: -0.3 })], echo: { time: 0.13, feedback: 0.3, mix: 0.2 }, room: { mix: 0.16, seconds: 0.9 } },
    { name: 'Power down', about: 'A hum running down', voices: [click(0, 0.6, 1700, 1100, 0.025), { wave: 'sawtooth', freq: 294, to: 147, glide: 0.3, at: 0, attack: 0.01, decay: 0.4, gain: 0.5, lowpass: { from: 1300, to: 300 } }, tone(0, 0.45, 588, 294, 0.3, 0.35)], room: { mix: 0.12, seconds: 0.7 } },
    { name: 'Soft pop', about: 'A small, round pop', voices: [tone(0, 1, 300, 520, 0.05, 0.08), click(0, 0.25, 1500, 1200, 0.015)], room: { mix: 0.08, seconds: 0.4 } },
    { name: 'Air release', about: 'A click and a puff of air', voices: [click(0, 0.7, 1900, 1300, 0.02), { wave: 'noise', at: 0.01, attack: 0.01, decay: 0.24, gain: 0.8, band: { from: 1800, to: 3400, q: 1 } }], room: { mix: 0.12, seconds: 0.6 } },
  ] },
  { id: 'cortexRoom', chosen: 'cortexRoom:4', name: 'Cortex: background', when: 'A loop of 16 seconds, for as long as the Cortex is open. Here it plays once: press Stop when you have heard enough. Played at full volume here: how loud it is in the game is set on the Cortex page.', level: 0.7, sounds: [
    { name: 'Deep hull', about: 'Low and wide, far below you', loop: LOOP, voices: [hum(0.6, 55, { wave: 'triangle' }), hum(0.5, 110), hum(0.25, 220, { throb: { rate: 0.125, depth: 0.8 } }), ...air(0.7, 260, 0.8, 0.4)] },
    { name: 'Server hall', about: 'Fans and a mains hum', loop: LOOP, voices: [hum(0.2, 120, { wave: 'sawtooth', lowpass: { from: 700, to: 700 } }), hum(0.14, 240), ...air(0.8, 700, 0.7, 0.5, { throb: { rate: 11, depth: 0.25 } }), ...air(0.3, 2200, 1.2, 0.3)] },
    { name: 'Air vents', about: 'Air coming and going', loop: LOOP, voices: [...air(1, 480, 0.8, 0.6, { throb: { rate: 0.125, depth: 0.6 } }), ...air(0.35, 1500, 0.8, 0.5, { throb: { rate: 0.1875, depth: 0.8 } }), hum(0.15, 98)] },
    { name: 'Power core', about: 'Slow beats of a machine', loop: LOOP, voices: [hum(0.5, 110, { wave: 'triangle', throb: { rate: 0.5, depth: 0.7 } }), hum(0.35, 165, { throb: { rate: 0.5, depth: 0.7 } }), hum(0.2, 330, { throb: { rate: 0.25, depth: 0.9 } }), ...air(0.3, 340, 1, 0.3)] },
    { name: 'Thinking', about: 'A low hum and air, with small, far tones', loop: LOOP, voices: [hum(0.4, 110), hum(0.2, 220, { throb: { rate: 0.125, depth: 0.8 } }), ...air(0.35, 300, 0.8, 0.4),
      ...[[0.9, 1175, -0.6], [1.1, 1568, -0.4], [3.7, 880, 0.5], [6.2, 1319, 0.1], [6.35, 1760, 0.3], [6.5, 1175, 0.5], [9.4, 784, -0.5], [12.1, 1568, 0.6], [12.3, 1047, 0.4], [14.2, 1319, -0.2]].map(([at, freq, pan]) => tone(at, 0.13, freq, undefined, undefined, 0.5, { attack: 0.01, pan }))],
      echo: { time: 0.31, feedback: 0.45, mix: 0.4 }, room: { mix: 0.2, seconds: 2 } },
  ] },
);

/** Sounds that also play on the welcome screen and in the startup log (src/game/sounds.ts, SIGNALS), by key: so not to be thrown away. */
export const ALSO_USED = { 'click:0': 'Welcome screen, startup log', 'beep:0': 'Welcome screen, startup log', 'whirr:3': 'Welcome screen', 'beep:3': 'Welcome screen' };
/** What an event's versions are: 0 to 4 are FAMILIES, then MORE. A set has only its own sounds. */
export const versionsOf = (event) => event.sounds ?? [...FAMILIES, ...(MORE[event.id] ?? [])];
/** Every sound made so far, by key (event:version). (A discarded one leaves an empty number.) */
export const LIBRARY = new Map([...SOUND_EVENTS, ...SETS].flatMap((event) => versionsOf(event).flatMap((sound, version) => {
  const key = `${event.id}:${version}`;
  return sound ? [[key, { event, version, name: sound.name, about: sound.about, tune: sound.tune ?? TUNES[key] }]] : [];
})));
/** The recipe of a sound in the library, as loud as the event it's used for should be. */
export const recipeFor = (key, event) => ({ ...recipeOf(LIBRARY.get(key).event, LIBRARY.get(key).version), loudness: 0.1 * event.level });
/** The recipe of an event's version. */
export function recipeOf(event, version) {
  if (event.sounds) {
    const { voices, echo, room, speaker, reverb, loop } = event.sounds[version];
    return { voices, echo, room, speaker, reverb, loop, loudness: 0.1 * event.level };
  }
  if (version >= FAMILIES.length) {
    const { voices, echo, room } = MORE[event.id][version - FAMILIES.length];
    return { voices, echo, room, loudness: 0.1 * event.level };
  }
  const { play, echo, room } = FAMILIES[version];
  return { voices: event.tunes[version].flatMap(([n, at, gain = 1, length = 1]) => play(pitch(n), at, gain, length)), echo, room, loudness: 0.1 * event.level };
}
