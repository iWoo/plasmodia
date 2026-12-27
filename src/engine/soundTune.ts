// Changes on top of a sound's recipe (synth.ts), as set with the sliders of the sound preview page: that page
// copies them as numbers, and `tuned(recipe, changes)` makes the same sound here. The preview pages have the
// same in previews/sounds/tune.js: change both together.

import type { Recipe, Reverb, Speaker, Voice } from './synth';

export interface SoundChanges {
  /** Higher or lower, in semitones. */
  pitch?: number;
  /** Shorter or longer (1 = as made). */
  length?: number;
  /** How gently every part of it begins (thousandths of a second). */
  soften?: number;
  /** Duller or brighter (1 = as made). */
  bright?: number;
  /** How loud its clicks, hiss and air are (1 = as made). */
  noise?: number;
  /** Pushed too hard, like an old amplifier (0 = not). */
  rough?: number;
  /** Unsteady pitch (100 = a semitone). */
  wobble?: number;
  /** Loudness that beats (0 to 1), this many times a second. */
  throb?: number;
  throbRate?: number;
  /** The echo and room it was made with (1 = as made, 0 = none). */
  room?: number;
  /** A real reverb (0 to 1), its length in seconds, and its kind. */
  reverb?: number;
  reverbLength?: number;
  reverbKind?: Reverb['kind'];
  /** What it's heard through ('made': as the recipe has it). */
  speaker?: 'made' | 'none' | keyof typeof SPEAKERS;
  /** Beside the other sounds (1 = as made). */
  volume?: number;
}

const SPEAKERS = {
  radio: { low: 180, high: 4500, ring: 700, ringGain: 3, drive: 1.3 },
  small: { low: 320, high: 3200, ring: 1100, ringGain: 5, drive: 1.6 },
  tiny: { low: 600, high: 2600, ring: 1800, ringGain: 9, drive: 2.2 },
};
const AS_MADE = { pitch: 0, length: 1, soften: 0, bright: 1, noise: 1, rough: 0, wobble: 0, throb: 0, throbRate: 20, room: 1, reverb: 0, reverbLength: 2, reverbKind: 'hall', speaker: 'made', volume: 1 } as const;

export function tuned(recipe: Recipe, changes: SoundChanges): Recipe {
  const c: Required<SoundChanges> = { ...AS_MADE, ...changes };
  const up = 2 ** (c.pitch / 12);
  const hz = (f: number, k = 1) => Math.min(18000, Math.max(30, f * k));
  const filter = <F extends { from: number; to: number }>(f?: F) => f && { ...f, from: hz(f.from, up * c.bright), to: hz(f.to, up * c.bright) };
  const voices = recipe.voices.map((v): Voice => {
    const out: Voice = { ...v, at: v.at * c.length, attack: v.attack * c.length + c.soften / 1000, hold: (v.hold ?? 0) * c.length, decay: v.decay * c.length, lowpass: filter(v.lowpass), band: filter(v.band) };
    // (Never quite nothing: a voice of 0 can't fade out.)
    if (v.wave === 'noise') out.gain = Math.max(1e-4, v.gain * c.noise);
    if (v.freq) out.freq = hz(v.freq, up);
    if (v.to) out.to = hz(v.to, up);
    if (v.glide) out.glide = v.glide * c.length;
    if (v.fm) out.fm = { ...v.fm, decay: v.fm.decay * c.length };
    // (Tones without a filter get duller by gaining one, and brighter with a little more overtone.)
    if (c.bright < 1 && v.wave !== 'noise' && !v.lowpass && !v.band) out.lowpass = { from: hz(6000, c.bright ** 2), to: hz(5000, c.bright ** 2) };
    if (c.bright > 1 && v.wave === 'sine' && !v.fm) out.fm = { ratio: 2, depth: (c.bright - 1) * 0.5, decay: 0.5 * c.length };
    if (c.wobble) out.wobble = [...(v.wobble ?? []), { rate: 6, cents: c.wobble }];
    if (c.throb) out.throb = { rate: c.throbRate, depth: c.throb };
    return out;
  });
  const { echo, room, reverb } = recipe;
  let speaker: Speaker | undefined = c.speaker === 'made' ? recipe.speaker : c.speaker === 'none' ? undefined : SPEAKERS[c.speaker];
  if (c.rough) speaker = { low: 40, high: 13000, ring: 1000, ringGain: 0, ...speaker, drive: (speaker?.drive ?? 0.6) + c.rough };
  return {
    voices,
    loop: recipe.loop && recipe.loop * c.length,
    echo: echo && { ...echo, time: Math.min(1, echo.time * c.length), mix: Math.min(1, echo.mix * c.room) },
    room: room ? { seconds: room.seconds * c.length, mix: Math.min(1, room.mix * c.room) } : c.room > 1 ? { mix: (c.room - 1) * 0.15, seconds: 0.8 } : undefined,
    speaker,
    reverb: c.reverb ? { kind: c.reverbKind, mix: c.reverb, seconds: c.reverbLength } : reverb && c.room ? { ...reverb, mix: Math.min(1, reverb.mix * c.room), seconds: reverb.seconds * c.length } : undefined,
    loudness: (recipe.loudness ?? 0.1) * c.volume,
  };
}
