// The sounds of the welcome rings page: picked from every sound made on the sound page, with the tunings from there.
import { LIBRARY, SETS, SOUND_EVENTS, recipeFor } from '../sounds/recipes.js';
import { render } from '../sounds/synth.js';
import { real, tuned } from '../sounds/tune.js';
import { createModem } from './modem.js';

let mine = {};
try {
  mine = JSON.parse(localStorage.getItem('plasmodia.soundTunings') ?? '{}') ?? {};
} catch {
  // Storage blocked, or damaged: only the tunings in recipes.js.
}
/** Every sound that can be picked, by key. A tuned one is there as it was first made too ("beep:0:first"). */
export const SOUNDS = new Map([...LIBRARY].flatMap(([key, { event, name, tune }]) => {
  const changes = real(mine[key] ?? tune);
  const recipe = recipeFor(key, event);
  return Object.keys(changes).length ? [[key, { event, name: `${name} (tuned)`, tuned: true, recipe: tuned(recipe, changes) }], [`${key}:first`, { event, name: `${name} (first version)`, recipe }]] : [[key, { event, name, recipe }]];
}));

export const ctx = new AudioContext();
export const wake = () => (ctx.state === 'running' ? Promise.resolve() : ctx.resume());
// (A tap, a click or a key, the moment it ends: the only times a phone allows it.)
for (const type of ['click', 'touchend', 'keydown']) addEventListener(type, () => void wake(), { capture: true, passive: true });

const made = new Map();
export function ready(key) {
  if (!key || made.has(key)) return;
  made.set(key, null);
  void render(SOUNDS.get(key).recipe).then((buffer) => made.set(key, buffer));
}
/** Plays it, if sound is allowed within a moment: one that would come too late is left out. */
export function play(key, volume) {
  const at = performance.now();
  void wake().then(() => {
    const buffer = made.get(key);
    if (!buffer || performance.now() - at > 400) return;
    const source = new AudioBufferSourceNode(ctx, { buffer });
    source.connect(new GainNode(ctx, { gain: volume })).connect(ctx.destination);
    source.start();
  });
}

/** Fills a dropdown with every sound. */
export function choices(select) {
  select.append(new Option('No sound', ''));
  const group = (label, test) => {
    const g = Object.assign(document.createElement('optgroup'), { label });
    for (const [key, s] of SOUNDS) if (test(s)) g.append(new Option(s.name, key));
    if (g.children.length) select.append(g);
  };
  group('Your tuned sounds', (s) => s.tuned);
  for (const set of SETS) group(set.name, (s) => s.event === set && !s.tuned);
  for (const event of SOUND_EVENTS) group(`Made for: ${event.name}`, (s) => s.event === event && !s.tuned);
}

/** The modem heard while the rings are moved (modem.js), made once sound is allowed. */
let modem = null;
export function setModem(aligned, loud, line, start, ending) {
  if (ctx.state !== 'running' || (!modem && !loud)) return;
  modem ??= createModem(ctx, ctx.destination);
  modem.set(ctx.currentTime, aligned, loud, line, start, ending);
}
