// Makes short sounds from recipes: notes and noise, each with its own shape, through a shared echo and
// room. Only the browser's own Web Audio: no files, no library. A recipe is worked out once into an
// AudioBuffer (render), which then plays like any loaded sound.
const RATE = 44100;
/** Quieter than this at the end is cut off as silence. */
const SILENCE = 0.0006;
/** Never louder than this at any moment (1 = the limit before it distorts). */
const PEAK = 0.7;
/** The same "random" noise every time, so a sound always comes out the same. */
function noise(ctx, seconds, shape, channels = 1) {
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
function addVoice(ctx, v, out) {
  const hold = v.hold ?? 0;
  const fade = v.at + v.attack + hold;
  const end = fade + v.decay * 1.5;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, v.at);
  env.gain.linearRampToValueAtTime(v.gain, v.at + v.attack);
  env.gain.setValueAtTime(v.gain, fade);
  env.gain.setTargetAtTime(0, fade, v.decay / 4);
  let source;
  if (v.wave === 'noise') {
    const n = ctx.createBufferSource();
    n.buffer = noise(ctx, end - v.at, () => 1);
    source = n;
  }
  else {
    const o = ctx.createOscillator();
    const freq = v.freq ?? 440;
    o.type = v.wave;
    o.frequency.setValueAtTime(freq, v.at);
    if (v.to)
      o.frequency.exponentialRampToValueAtTime(v.to, v.at + (v.glide ?? v.attack + v.decay));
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
  let last = source;
  const filter = (type, from, to, q) => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, v.at);
    f.frequency.exponentialRampToValueAtTime(to, end);
    last = last.connect(f);
  };
  if (v.lowpass)
    filter('lowpass', v.lowpass.from, v.lowpass.to, 0.5);
  if (v.band)
    filter('bandpass', v.band.from, v.band.to, v.band.q);
  const pan = ctx.createStereoPanner();
  pan.pan.value = v.pan ?? 0;
  last.connect(env).connect(pan).connect(out);
  source.start(v.at);
  source.stop(end);
}
/** Works a recipe out into a sound (stereo), as loud as it says and with the silence at its end cut off. */
export async function render(recipe) {
  const { voices, echo, room } = recipe;
  const dry = Math.max(...voices.map((v) => v.at + v.attack + (v.hold ?? 0) + v.decay * 1.5));
  const tail = (room?.seconds ?? 0) + (echo ? echo.time * 8 : 0) + 0.1;
  const ctx = new OfflineAudioContext(2, Math.ceil((dry + tail) * RATE), RATE);
  const bus = ctx.createGain();
  bus.connect(ctx.destination);
  for (const v of voices)
    addVoice(ctx, v, bus);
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
  return finish(await ctx.startRendering(), recipe.loudness ?? 0.1);
}
function finish(raw, loudness) {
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
  while (last > step && sides.every((s) => Math.abs(s[last] * k) < SILENCE))
    last--;
  const out = new AudioBuffer({ numberOfChannels: 2, length: last + 1, sampleRate: RATE });
  // (A short fade at the very end, so cutting it can't click.)
  const fade = Math.round(RATE * 0.03);
  sides.forEach((s, c) => {
    const data = out.getChannelData(c);
    for (let i = 0; i <= last; i++)
      data[i] = s[i] * k * Math.min(1, (last - i) / fade);
  });
  return out;
}
