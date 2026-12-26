// The welcome screen's sound while the rings are brought together: an old modem making its connection, played
// live. How well the rings line up (0 to 1) is how far it has got, so moving them apart runs it backwards.
// First a whistle breaking through static, then an answer tone, then two machines talking. Then both sides
// send the same notes, the right one late, until there's no "late" and they are one: a calm carrier.
// Tried out in previews/welcome-rings/ (modem.js, endings.js), with other starts and endings.

import { type Recipe, render } from '../engine/synth';

/** The stages, by alignment: [from, to]. They overlap a little (BLEND). */
const STAGES = { search: [-1, 0.2], answer: [0.2, 0.38], talk: [0.38, 0.6], merge: [0.6, 0.86], carrier: [0.86, 2] } as const;
type Stage = keyof typeof STAGES;
const STAGE_NAMES = Object.keys(STAGES) as Stage[];
const BLEND = 0.03;
/** The answer tone, which the first whistle heads for. */
const ANSWER = 2100;
/** The two machines' tones while they talk (two each, for the 0s and 1s), and how long one bit lasts. */
const TALK = [[980, 1180], [1650, 1850]];
const BIT = 0.012;
/** The telephone line's range, for all but the last two stages. */
const LINE = { low: 300, high: 3200 };
/** The notes both sides send (Hz), the seconds between them, and how late the right side starts out. */
const PATTERN = [900, 600, 1200, 900, 1350, 600];
const PACE = 0.19;
const LAG = 0.15;
/** The calm tones it ends on: [Hz, how loud]. */
const CARRIER = [[600, 0.26], [900, 0.14]];

/** One of the notes: plain and round. */
const note = (freq: number): Recipe => ({
  voices: [{ wave: 'sine', freq, at: 0, attack: 0.012, hold: 0.045, decay: 0.09, gain: 1 }],
  room: { mix: 0.05, seconds: 0.4 },
  loudness: 0.2,
});

/** The notes, worked out beforehand (when each is sent, and from where, is decided live). */
export type ModemNotes = Map<number, AudioBuffer>;
export async function makeModemNotes(): Promise<ModemNotes> {
  return new Map(await Promise.all([...new Set(PATTERN)].map(async (f) => [f, await render(note(f))] as const)));
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const share = (m: number, from: number, to: number) => clamp01(Math.min((m - from) / BLEND + 0.5, (to - m) / BLEND + 0.5));

export interface Modem {
  /** Call it every frame: aligned this well (0 to 1), this loud (0: silent). */
  set: (aligned: number, loud: number) => void;
  /** Done with it. */
  close: () => void;
}

/** `notes`: asked for as they're needed, since they may still be in the making. */
export function createModem(ctx: AudioContext, target: AudioNode, notes: () => ModemNotes | null): Modem {
  const running: AudioScheduledSourceNode[] = [];
  const out = new GainNode(ctx, { gain: 0 });
  const line = new BiquadFilterNode(ctx, { type: 'highpass', frequency: LINE.low });
  line.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: LINE.high })).connect(out).connect(target);
  const stage = (into: AudioNode) => {
    const gain = new GainNode(ctx, { gain: 0 });
    gain.connect(into);
    return gain;
  };
  // (The last two aren't squeezed through the telephone line: the connection is clear by then.)
  const parts: Record<Stage, GainNode> = { search: stage(line), answer: stage(line), talk: stage(line), merge: stage(out), carrier: stage(out) };
  const tone = (into: AudioNode, frequency: number, gain: number) => {
    const osc = new OscillatorNode(ctx, { frequency });
    const level = new GainNode(ctx, { gain });
    osc.connect(level).connect(into);
    osc.start();
    running.push(osc);
    return { f: osc.frequency, g: level.gain };
  };
  const whistle = tone(parts.search, 1400, 0);
  const answer = tone(parts.answer, ANSWER, 0.3);
  tone(parts.answer, ANSWER / 2, 0.12);
  const talk = TALK.map(([f]) => tone(parts.talk, f, 0));
  for (const [f, gain] of CARRIER) tone(parts.carrier, f, gain);
  // The static.
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const air = new AudioBufferSourceNode(ctx, { buffer: noise, loop: true });
  const hiss = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 1100, Q: 0.8 });
  const hissLevel = new GainNode(ctx, { gain: 0.4 });
  air.connect(hiss).connect(hissLevel).connect(parts.search);
  air.start();
  running.push(air);
  // The two sides that become one.
  const sides = [-1, 1].map((side) => {
    const pan = new StereoPannerNode(ctx, { pan: side });
    pan.connect(parts.merge);
    return { side, pan };
  });

  let done = 0; // everything up to here is already planned
  let send = 0; // when the next note is due
  let sent = 0;
  function set(aligned: number, loud: number) {
    const at = ctx.currentTime;
    out.gain.setTargetAtTime(loud, at, loud ? 0.02 : 0.08);
    // (The last notes ring on over the carrier.)
    for (const id of STAGE_NAMES) parts[id].gain.setTargetAtTime(share(aligned, STAGES[id][0], id === 'merge' ? 2 : STAGES[id][1]), at, 0.012);
    // How far through the first stage it is, and how far the two sides have come together (0 to 1).
    const near = clamp01(aligned / STAGES.search[1]);
    const order = clamp01((aligned - STAGES.merge[0]) / (STAGES.merge[1] - STAGES.merge[0]));
    for (const s of sides) s.pan.pan.setTargetAtTime(s.side * (1 - order), at, 0.03);
    hiss.frequency.setTargetAtTime(900 + 900 * near, at, 0.05);
    hissLevel.gain.setTargetAtTime(0.42 - 0.22 * near, at, 0.05);
    // (Silent: nothing to plan.)
    if (!loud) return;
    // The quick changes are planned a little ahead, so a slow frame doesn't leave a gap.
    done = Math.max(done, at);
    send = Math.max(send, at);
    for (; done < at + 0.1; done += BIT) {
      // The whistle drifts and drops out, steadier and stronger as it gets closer.
      const slow = Math.sin(done * 2.3) * 0.6 + Math.sin(done * 5.1 + 1) * 0.4;
      whistle.f.setTargetAtTime(ANSWER - 700 * (1 - near) + slow * 260 * (1 - near), done, 0.02);
      whistle.g.setTargetAtTime((0.1 + 0.18 * near) * (Math.sin(done * 3.7) + Math.sin(done * 8.3) > -0.3 - 1.8 * near ? 1 : 0.1), done, 0.02);
      // (The answer tone hiccups twice a second, as the real one did.)
      answer.g.setTargetAtTime(done % 0.45 < 0.03 ? 0 : 0.3, done, 0.004);
      // (One machine talks, then the other, then both.)
      const turn = Math.floor(done / 0.22) % 3;
      talk.forEach((t, i) => {
        t.f.setValueAtTime(TALK[i][Math.random() < 0.5 ? 0 : 1], done);
        t.g.setTargetAtTime(turn === i || turn === 2 ? 0.24 - i * 0.07 : 0, done, 0.004);
      });
      if (done < send || order >= 1 || aligned <= STAGES.merge[0] - BLEND) continue;
      // One note on the left, the same one on the right a little later.
      const buffer = notes()?.get(PATTERN[sent++ % PATTERN.length]);
      if (buffer) {
        sides.forEach((s, i) => {
          const source = new AudioBufferSourceNode(ctx, { buffer });
          // (Louder as they meet: moving to the middle takes some of it away, and it should sound stronger, not weaker.)
          source.connect(new GainNode(ctx, { gain: 0.5 + 0.35 * order })).connect(s.pan);
          source.start(done + i * LAG * (1 - order));
        });
      }
      send = done + PACE;
    }
  }
  return {
    set,
    close() {
      for (const source of running) source.stop();
      out.disconnect();
    },
  };
}
