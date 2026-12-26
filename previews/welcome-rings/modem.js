// An old telephone modem making its connection, played live: how well the rings line up (0 to 1) is how far it has
// got, so moving them apart runs it backwards. Built from what the real ones sent, but softer.

/** The stages, by alignment: [from, to]. They overlap a little. */
export const STAGES = { dial: [-1, 0.2], answer: [0.2, 0.38], talk: [0.38, 0.6], rush: [0.6, 0.86], carrier: [0.86, 2] };
const BLEND = 0.03;
/** What the first stage can be. All but the dialling head for the answer tone (ANSWER), which comes next. */
export const STARTS = ['static', 'hunt', 'pulse', 'chirp', 'dial'];
const ANSWER = 2100;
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
  // The rush: noise around the line's middle, over the two carriers that hold it.
  const noise = new AudioBuffer({ length: ctx.sampleRate * 2, sampleRate: ctx.sampleRate, numberOfChannels: 1 });
  noise.copyToChannel(Float32Array.from({ length: noise.length }, () => Math.random() * 2 - 1), 0);
  const rush = new AudioBufferSourceNode(ctx, { buffer: noise, loop: true });
  const band = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 1700, Q: 0.9 });
  const rushLevel = new GainNode(ctx, { gain: 0.5 });
  rush.connect(band).connect(rushLevel).connect(parts.rush);
  rush.start();
  // (The same noise, narrower, behind the whistle, and a trace of it behind the hunting tone.)
  const hiss = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 1100, Q: 0.8 });
  const hissLevel = new GainNode(ctx, { gain: 0.4 });
  const trace = new GainNode(ctx, { gain: 0.06 });
  rush.connect(hiss).connect(hissLevel).connect(starts.static.into);
  hiss.connect(trace).connect(starts.hunt.into);
  tone(parts.rush, 1200, 0.07);
  tone(parts.rush, 2400, 0.03);
  // Connected: only the carrier, calm, with a second tone a fifth above.
  tone(parts.carrier, 600, 0.26);
  tone(parts.carrier, 900, 0.14);

  let beat = 0; // when the next pulse, or chirp, is due
  let done = 0; // everything up to here is already planned
  /** Called every frame: at time `at`, aligned this well, this loud (0: silent). */
  function set(at, aligned, loud, line = 'near', start = 'static') {
    const { low: from, high: to, echo: back, loud: more } = LINES[line];
    out.gain.setTargetAtTime(loud * more, at, loud ? 0.02 : 0.08);
    low.frequency.setTargetAtTime(from, at, 0.02);
    high.frequency.setTargetAtTime(to, at, 0.02);
    echo.gain.setTargetAtTime(back, at, 0.02);
    for (const [id, span] of Object.entries(STAGES)) parts[id].gain.setTargetAtTime(share(aligned, span), at, 0.012);
    for (const [id, s] of Object.entries(starts)) s.into.gain.setTargetAtTime(id === start ? 1 : 0, at, 0.02);
    // How far through the first stage it is, 0 to 1.
    const near = Math.min(1, Math.max(0, aligned / STAGES.dial[1]));
    hiss.frequency.setTargetAtTime(900 + 900 * near, at, 0.05);
    hissLevel.gain.setTargetAtTime(0.42 - 0.22 * near, at, 0.05);
    band.frequency.setTargetAtTime(1300 + 900 * Math.min(1, Math.max(0, (aligned - 0.6) / 0.26)), at, 0.03);
    // The quick changes are planned a little ahead, so a slow frame doesn't leave a gap.
    if (done < at) done = at;
    if (beat < at) beat = at;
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
      // (The answer tone hiccups twice a second, as the real one did.)
      answer.g.setTargetAtTime(done % 0.45 < 0.03 ? 0 : 0.3, done, 0.004);
      // (One machine talks, then the other, then both.)
      const turn = Math.floor(done / 0.22) % 3;
      talk.forEach((t, i) => {
        t.f.setValueAtTime(TALK[i][Math.random() < 0.5 ? 0 : 1], done);
        t.g.setTargetAtTime(turn === i || turn === 2 ? 0.24 - i * 0.07 : 0, done, 0.004);
      });
      rushLevel.gain.setTargetAtTime(0.4 + Math.random() * 0.3, done, 0.006);
    }
  }
  return { set };
}
