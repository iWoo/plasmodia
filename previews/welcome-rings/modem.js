// An old telephone modem making its connection, played live: how well the rings line up (0 to 1) is how far it has
// got, so moving them apart runs it backwards. Built from what the real ones sent, but softer. Its last part plays
// notes made beforehand (endings.js), so those can be tuned like any other sound.
import { PATTERN } from './endings.js';

/** The stages, by alignment: [from, to]. They overlap a little. */
export const STAGES = { dial: [-1, 0.2], answer: [0.2, 0.38], talk: [0.38, 0.6], merge: [0.6, 0.86], carrier: [0.86, 2] };
const BLEND = 0.03;
/** What the first stage can be. All but the dialling head for the answer tone (ANSWER), which comes next. */
export const STARTS = ['static', 'hunt', 'pulse', 'chirp', 'dial'];
const ANSWER = 2100;
/** The two tones it ends on, calm. */
const CARRIER = [600, 900];
/** Telephone keys: a low and a high tone each. The number is made up. */
const LOW = [697, 770, 852, 941];
const HIGH = [1209, 1336, 1477];
const NUMBER = [[0, 1], [2, 0], [1, 2], [3, 1], [0, 0], [2, 2], [1, 0], [1, 1], [2, 1], [0, 2]];
const KEY = 0.13; // seconds a key takes, the last third of it silent
/** The two machines' tones while they talk (two each, for the 0s and 1s), and how long one bit lasts. */
const TALK = [[980, 1180], [1650, 1850]];
const BIT = 0.012;
/** How it's heard: the telephone line's range, and the echo behind it. */
export const LINES = { near: { low: 300, high: 3200, echo: 0, loud: 1 }, far: { low: 350, high: 1500, echo: 0.45, loud: 0.8 } };

const share = (m, [from, to]) => Math.max(0, Math.min(1, (m - from) / BLEND + 0.5, (to - m) / BLEND + 0.5));

export function createModem(ctx, target) {
  const out = new GainNode(ctx, { gain: 0 });
  const low = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 300 });
  const high = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 3200 });
  const echo = new GainNode(ctx, { gain: 0 });
  const delay = new DelayNode(ctx, { delayTime: 0.17, maxDelayTime: 1 });
  low.connect(high).connect(out).connect(target);
  high.connect(delay).connect(echo).connect(out);
  echo.connect(delay);
  const stage = () => {
    const gain = new GainNode(ctx, { gain: 0 });
    gain.connect(low);
    return gain;
  };
  const tone = (into, frequency, gain, type = 'sine') => {
    const osc = new OscillatorNode(ctx, { type, frequency });
    const level = new GainNode(ctx, { gain });
    osc.connect(level).connect(into);
    osc.start();
    return { f: osc.frequency, g: level.gain };
  };
  const parts = Object.fromEntries(Object.keys(STAGES).map((id) => [id, stage()]));
  // (The ending isn't squeezed through the telephone line, unless it's far away: its own sliders decide how it sounds.)
  const open = new GainNode(ctx, { gain: 1 });
  const squeezed = new GainNode(ctx, { gain: 0 });
  open.connect(out);
  squeezed.connect(low);
  for (const id of ['merge', 'carrier']) {
    parts[id].disconnect();
    parts[id].connect(open);
    parts[id].connect(squeezed);
  }
  // The first stage, in each of its forms: only the chosen one is let through.
  const starts = Object.fromEntries(STARTS.map((id) => {
    const into = new GainNode(ctx, { gain: 0 });
    into.connect(parts.dial);
    return [id, { into }];
  }));
  const keys = [tone(starts.dial.into, LOW[0], 0), tone(starts.dial.into, HIGH[0], 0)];
  const whistle = tone(starts.static.into, 1400, 0);
  const hunter = tone(starts.hunt.into, 900, 0.3);
  const shadow = tone(starts.hunt.into, 1350, 0.07);
  const pulse = tone(starts.pulse.into, 700, 0);
  const over = tone(starts.pulse.into, 1400, 0);
  const chirp = tone(starts.chirp.into, 1200, 0);
  const answer = tone(parts.answer, ANSWER, 0.3);
  tone(parts.answer, 1050, 0.12);
  const talk = [tone(parts.talk, TALK[0][0], 0.26), tone(parts.talk, TALK[1][0], 0.18)];
  const noise = new AudioBuffer({ length: ctx.sampleRate * 2, sampleRate: ctx.sampleRate, numberOfChannels: 1 });
  noise.copyToChannel(Float32Array.from({ length: noise.length }, () => Math.random() * 2 - 1), 0);
  const air = new AudioBufferSourceNode(ctx, { buffer: noise, loop: true });
  air.start();
  // (Soft noise behind the whistle, and a trace of it behind the hunting tone.)
  const hiss = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 1100, Q: 0.8 });
  const hissLevel = new GainNode(ctx, { gain: 0.4 });
  const trace = new GainNode(ctx, { gain: 0.06 });
  air.connect(hiss).connect(hissLevel).connect(starts.static.into);
  hiss.connect(trace).connect(starts.hunt.into);
  // Connected: only the carrier, calm, with a second tone a fifth above.
  const carrier = [0.26, 0.14].map((gain, i) => tone(parts.carrier, CARRIER[i], gain));
  // The two sides of the ending.
  const sides = [-1, 1].map((side) => {
    const pan = new StereoPannerNode(ctx, { pan: side });
    pan.connect(parts.merge);
    return { side, pan };
  });

  let send = 0; // when the ending's next note is due
  let sent = 0;
  let beat = 0; // when the next pulse, or chirp, is due
  let done = 0; // everything up to here is already planned
  /** Called every frame: at time `at`, aligned this well, this loud (0: silent). `ending`: from prepare() in endings.js, once it's ready. */
  function set(at, aligned, loud, line = 'near', start = 'static', ending = null) {
    const { low: from, high: to, echo: back, loud: more } = LINES[line];
    out.gain.setTargetAtTime(loud * more, at, loud ? 0.02 : 0.08);
    low.frequency.setTargetAtTime(from, at, 0.02);
    high.frequency.setTargetAtTime(to, at, 0.02);
    echo.gain.setTargetAtTime(back, at, 0.02);
    open.gain.setTargetAtTime(line === 'far' ? 0 : 1, at, 0.02);
    squeezed.gain.setTargetAtTime(line === 'far' ? 1 : 0, at, 0.02);
    for (const [id, span] of Object.entries(STAGES)) {
      // (The ending's last notes ring on over the carrier.)
      parts[id].gain.setTargetAtTime(share(aligned, id === 'merge' ? [span[0], 2] : span), at, 0.012);
    }
    // How far the two sides have come together, 0 to 1.
    const order = Math.min(1, Math.max(0, (aligned - STAGES.merge[0]) / (STAGES.merge[1] - STAGES.merge[0])));
    for (const s of sides) s.pan.pan.setTargetAtTime(s.side * (1 - order), at, 0.03);
    if (ending) {
      carrier.forEach((c, i) => {
        c.f.setTargetAtTime(CARRIER[i] * ending.up, at, 0.02);
        c.g.setTargetAtTime([0.26, 0.14][i] * ending.volume, at, 0.02);
      });
    }
    for (const [id, s] of Object.entries(starts)) s.into.gain.setTargetAtTime(id === start ? 1 : 0, at, 0.02);
    // How far through the first stage it is, 0 to 1.
    const near = Math.min(1, Math.max(0, aligned / STAGES.dial[1]));
    hiss.frequency.setTargetAtTime(900 + 900 * near, at, 0.05);
    hissLevel.gain.setTargetAtTime(0.42 - 0.22 * near, at, 0.05);
    // The quick changes are planned a little ahead, so a slow frame doesn't leave a gap.
    if (done < at) done = at;
    if (beat < at) beat = at;
    if (send < at) send = at;
    for (; done < at + 0.1; done += BIT) {
      const n = Math.floor(done / KEY);
      const [row, column] = NUMBER[n % NUMBER.length];
      keys[0].f.setValueAtTime(LOW[row], done);
      keys[1].f.setValueAtTime(HIGH[column], done);
      for (const k of keys) k.g.setTargetAtTime(done / KEY - n < 0.66 ? 0.22 : 0, done, 0.003);
      // Static: the whistle drifts and drops out, steadier and stronger as it gets closer.
      const slow = Math.sin(done * 2.3) * 0.6 + Math.sin(done * 5.1 + 1) * 0.4;
      whistle.f.setTargetAtTime(ANSWER - 700 * (1 - near) + slow * 260 * (1 - near), done, 0.02);
      whistle.g.setTargetAtTime((0.1 + 0.18 * near) * (Math.sin(done * 3.7) + Math.sin(done * 8.3) > -0.3 - 1.8 * near ? 1 : 0.1), done, 0.02);
      // Hunting: up and down past the frequency, less and less far.
      const sweep = ANSWER - 650 * (1 - near) + Math.sin(done * (3 + 4 * near)) * 620 * (1 - near);
      hunter.f.setTargetAtTime(sweep, done, 0.01);
      shadow.f.setTargetAtTime(sweep * 1.5, done, 0.01);
      if (done >= beat) {
        // Pulses: soft, and closer together. Chirps: three to seven short slides, then a breath.
        if (start === 'pulse') {
          const f = 700 + 350 * near;
          pulse.f.setValueAtTime(f, done);
          over.f.setValueAtTime(f * 2, done);
          for (const [t, gain] of [[pulse, 0.5], [over, 0.12]]) {
            t.g.setTargetAtTime(gain, done, 0.006);
            t.g.setTargetAtTime(0, done + 0.05, 0.05);
          }
          beat = done + 0.5 - 0.34 * near;
        } else if (start === 'chirp') {
          const many = 3 + Math.floor(Math.random() * 5);
          for (let i = 0; i < many; i++) {
            const t = done + i * 0.045;
            const f = 900 + Math.random() * 500 + 600 * near;
            chirp.f.setValueAtTime(f, t);
            chirp.f.linearRampToValueAtTime(f * (Math.random() < 0.5 ? 1.35 : 0.75), t + 0.03);
            chirp.g.setTargetAtTime(0.36, t, 0.003);
            chirp.g.setTargetAtTime(0, t + 0.026, 0.004);
          }
          beat = done + many * 0.045 + 0.08 + (0.1 + Math.random() * 0.15) * (1 - near);
        }
      }
      // The ending: one note on the left, the same one on the right a little later, until there's no later.
      if (done >= send && ending && loud && aligned > STAGES.merge[0] - BLEND && order < 1) {
        const buffer = ending.notes.get(PATTERN[sent++ % PATTERN.length]);
        sides.forEach((s, i) => {
          const note = new AudioBufferSourceNode(ctx, { buffer, detune: s.side * ending.apart * (1 - order) });
          // (Louder as they meet: moving to the middle takes some of it away, and it should sound stronger, not weaker.)
          note.connect(new GainNode(ctx, { gain: 0.5 + 0.35 * order })).connect(s.pan);
          note.start(done + i * ending.lag * (1 - order));
        });
        send = done + ending.pace;
      }
      // (The answer tone hiccups twice a second, as the real one did.)
      answer.g.setTargetAtTime(done % 0.45 < 0.03 ? 0 : 0.3, done, 0.004);
      // (One machine talks, then the other, then both.)
      const turn = Math.floor(done / 0.22) % 3;
      talk.forEach((t, i) => {
        t.f.setValueAtTime(TALK[i][Math.random() < 0.5 ? 0 : 1], done);
        t.g.setTargetAtTime(turn === i || turn === 2 ? 0.24 - i * 0.07 : 0, done, 0.004);
      });
    }
  }
  return { set };
}
