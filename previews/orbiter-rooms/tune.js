// The sliders of the sound page: changes on top of a recipe (recipes.js), which itself stays as it was.
// `tuned(recipe, changes)` gives the changed recipe, so the numbers copied from the page are the whole story.

/** Each control: its range, and where it does nothing (`off`). */
export const CONTROLS = [
  { id: 'pitch', name: 'Pitch', about: 'Higher or lower, in semitones (12 = an octave)', min: -24, max: 24, step: 1, off: 0 },
  { id: 'length', name: 'Length', about: 'Shorter and quicker, or longer and slower', min: 0.3, max: 3, step: 0.05, off: 1, unit: 'x' },
  { id: 'soften', name: 'Soft start', about: 'How gently every part of it begins, in thousandths of a second', min: 0, max: 120, step: 5, off: 0, unit: ' ms' },
  { id: 'bright', name: 'Brightness', about: 'Duller, or brighter and sharper', min: 0.3, max: 3, step: 0.05, off: 1, unit: 'x' },
  { id: 'noise', name: 'Noise', about: 'How loud its clicks, hiss and air are, beside its tones', min: 0, max: 3, step: 0.05, off: 1, unit: 'x' },
  { id: 'rough', name: 'Roughness', about: 'Pushed too hard, like an old amplifier', min: 0, max: 6, step: 0.25, off: 0 },
  { id: 'wobble', name: 'Wobble', about: 'Unsteady pitch, like a worn motor (100 = a semitone)', min: 0, max: 100, step: 2, off: 0 },
  { id: 'throb', name: 'Throb', about: 'Loudness that beats, like fan blades or mains hum', min: 0, max: 1, step: 0.05, off: 0 },
  { id: 'throbRate', name: 'Throb speed', about: 'Beats a second (does nothing without Throb)', min: 3, max: 120, step: 1, off: 20 },
  { id: 'room', name: 'Own echo', about: 'The echo, room or reverb that a sound was made with (0 = none)', min: 0, max: 3, step: 0.05, off: 1, unit: 'x' },
  { id: 'reverb', name: 'Reverb', about: 'A real reverb: none, to nearly all reverb. Takes the place of one the sound was made with', min: 0, max: 1, step: 0.05, off: 0 },
  { id: 'reverbLength', name: 'Reverb length', about: 'Seconds until it has died away (does nothing without Reverb)', min: 0.3, max: 6, step: 0.1, off: 2, unit: ' s' },
  { id: 'volume', name: 'Volume', about: 'Beside the other sounds', min: 0.2, max: 2, step: 0.05, off: 1, unit: 'x' },
];
/** What it's heard through. 'made': as the recipe has it. */
export const SPEAKERS = {
  made: { name: 'As made' },
  none: { name: 'None (clean)' },
  radio: { name: 'Table radio', low: 180, high: 4500, ring: 700, ringGain: 3, drive: 1.3 },
  small: { name: 'Small speaker', low: 320, high: 3200, ring: 1100, ringGain: 5, drive: 1.6 },
  tiny: { name: 'Tiny buzzer', low: 600, high: 2600, ring: 1800, ringGain: 9, drive: 2.2 },
};

/** The kinds of reverb. 'hall' is the usual one. */
export const REVERBS = { hall: 'Hall (large, dark)', room: 'Room (close walls)', plate: 'Plate (bright, smooth)', spring: 'Spring (old amplifier)' };
/** These do nothing without the control they belong to. */
export const NEEDS = { throbRate: 'throb', reverbLength: 'reverb', reverbKind: 'reverb' };
const usual = (id) => (id === 'speaker' ? 'made' : id === 'reverbKind' ? 'hall' : CONTROLS.find((c) => c.id === id)?.off);

/** Only the changes that do something. */
export const real = (changes = {}) =>
  Object.fromEntries(Object.entries(changes).filter(([id, v]) => v !== usual(id) && (!NEEDS[id] || changes[NEEDS[id]])));

export function tuned(recipe, changes) {
  if (!Object.keys(real(changes)).length) return recipe;
  const c = { ...Object.fromEntries(CONTROLS.map(({ id, off }) => [id, off])), speaker: 'made', reverbKind: 'hall', ...changes };
  const up = 2 ** (c.pitch / 12);
  const hz = (f, k = 1) => Math.min(18000, Math.max(30, f * k));
  const filter = (f) => f && { ...f, from: hz(f.from, up * c.bright), to: hz(f.to, up * c.bright) };
  const voices = recipe.voices.map((v) => {
    const out = { ...v, at: v.at * c.length, attack: v.attack * c.length + c.soften / 1000, hold: (v.hold ?? 0) * c.length, decay: v.decay * c.length, lowpass: filter(v.lowpass), band: filter(v.band) };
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
  const { name: _, ...box } = SPEAKERS[c.speaker];
  let speaker = c.speaker === 'made' ? recipe.speaker : c.speaker === 'none' ? undefined : box;
  if (c.rough) speaker = { low: 40, high: 13000, ring: 1000, ringGain: 0, ...speaker, drive: (speaker?.drive ?? 0.6) + c.rough };
  return {
    voices,
    loop: recipe.loop && recipe.loop * c.length,
    echo: recipe.echo && { ...recipe.echo, time: Math.min(1, recipe.echo.time * c.length), mix: Math.min(1, recipe.echo.mix * c.room) },
    room: recipe.room ? { ...recipe.room, seconds: recipe.room.seconds * c.length, mix: Math.min(1, recipe.room.mix * c.room) } : c.room > 1 ? { mix: (c.room - 1) * 0.15, seconds: 0.8 } : undefined,
    speaker,
    reverb: c.reverb ? { kind: c.reverbKind, mix: c.reverb, seconds: c.reverbLength } : recipe.reverb && c.room ? { ...recipe.reverb, mix: Math.min(1, recipe.reverb.mix * c.room), seconds: recipe.reverb.seconds * c.length } : undefined,
    loudness: recipe.loudness * c.volume,
  };
}
