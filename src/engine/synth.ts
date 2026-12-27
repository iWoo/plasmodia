// Makes short sounds from recipes: notes and noise, each with its own shape, through a shared echo and
// room. Only the browser's own Web Audio: no files, no library. A recipe is worked out once into an
// AudioBuffer (render), which then plays like any loaded sound. The preview pages have the same in
// previews/sounds/synth.js: change both together.

/** One note, or one breath of noise. Times in seconds, pitches in Hz. */
export interface Voice {
  wave: 'sine' | 'triangle' | 'sawtooth' | 'square' | 'noise';
  at: number;
  /** The pitch, and the one it glides to over `glide` seconds. (Noise has none: use `band`.) */
  freq?: number;
  to?: number;
  glide?: number;
  /** How it comes in, stays and fades away. */
  attack: number;
  hold?: number;
  decay: number;
  gain: number;
  /** A second wave bending this one's pitch, for glassy and metallic tones: its pitch (times this one's), how strongly, and how fast that fades. */
  fm?: { ratio: number; depth: number; decay: number };
  /** Cuts what's above this pitch, moving from one to the other as the sound fades. */
  lowpass?: { from: number; to: number };
  /** Keeps only what's round this pitch. */
  band?: { from: number; to: number; q: number };
  /** Unsteady pitch, like a worn motor or a warm oscillator: how fast, and how far (100 = a semitone). */
  wobble?: { rate: number; cents: number }[];
  /** Loudness that beats (blades passing, mains hum): times a second (moving to `to`), and how deep (0 to 1). */
  throb?: { rate: number; to?: number; depth: number };
  /** Left (-1) to right (1). */
  pan?: number;
}

/** A small old speaker: pushed a little too hard (drive), nothing below `low` or above `high`, and a ring at `ring`. */
export interface Speaker {
  drive?: number;
  low?: number;
  high?: number;
  ring?: number;
  ringGain?: number;
}

/** A real place's reverb. `mix`: 0 is none of it, 1 nearly all. `seconds`: until it has died away. */
export interface Reverb {
  kind: 'hall' | 'room' | 'plate' | 'spring';
  mix: number;
  seconds: number;
}

export interface Recipe {
  voices: Voice[];
  echo?: { time: number; feedback: number; mix: number };
  /** The room's sound: how much of it, and how long it rings. */
  room?: { mix: number; seconds: number };
  speaker?: Speaker;
  reverb?: Reverb;
  /** How loud it comes out (its loudest tenth of a second): every recipe with the same number sounds about as loud. */
  loudness?: number;
  /** Goes round and round after this many seconds: what rings on after that is laid over its start, so there's no seam. */
  loop?: number;
}

/** A sound that rings on after `seconds`, as a loop of exactly that long. */
export function seamless(raw: AudioBuffer, seconds: number): AudioBuffer {
  const length = Math.round(seconds * raw.sampleRate);
  const out = new AudioBuffer({ numberOfChannels: raw.numberOfChannels, length, sampleRate: raw.sampleRate });
  for (let c = 0; c < raw.numberOfChannels; c++) {
    const to = out.getChannelData(c);
    raw.getChannelData(c).forEach((v, i) => (to[i % length] += v));
  }
  return out;
}

const RATE = 44100;
/** Quieter than this at the end is cut off as silence. */
const SILENCE = 0.0006;
/** Never louder than this at any moment (1 = the limit before it distorts). */
const PEAK = 0.7;
/** Short sounds excite a reverb far less than long ones: this makes it plain to hear anyway. */
const REVERB_GAIN = 1.2;

/** The same "random" noise every time, so a sound always comes out the same. */
function noise(ctx: BaseAudioContext, seconds: number, shape: (t: number) => number, channels = 1) {
  const buffer = ctx.createBuffer(channels, Math.max(1, Math.ceil(seconds * ctx.sampleRate)), ctx.sampleRate);
  let seed = 1234567;
  for (let c = 0; c < channels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 16807) % 2147483647;
      data[i] = ((seed / 2147483647) * 2 - 1) * shape(i / ctx.sampleRate);
    }
  }
  return buffer;
}

function addVoice(ctx: OfflineAudioContext, v: Voice, out: AudioNode) {
  const hold = v.hold ?? 0;
  const fade = v.at + v.attack + hold;
  const end = fade + v.decay * 1.5;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, v.at);
  env.gain.linearRampToValueAtTime(v.gain, v.at + v.attack);
  env.gain.setValueAtTime(v.gain, fade);
  env.gain.setTargetAtTime(0, fade, v.decay / 4);

  let source: AudioScheduledSourceNode;
  if (v.wave === 'noise') {
    const n = ctx.createBufferSource();
    n.buffer = noise(ctx, end - v.at, () => 1);
    source = n;
  } else {
    const o = ctx.createOscillator();
    const freq = v.freq ?? 440;
    o.type = v.wave;
    o.frequency.setValueAtTime(freq, v.at);
    if (v.to) o.frequency.exponentialRampToValueAtTime(v.to, v.at + (v.glide ?? v.attack + v.decay));
    for (const w of v.wobble ?? []) {
      const sway = ctx.createOscillator();
      const far = ctx.createGain();
      sway.frequency.value = w.rate;
      far.gain.value = w.cents;
      sway.connect(far).connect(o.detune);
      sway.start(v.at);
      sway.stop(end);
    }
    if (v.fm) {
      const bend = ctx.createOscillator();
      const depth = ctx.createGain();
      bend.frequency.value = freq * v.fm.ratio;
      depth.gain.setValueAtTime(freq * v.fm.depth, v.at);
      depth.gain.setTargetAtTime(0, v.at, v.fm.decay / 4);
      bend.connect(depth).connect(o.frequency);
      bend.start(v.at);
      bend.stop(end);
    }
    source = o;
  }
  let last: AudioNode = source;
  const filter = (type: BiquadFilterType, from: number, to: number, q: number) => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, v.at);
    f.frequency.exponentialRampToValueAtTime(to, end);
    last = last.connect(f);
  };
  if (v.lowpass) filter('lowpass', v.lowpass.from, v.lowpass.to, 0.5);
  if (v.band) filter('bandpass', v.band.from, v.band.to, v.band.q);
  if (v.throb) {
    const beat = ctx.createOscillator();
    const deep = ctx.createGain();
    const level = ctx.createGain();
    beat.frequency.setValueAtTime(v.throb.rate, v.at);
    if (v.throb.to) beat.frequency.exponentialRampToValueAtTime(v.throb.to, end);
    deep.gain.value = v.throb.depth / 2;
    level.gain.value = 1 - v.throb.depth / 2;
    beat.connect(deep).connect(level.gain);
    beat.start(v.at);
    beat.stop(end);
    last = last.connect(level);
  }
  const pan = ctx.createStereoPanner();
  pan.pan.value = v.pan ?? 0;
  last.connect(env).connect(pan).connect(out);
  source.start(v.at);
  source.stop(end);
}

/** Everything through a small old speaker: pushed a little too hard (drive), nothing below `low` or above `high`, and a ring at `ring`. */
function smallSpeaker(ctx: OfflineAudioContext, from: AudioNode, { drive = 1.5, low = 260, high = 3400, ring = 1100, ringGain = 5 }: Speaker): AudioNode {
  const push = ctx.createWaveShaper();
  // (Lopsided, as a single transistor is: that adds the even, warmer overtones.)
  push.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(drive * (i / 512 - 1) + 0.15) - Math.tanh(0.15));
  push.oversample = '4x';
  let last: AudioNode = from.connect(push);
  const filters: [BiquadFilterType, number, number, number][] = [['highpass', low, 0.7, 0], ['peaking', ring, 1.6, ringGain], ['lowpass', high, 0.7, 0], ['lowpass', Math.min(18000, high * 1.3), 0.5, 0]];
  for (const [type, freq, q, gain] of filters) {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    f.gain.value = gain;
    last = last.connect(f);
  }
  return last;
}
/**
 * What a place answers to one clap, for each ear: the sound of every reverb is this, laid over each moment of the sound.
 * `wait`: seconds before the first answer. `walls`: how many separate first bounces. `swell`: seconds until the
 * tail is full. `bright`, `dull`: the highest tones in it at the start, and at the end (air and walls eat the high ones first).
 */
const PLACES = {
  room: { wait: 0.004, walls: 14, swell: 0.012, bright: 7000, dull: 1800 },
  plate: { wait: 0, walls: 0, swell: 0.002, bright: 13000, dull: 4500 },
  hall: { wait: 0.028, walls: 9, swell: 0.07, bright: 6500, dull: 1100 },
};
function answer(ctx: OfflineAudioContext, { kind, seconds }: Reverb) {
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(2, Math.ceil((seconds + 0.05) * rate), rate);
  let seed = 7654321;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // (Down to a thousandth after `seconds`, which is how reverbs are measured.)
  const fade = (t: number) => Math.exp((-6.9 * t) / seconds);
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    if (kind === 'spring') {
      // A wave runs along a coiled spring and back, again and again. High tones run slower, so each
      // return is a little more of a chirp than the last: the "boing" of old amplifiers.
      const trip = c ? 0.041 : 0.037;
      for (let n = 1; n * trip < seconds; n++) {
        const long = 0.012 + 0.007 * n;
        const from = Math.round(n * trip * rate);
        const count = Math.min(data.length - from, Math.round(long * rate));
        let turn = 0;
        for (let i = 0; i < count; i++) {
          const along = i / (long * rate);
          turn += (2 * Math.PI * (150 + 3600 * along ** 1.5)) / rate;
          data[from + i] += Math.sin(turn) * Math.sin(Math.PI * along) * fade(n * trip + i / rate) * (n % 2 ? 1 : -1) / Math.sqrt(long * 60);
        }
      }
      continue;
    }
    const { wait, walls, swell, bright, dull } = PLACES[kind];
    const start = Math.round(wait * rate);
    let soft = 0;
    for (let i = start; i < data.length; i++) {
      const t = (i - start) / rate;
      const top = bright * (dull / bright) ** Math.min(1, t / (seconds * 0.6));
      soft += (1 - Math.exp((-2 * Math.PI * top) / rate)) * (random() * 2 - 1 - soft);
      data[i] = soft * Math.min(1, t / swell) * fade(t);
    }
    // The first bounces, off the nearest walls: these tell the ear how big the place is.
    for (let n = 0; n < walls; n++) {
      const t = wait + (0.004 + 0.07 * random()) * (kind === 'hall' ? 1.3 : 0.7);
      const i = Math.round(t * rate);
      if (i < data.length)
        data[i] += (random() < 0.5 ? -1 : 1) * 2.5 * (1 - n / (walls * 1.5));
    }
  }
  return buffer;
}

/** Works a recipe out into a sound (stereo), as loud as it says and with the silence at its end cut off. */
export async function render(recipe: Recipe): Promise<AudioBuffer> {
  const { voices, echo, room, speaker, reverb } = recipe;
  const dry = Math.max(...voices.map((v) => v.at + v.attack + (v.hold ?? 0) + v.decay * 1.5));
  const tail = (room?.seconds ?? 0) + (echo ? echo.time * 8 : 0) + (reverb ? reverb.seconds : 0) + 0.1;
  const ctx = new OfflineAudioContext(2, Math.ceil((dry + tail) * RATE), RATE);
  const mix = ctx.createGain();
  const bus = speaker ? smallSpeaker(ctx, mix, speaker) : mix;
  const direct = ctx.createGain();
  bus.connect(direct).connect(ctx.destination);
  for (const v of voices) addVoice(ctx, v, mix);
  const roomIn = ctx.createGain();
  if (echo) {
    const delay = ctx.createDelay(2);
    const back = ctx.createGain();
    const wet = ctx.createGain();
    const soft = ctx.createBiquadFilter();
    delay.delayTime.value = echo.time;
    back.gain.value = echo.feedback;
    wet.gain.value = echo.mix;
    // (Each repeat duller than the last.)
    soft.type = 'lowpass';
    soft.frequency.value = 2200;
    bus.connect(delay).connect(soft).connect(back).connect(delay);
    soft.connect(wet).connect(ctx.destination);
    wet.connect(roomIn);
  }
  if (room) {
    const c = ctx.createConvolver();
    const soft = ctx.createBiquadFilter();
    const wet = ctx.createGain();
    c.buffer = noise(ctx, room.seconds, (t) => Math.min(1, t / 0.01) * Math.exp((-5 * t) / room.seconds), 2);
    soft.type = 'lowpass';
    soft.frequency.value = 3200;
    wet.gain.value = room.mix;
    bus.connect(roomIn);
    roomIn.connect(c).connect(soft).connect(wet).connect(ctx.destination);
  }
  if (reverb) {
    const c = ctx.createConvolver();
    const wet = ctx.createGain();
    c.buffer = answer(ctx, reverb);
    wet.gain.value = reverb.mix ** 2 * REVERB_GAIN;
    direct.gain.value = 1 - reverb.mix * 0.8;
    bus.connect(c);
    roomIn.connect(c);
    c.connect(wet).connect(ctx.destination);
  }
  return finish(await ctx.startRendering(), recipe.loudness ?? 0.1);
}

function finish(raw: AudioBuffer, loudness: number): AudioBuffer {
  const sides = [raw.getChannelData(0), raw.getChannelData(1)];
  const step = Math.round(RATE / 10);
  let loudest = 0;
  let peak = 0;
  for (let i = 0; i < raw.length; i += step) {
    let sum = 0;
    const to = Math.min(raw.length, i + step);
    for (let j = i; j < to; j++)
      for (const s of sides) {
        sum += s[j] * s[j];
        peak = Math.max(peak, Math.abs(s[j]));
      }
    loudest = Math.max(loudest, Math.sqrt(sum / (2 * step)));
  }
  const k = Math.min(loudness / Math.max(1e-6, loudest), PEAK / Math.max(1e-6, peak));
  let last = raw.length - 1;
  while (last > step && sides.every((s) => Math.abs(s[last] * k) < SILENCE)) last--;
  const out = new AudioBuffer({ numberOfChannels: 2, length: last + 1, sampleRate: RATE });
  // (A short fade at the very end, so cutting it can't click.)
  const fade = Math.round(RATE * 0.03);
  sides.forEach((s, c) => {
    const data = out.getChannelData(c);
    for (let i = 0; i <= last; i++) data[i] = s[i] * k * Math.min(1, (last - i) / fade);
  });
  return out;
}
