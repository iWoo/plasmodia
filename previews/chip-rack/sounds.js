// The Cortex's sounds: several to choose from for each moment, a room to hear all the time, and music that sounds
// farther away from in here. All made by code (synth.js), except a track of your own (stream.js).

import { StreamLoop } from './stream.js';
import { render } from './synth.js';

const NONE = { name: 'None' };
/** A dry click: a very short burst of noise. */
const click = (at, gain, from, to = from * 0.6, decay = 0.02) => ({ wave: 'noise', at, attack: 0.0008, decay, gain, band: { from, to, q: 1.6 } });
const tone = (at, gain, freq, to, glide, decay, more) => ({ wave: 'sine', at, attack: 0.002, decay, gain, freq, to, glide, ...more });

/** Each moment, how loud it is beside the others, and its sounds. */
export const MOMENTS = {
  turn: { title: 'A side going past', level: 0.35, sounds: {
    none: NONE,
    ratchet: { name: 'Ratchet', voices: [click(0, 1, 2600, 2000, 0.02)] },
    gear: { name: 'Gear tooth', voices: [click(0, 0.8, 1300, 800, 0.03), tone(0, 0.5, 420, 300, 0.02, 0.05)] },
    glass: { name: 'Glass bead', voices: [tone(0, 0.8, 1568, undefined, undefined, 0.09), tone(0, 0.2, 3140, undefined, undefined, 0.04)], room: { mix: 0.12, seconds: 0.5 } },
    soft: { name: 'Soft tap', voices: [tone(0, 1, 330, 240, 0.02, 0.07)] },
  } },
  snap: { title: 'Snapping into place', level: 1, sounds: {
    none: NONE,
    clunk: { name: 'Clunk and latch', voices: [tone(0, 1, 260, 110, 0.12, 0.2), click(0, 0.9, 1100, 800, 0.05), click(0.055, 0.6, 3200, 2600, 0.03)], room: { mix: 0.08, seconds: 0.5 } },
    magnet: { name: 'Magnetic lock', voices: [{ wave: 'sawtooth', freq: 220, to: 415, glide: 0.07, at: 0, attack: 0.05, decay: 0.05, gain: 0.35, lowpass: { from: 500, to: 1300 } }, tone(0.07, 1, 440, 262, 0.03, 0.2), click(0.07, 0.6, 2100, 1300, 0.035)], room: { mix: 0.12, seconds: 0.7 } },
    bolt: { name: 'Steel bolt', voices: [tone(0, 1, 420, 215, 0.035, 0.18), click(0, 0.8, 1300, 700, 0.03), tone(0.002, 0.16, 987, undefined, undefined, 0.35), tone(0.002, 0.1, 1523, undefined, undefined, 0.2)], room: { mix: 0.14, seconds: 0.8 } },
    vault: { name: 'Vault door', voices: [tone(0, 1, 230, 95, 0.15, 0.4), { wave: 'triangle', freq: 290, to: 210, glide: 0.1, at: 0, attack: 0.002, decay: 0.3, gain: 0.5 }, click(0, 0.6, 700, 400, 0.08), click(0.12, 0.4, 1800, 1200, 0.03)], reverb: { kind: 'hall', mix: 0.35, seconds: 1.8 } },
    seal: { name: 'Air seal', voices: [click(0, 0.6, 1500, 900, 0.03), tone(0, 0.8, 294, 220, 0.05, 0.16), { wave: 'noise', at: 0.04, attack: 0.02, decay: 0.32, gain: 0.8, band: { from: 2600, to: 900, q: 1.1 } }], room: { mix: 0.16, seconds: 0.8 } },
  } },
  fit: { title: 'Fitting a chip', level: 0.8, sounds: {
    none: NONE,
    contact: { name: 'Click in', voices: [click(0, 0.6, 2400, 1800, 0.015), click(0.05, 1, 2000, 1300, 0.025), tone(0.05, 0.6, 430, undefined, undefined, 0.07)], room: { mix: 0.06, seconds: 0.4 } },
    synapse: { name: 'Synapse', voices: [click(0, 0.5, 2200, 1500, 0.02), tone(0.02, 0.7, 587, 880, 0.07, 0.22), tone(0.08, 0.5, 1175, undefined, undefined, 0.35, { pan: 0.3 }), tone(0.12, 0.25, 1760, undefined, undefined, 0.4, { pan: -0.3 })], echo: { time: 0.13, feedback: 0.35, mix: 0.22 }, room: { mix: 0.16, seconds: 1 } },
    power: { name: 'Power on', voices: [click(0, 0.5, 1600, 1100, 0.025), { wave: 'sawtooth', freq: 196, to: 294, glide: 0.18, at: 0.02, attack: 0.1, decay: 0.35, gain: 0.5, lowpass: { from: 350, to: 1300 } }, tone(0.05, 0.45, 392, 588, 0.18, 0.4, { attack: 0.1 })], room: { mix: 0.12, seconds: 0.8 } },
    ceramic: { name: 'Ceramic', voices: [[0, 640, 0.7], [0.085, 480, 1]].flatMap(([at, freq, gain]) => [tone(at, gain, freq, undefined, undefined, 0.1, { fm: { ratio: 1.47, depth: 0.7, decay: 0.05 } }), click(at, gain * 0.4, 3000, 1800)]), room: { mix: 0.14, seconds: 0.6 } },
    chime: { name: 'Glass chime', voices: [[0, 880], [0.07, 1319]].map(([at, freq]) => tone(at, 0.8, freq, undefined, undefined, 0.6, { fm: { ratio: 2.01, depth: 0.6, decay: 0.3 } })), room: { mix: 0.25, seconds: 1.5 } },
  } },
  remove: { title: 'Removing a chip', level: 0.7, sounds: {
    none: NONE,
    unclick: { name: 'Click out', voices: [click(0, 1, 1700, 2300, 0.02), tone(0, 0.5, 330, 430, 0.03, 0.06), click(0.06, 0.4, 2600, 2000, 0.012)], room: { mix: 0.06, seconds: 0.4 } },
    fade: { name: 'Synapse, fading', voices: [click(0, 0.4, 2000, 1500, 0.02), tone(0.01, 0.7, 880, 440, 0.14, 0.26), tone(0.1, 0.35, 587, 392, 0.12, 0.3, { pan: -0.3 })], echo: { time: 0.13, feedback: 0.3, mix: 0.2 }, room: { mix: 0.16, seconds: 0.9 } },
    down: { name: 'Power down', voices: [click(0, 0.6, 1700, 1100, 0.025), { wave: 'sawtooth', freq: 294, to: 147, glide: 0.3, at: 0, attack: 0.01, decay: 0.4, gain: 0.5, lowpass: { from: 1300, to: 300 } }, tone(0, 0.45, 588, 294, 0.3, 0.35)], room: { mix: 0.12, seconds: 0.7 } },
    pop: { name: 'Soft pop', voices: [tone(0, 1, 300, 520, 0.05, 0.08), click(0, 0.25, 1500, 1200, 0.015)], room: { mix: 0.08, seconds: 0.4 } },
    air: { name: 'Air release', voices: [click(0, 0.7, 1900, 1300, 0.02), { wave: 'noise', at: 0.01, attack: 0.01, decay: 0.24, gain: 0.8, band: { from: 1800, to: 3400, q: 1 } }], room: { mix: 0.12, seconds: 0.6 } },
  } },
};

// Loops: whole numbers of waves fit in each, and what rings on after the end is laid over the start, so there's no seam.
const LOOP = 16;
/** Air or a tone through the whole loop. (Two noises half a loop apart, so one covers the other's join.) */
const air = (gain, from, q, pan, more) => [0, LOOP / 2].map((at) => ({ wave: 'noise', at, attack: 3, hold: LOOP / 2 - 3, decay: 6, gain, band: { from, to: from, q }, pan: at ? -pan : pan, ...more }));
const hum = (gain, freq, more) => ({ wave: 'sine', freq, at: 0, attack: 2, hold: LOOP - 2, decay: 4, gain, ...more });
export const ROOMS = {
  none: NONE,
  hull: { name: 'Deep hull', voices: [hum(0.6, 55, { wave: 'triangle' }), hum(0.5, 110), hum(0.25, 220, { throb: { rate: 0.125, depth: 0.8 } }), ...air(0.7, 260, 0.8, 0.4)] },
  servers: { name: 'Server hall', voices: [hum(0.2, 120, { wave: 'sawtooth', lowpass: { from: 700, to: 700 } }), hum(0.14, 240), ...air(0.8, 700, 0.7, 0.5, { throb: { rate: 11, depth: 0.25 } }), ...air(0.3, 2200, 1.2, 0.3)] },
  vents: { name: 'Air vents', voices: [...air(1, 480, 0.8, 0.6, { throb: { rate: 0.125, depth: 0.6 } }), ...air(0.35, 1500, 0.8, 0.5, { throb: { rate: 0.1875, depth: 0.8 } }), hum(0.15, 98)] },
  reactor: { name: 'Power core', voices: [hum(0.5, 110, { wave: 'triangle', throb: { rate: 0.5, depth: 0.7 } }), hum(0.35, 165, { throb: { rate: 0.5, depth: 0.7 } }), hum(0.2, 330, { throb: { rate: 0.25, depth: 0.9 } }), ...air(0.3, 340, 1, 0.3)] },
  thinking: { name: 'Thinking', voices: [hum(0.4, 110), hum(0.2, 220, { throb: { rate: 0.125, depth: 0.8 } }), ...air(0.35, 300, 0.8, 0.4),
    ...[[0.9, 1175, -0.6], [1.1, 1568, -0.4], [3.7, 880, 0.5], [6.2, 1319, 0.1], [6.35, 1760, 0.3], [6.5, 1175, 0.5], [9.4, 784, -0.5], [12.1, 1568, 0.6], [12.3, 1047, 0.4], [14.2, 1319, -0.2]].map(([at, freq, pan]) => tone(at, 0.13, freq, undefined, undefined, 0.5, { attack: 0.01, pan }))],
    echo: { time: 0.31, feedback: 0.45, mix: 0.4 }, room: { mix: 0.2, seconds: 2 } },
};
const chord = (at, notes, long = 4) => notes.flatMap((freq, i) => [-1, 1].map((s) => ({ wave: 'sawtooth', freq: freq * (1 + s * 0.002), at, attack: 2.2, hold: long - 2, decay: 5, gain: 0.3 - i * 0.04, lowpass: { from: 1500, to: 900 }, pan: s * 0.5 })));
const bell = (at, freq, gain = 0.3) => tone(at, gain, freq, undefined, undefined, 2.2, { attack: 0.006, fm: { ratio: 2.01, depth: 0.9, decay: 0.5 }, pan: Math.sin(at) * 0.5 });
export const MUSIC = {
  none: NONE,
  pads: { name: 'Stand-in: calm pads', voices: [...chord(0, [147, 220, 349]), ...chord(4, [117, 233, 349]), ...chord(8, [175, 262, 440]), ...chord(12, [131, 262, 392]), ...[[0.5, 880], [3, 1175], [5.5, 932], [8.5, 1047], [10.5, 1319], [13, 784], [14.5, 1047]].map(([at, f]) => bell(at, f))], room: { mix: 0.3, seconds: 2.5 } },
  pulse: { name: 'Stand-in: with a beat', voices: [...chord(0, [147, 220, 349], 8), ...chord(8, [117, 233, 349], 8), ...Array.from({ length: 32 }, (_, i) => bell(i / 2, [587, 880, 698, 1175][i % 4], 0.16)), ...Array.from({ length: 16 }, (_, i) => tone(i, 0.8, 130, 55, 0.08, 0.25)), ...Array.from({ length: 16 }, (_, i) => click(i + 0.5, 0.25, 6000, 5000, 0.05))], room: { mix: 0.18, seconds: 1.5 } },
  mine: { name: 'My own MP3' },
};
/** How music from outside sounds in here: the highest tones that get through, how loud, and how much of the room's echo. */
export const WALLS = {
  clear: { name: 'Not muffled', high: 20000, level: 1, echo: 0 },
  door: { name: 'Through a door', high: 1400, level: 0.85, echo: 0.15 },
  deep: { name: 'Deep inside', high: 600, level: 0.8, echo: 0.4 },
  hull: { name: 'Through the hull', high: 280, level: 0.9, echo: 0.25 },
};

let ctx = null;
let nodes = null;
let own = null;
let wanted = null;

function begin() {
  if (ctx) return;
  ctx = new AudioContext();
  const master = new DynamicsCompressorNode(ctx, { threshold: -10, ratio: 6 });
  master.connect(ctx.destination);
  const room = new GainNode(ctx, { gain: 0 });
  room.connect(master);
  // Music, through two filters (one alone lets too much through), and beside it the echo of a large room.
  const music = new GainNode(ctx, { gain: 1 });
  const walls = [1, 2].map(() => new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 20000, Q: 0.5 }));
  const direct = new GainNode(ctx, { gain: 1 });
  const wet = new GainNode(ctx, { gain: 0 });
  const answer = ctx.createBuffer(2, ctx.sampleRate * 2.5, ctx.sampleRate);
  for (const c of [0, 1]) answer.getChannelData(c).forEach((_, i, data) => (data[i] = (Math.random() * 2 - 1) * Math.exp((-6.9 * i) / data.length)));
  music.connect(walls[0]).connect(walls[1]).connect(direct).connect(master);
  walls[1].connect(new ConvolverNode(ctx, { buffer: answer })).connect(wet).connect(master);
  nodes = { master, room, music, walls, direct, wet, playing: {} };
}
// (Browsers only allow sound after a press; phones, once the finger lifts.)
for (const name of ['pointerdown', 'pointerup', 'click', 'keydown'])
  window.addEventListener(name, () => {
    begin();
    if (ctx.state !== 'running' && !document.hidden) void ctx.resume();
    if (wanted) scene(wanted);
    // (Once is enough.)
    if (name !== 'pointerdown' && own && !own.opened) { own.opened = true; own.unlock(); }
  }, true);
document.addEventListener('visibilitychange', () => void (document.hidden ? ctx?.suspend() : ctx?.resume()));

const made = new Map();
/** Works a sound out once. */
const ready = (key, make) => made.get(key) ?? (made.set(key, make()), made.get(key));
const moment = (event, id) => ready(`${event} ${id}`, () => render({ ...MOMENTS[event].sounds[id], loudness: 0.16 * MOMENTS[event].level }));
/** Gets a sound ready before it's needed. */
export const prepare = (event, id) => void (MOMENTS[event].sounds[id].voices && moment(event, id));

export async function play(event, id, volume) {
  if (!ctx || !volume || !MOMENTS[event].sounds[id].voices) return;
  const asked = performance.now();
  const buffer = await moment(event, id);
  // (Too late to belong to what happened: better not at all.)
  if (performance.now() - asked > 400) return;
  const source = new AudioBufferSourceNode(ctx, { buffer });
  source.connect(new GainNode(ctx, { gain: volume })).connect(nodes.master);
  source.start();
}

const loop = (recipe, loudness) => ready(`loop ${recipe.name}`, async () => {
  const raw = await render({ ...recipe, loudness });
  const n = LOOP * raw.sampleRate;
  const out = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: raw.sampleRate });
  for (const c of [0, 1]) {
    const to = out.getChannelData(c);
    raw.getChannelData(c).forEach((v, i) => (to[i % n] += v));
  }
  return out;
});
/** Keeps one loop playing in a place (`room` or `music`), fading from the last one. */
async function keep(place, id, recipe, loudness) {
  const old = nodes.playing[place];
  if (old?.id === id) return;
  const entry = { id };
  nodes.playing[place] = entry;
  if (old?.gain) {
    old.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
    old.source.stop(ctx.currentTime + 2.5);
  }
  if (!recipe?.voices) return;
  const buffer = await loop(recipe, loudness);
  // (Something else was chosen meanwhile.)
  if (nodes.playing[place] !== entry) return;
  entry.source = new AudioBufferSourceNode(ctx, { buffer, loop: true });
  entry.gain = new GainNode(ctx, { gain: 0 });
  entry.gain.gain.setTargetAtTime(1, ctx.currentTime, 0.5);
  entry.source.connect(entry.gain).connect(nodes[place]);
  entry.source.start();
}

/** What should be heard now. { inside, room, roomLoud, music, musicLoud, walls } */
export function scene(s) {
  wanted = s;
  if (!ctx) return;
  void keep('room', s.room, ROOMS[s.room], 0.07);
  void keep('music', s.music, MUSIC[s.music], 0.12);
  if (own) {
    if (s.music === 'mine' && !own.playing) own.start(1);
    else if (s.music !== 'mine' && own.playing) own.stop(1);
  }
  const wall = s.inside ? WALLS[s.walls] : WALLS.clear;
  const to = (param, v, slow = 0.25) => param.setTargetAtTime(v, ctx.currentTime, slow);
  to(nodes.room.gain, s.inside ? s.roomLoud : 0, 0.4);
  to(nodes.music.gain, s.musicLoud);
  for (const f of nodes.walls) to(f.frequency, wall.high);
  to(nodes.direct.gain, wall.level * (1 - wall.echo * 0.5));
  to(nodes.wet.gain, wall.echo);
}

/** A track from this computer or phone. It isn't sent anywhere. */
export function useTrack(file) {
  begin();
  own?.stop(0.5);
  own = new StreamLoop(ctx, nodes.music, URL.createObjectURL(file), { volume: 0.5, crossfade: 4 });
  if (wanted) scene(wanted);
}
/** For testing: how loud it is just now. */
export function listen() {
  begin();
  const ear = new AnalyserNode(ctx, { fftSize: 2048 });
  nodes.master.connect(ear);
  const data = new Float32Array(2048);
  const bins = new Float32Array(1024);
  return () => {
    ear.getFloatTimeDomainData(data);
    ear.getFloatFrequencyData(bins);
    const high = bins.slice(Math.round(2000 / (ctx.sampleRate / 2048)), Math.round(8000 / (ctx.sampleRate / 2048)));
    return { state: ctx.state, loud: Math.hypot(...data) / Math.sqrt(data.length), high: Math.max(...high) };
  };
}
