// The clicks and beeps this page can play: copies of the ones on the sound page (previews/sounds/recipes.js).
// `tune`: the slider settings chosen for one there (applied by tune.js).
export const SETS = [
  { id: 'click', set: 'Glitch and tech', name: 'Clicks', when: 'Switches, relays and contacts.', level: 0.45, sounds: [
    { name: 'Toggle', about: 'A heavy metal switch: the spring loads, then snaps over',
      voices: [
        { wave: 'noise', at: 0, attack: 0.001, decay: 0.012, gain: 0.25, band: { from: 2400, to: 1800, q: 2 } },
        { wave: 'noise', at: 0.055, attack: 0.0008, decay: 0.02, gain: 1, band: { from: 2100, to: 1300, q: 1.1 } },
        ...[[1310, 0.05, 0.3], [2170, 0.035, 0.2], [430, 0.06, 0.6]].map(([freq, decay, gain]) => ({ wave: 'sine', freq, at: 0.055, attack: 0.001, decay, gain })),
      ], speaker: { drive: 1.3, high: 4200, ring: 1500, ringGain: 3 }, room: { mix: 0.08, seconds: 0.35 } },
    { name: 'Relay coil', about: 'A coil hums, pulls its contact shut, and lets go',
      voices: [
        { wave: 'sawtooth', freq: 120, at: 0, attack: 0.015, hold: 0.2, decay: 0.03, gain: 0.22, lowpass: { from: 900, to: 800 } },
        ...[[0.03, 1], [0.043, 0.45], [0.05, 0.2], [0.24, 0.6]].flatMap(([at, gain]) => [
          { wave: 'noise', at, attack: 0.0008, decay: 0.014, gain, band: { from: 2300, to: 1500, q: 1.6 } },
          { wave: 'sine', freq: 620, to: 480, glide: 0.02, at, attack: 0.001, decay: 0.035, gain: gain * 0.6 },
        ]),
      ], speaker: { drive: 1.4 }, room: { mix: 0.06, seconds: 0.3 } },
    { name: 'Rotary dial', about: 'A telephone dial running back: seven even ticks and a stop',
      voices: [
        ...Array.from({ length: 7 }, (_, i) => [i * 0.066, 0.7]).concat([[0.5, 1]]).flatMap(([at, gain], i) => [
          { wave: 'noise', at, attack: 0.0008, decay: i === 7 ? 0.03 : 0.012, gain, band: { from: i === 7 ? 1400 : 2000, to: 1200, q: 1.8 } },
          { wave: 'triangle', freq: i === 7 ? 340 : 560, at, attack: 0.001, decay: i === 7 ? 0.07 : 0.025, gain: gain * 0.6 },
        ]),
        { wave: 'noise', at: 0, attack: 0.02, hold: 0.43, decay: 0.04, gain: 0.16, band: { from: 1000, to: 1200, q: 2 }, throb: { rate: 30, depth: 0.8 } },
      ], speaker: { drive: 1.3, high: 3000 }, room: { mix: 0.06, seconds: 0.35 } },
    { name: 'Counter tube', about: 'A radiation counter: bare pops at uneven moments',
      voices: [[0, 1], [0.07, 0.8], [0.095, 0.9], [0.21, 1], [0.35, 0.85], [0.372, 0.7], [0.4, 0.9], [0.56, 1]].flatMap(([at, gain]) => [
        { wave: 'triangle', freq: 1050, to: 700, glide: 0.004, at, attack: 0.0004, decay: 0.009, gain },
        { wave: 'noise', at, attack: 0.0004, decay: 0.005, gain: gain * 0.5, band: { from: 2600, to: 2000, q: 1 } },
      ]), speaker: { drive: 2.2, low: 400, ring: 1300, ringGain: 7 }, room: { mix: 0.03, seconds: 0.3 } },
    { name: 'Solenoid', about: 'A magnet throws a steel bolt: a dull thunk with a ring in the frame',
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
      voices: [
        { wave: 'noise', at: 0, attack: 0.001, decay: 0.012, gain: 0.35, band: { from: 1900, to: 1300, q: 1.5 } },
        { wave: 'sine', freq: 588, to: 600, glide: 0.12, at: 0.03, attack: 0.02, hold: 0.42, decay: 0.05, gain: 0.7, wobble: [{ rate: 1.7, cents: 7 }, { rate: 4.3, cents: 3 }] },
        { wave: 'sine', freq: 120, at: 0.03, attack: 0.02, hold: 0.42, decay: 0.05, gain: 0.25 },
        { wave: 'noise', at: 0.47, attack: 0.001, decay: 0.01, gain: 0.25, band: { from: 1700, to: 1200, q: 1.5 } },
      ], speaker: { drive: 1.8, low: 220, ring: 900, ringGain: 3 } },
    { name: 'Stutter', about: 'A tone that catches, repeats, and comes through',
      voices: [
        ...[0, 0.045, 0.09, 0.15].map((at, i) => ({ wave: 'sine', freq: 740, at, attack: 0.003, hold: 0.016, decay: 0.018, gain: 0.5 + i * 0.08, fm: { ratio: 1.41, depth: 0.7 - i * 0.18, decay: 0.05 }, pan: i % 2 ? 0.3 : -0.3 })),
        { wave: 'sine', freq: 740, at: 0.23, attack: 0.006, hold: 0.07, decay: 0.24, gain: 0.85 },
        { wave: 'noise', at: 0.13, attack: 0.001, decay: 0.02, gain: 0.35, band: { from: 3000, to: 2000, q: 2 } },
      ], room: { mix: 0.14, seconds: 0.9 } },
    { name: 'Board buzzer', about: 'A small buzzer soldered to a circuit board: two short, rough buzzes',
      voices: [[0, 0.07], [0.15, 0.13]].flatMap(([at, hold]) => [
        { wave: 'square', freq: 392, to: 410, glide: 0.02, at, attack: 0.004, hold, decay: 0.018, gain: 0.5, throb: { rate: 98, depth: 0.45 }, wobble: [{ rate: 31, cents: 16 }] },
        { wave: 'square', freq: 397, at, attack: 0.004, hold, decay: 0.018, gain: 0.25 },
      ]), speaker: { drive: 1.6, low: 480, high: 2600, ring: 1700, ringGain: 7 }, room: { mix: 0.05, seconds: 0.3 } },
    { name: 'Dual tone', about: 'Telephone keypad tones: three pairs of plain notes down a line',
      voices: [[0, 770, 1336], [0.13, 697, 1209], [0.26, 852, 1477]].flatMap(([at, a, b]) => [a, b].map((freq) => (
        { wave: 'sine', freq, at, attack: 0.004, hold: 0.07, decay: 0.012, gain: 0.45, wobble: [{ rate: 2.3, cents: 3 }] }
      ))), speaker: { drive: 1.5, low: 320, high: 2900, ring: 1000, ringGain: 2 } },
  ] },
];
