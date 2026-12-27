// The sound preview page: hear every sound made so far, pick for each of the game's sounds, and copy
// the picks for Claude. Each has its own versions, and a list of every unused sound beside it.
// The panel at the bottom tunes the last sound played, and unused sounds can be flagged to discard.
// Below them: try out a long track from this computer, streamed the way the game would.
import { scene } from './scenes.js';
import { StreamLoop } from './stream.js';
import { render } from './synth.js';
import { CONTROLS, NEEDS, REVERBS, SPEAKERS, real, tuned } from './tune.js';
import { ALSO_USED, FAMILIES, LIBRARY, SETS, SOUND_EVENTS, recipeFor, versionsOf } from './recipes.js';
const page = document.getElementById('sounds');
const el = (tag, props = {}, ...inside) => {
  const e = document.createElement(tag);
  Object.assign(e, props);
  e.append(...inside);
  return e;
};
// ---------- Playing ----------
const ctx = new AudioContext();
const master = ctx.createGain();
master.connect(ctx.destination);
const made = new Map();
let playing = [];
let run = 0;
/** A sound worked out, with its tuning (or as it was made). The latest few dozen are kept. */
function buffer(key, event, original) {
  const changes = original ? {} : tuningOf(key);
  const id = `${key}|${event.level}|${JSON.stringify(changes)}`;
  if (!made.has(id))
    made.set(id, render(tuned(recipeFor(key, event), changes)));
  if (made.size > 90)
    made.delete(made.keys().next().value);
  return made.get(id);
}
/** Plays sounds one after another (whatever was playing stops). `key`: the sound; `event`: what it's played for; `original`: without its tuning. */
async function play(list) {
  const mine = ++run;
  if (list.length === 1)
    tuneThis(list[0]);
  void ctx.resume();
  for (const p of playing)
    p.stop();
  playing = [];
  for (const { key, event, original } of list) {
    const sound = await buffer(key, event, original);
    if (mine !== run)
      return;
    const source = new AudioBufferSourceNode(ctx, { buffer: sound });
    source.connect(master);
    source.start();
    playing.push(source);
    const card = cards.get(key);
    card.classList.add('sounding');
    // (The next one starts while this one is still ringing out.)
    const wait = list.length > 1 ? Math.min(sound.duration, 1.9) : sound.duration;
    await new Promise((r) => setTimeout(r, wait * 1000));
    card.classList.remove('sounding');
    if (mine !== run)
      return;
  }
}
// ---------- Picks ----------
/** Where the picks are remembered in this browser. */
const PICKS = 'plasmodia.soundPicks3';
const TUNINGS = 'plasmodia.soundTunings';
const DISCARDS = 'plasmodia.soundDiscards';
// (They used to be stored as "my-game...": moved once. Opening the game moves them too: src/game/oldName.ts.)
for (const name of [PICKS, TUNINGS, DISCARDS])
  try {
    const old = name.replace('plasmodia', 'my-game');
    const text = localStorage.getItem(old);
    if (text !== null && localStorage.getItem('plasmodia.movedIn') === null) {
      if (localStorage.getItem(name) === null)
        localStorage.setItem(name, text);
      localStorage.removeItem(old);
    }
  }
  catch {
    // Storage blocked: nothing to move.
  }
function saved(name) {
  try {
    return JSON.parse(localStorage.getItem(name) ?? '{}');
  }
  catch {
    return {};
  }
}
function save(name, what) {
  try {
    localStorage.setItem(name, JSON.stringify(what));
  }
  catch {
    // Storage blocked: it still works for this visit.
  }
}
/** Event id -> the sound picked (a key in LIBRARY), or 'none' for "none of these". Only what's different from the game. */
const picks = saved(PICKS);
// (One that's in the game by now isn't a change any more.)
for (const { id, chosen } of SOUND_EVENTS) if (picks[id] === chosen) delete picks[id];
/** Sound -> its slider changes (tune.js), where they differ from the ones chosen for it in recipes.js (`tune`). */
const tunings = saved(TUNINGS);
const tuningOf = (key) => real(tunings[key] ?? LIBRARY.get(key).tune);
const same = (a, b) => JSON.stringify(Object.entries(real(a)).sort()) === JSON.stringify(Object.entries(real(b)).sort());
/** Remembers a sound's changes, or forgets them where they're what recipes.js has. */
function setTuning(key, changes) {
  if (same(changes, LIBRARY.get(key).tune))
    delete tunings[key];
  else
    tunings[key] = changes;
  save(TUNINGS, tunings);
}
/** Sound -> true: flagged to throw away. Only a flag: Claude removes them when the list is sent. */
const discards = saved(DISCARDS);
const usersOf = (key) => [...SOUND_EVENTS.filter((e) => soundOf(e) === key).map((e) => e.name), ...(ALSO_USED[key] ? [ALSO_USED[key]] : [])];
const inUse = (key) => usersOf(key).length > 0;
/** The sound an event has now: your pick, or the one in the game. */
const soundOf = ({ id, chosen }) => (picks[id] === 'none' ? undefined : (picks[id] ?? chosen));
const nameOf = (key, event) => {
  const s = LIBRARY.get(key);
  return s.event === event ? s.name : `${s.name} (${s.event.set ? `${s.event.set}, ${s.event.name.toLowerCase()}` : `made for "${s.event.name}"`})`;
};
const cards = new Map();
const rows = [];
const setCards = [];
const flags = [];
function pick(event, key) {
  if (key === event.chosen || picks[event.id] === key)
    delete picks[event.id];
  else
    picks[event.id] = key;
  // (Something in use can't be thrown away too.)
  delete discards[key];
  save(PICKS, picks);
  save(DISCARDS, discards);
  show();
}
function flag(key) {
  if (discards[key])
    delete discards[key];
  else
    discards[key] = true;
  save(DISCARDS, discards);
  show();
}
/** The button that flags a sound to discard. */
function flagButton(key) {
  const b = el('button', { className: 'flag', onclick: () => flag(key) });
  flags.push({ key, b });
  return b;
}
/** The list of sounds that no event uses, by what they were made for. */
function unusedList(event) {
  const used = new Set(SOUND_EVENTS.map(soundOf));
  const groups = [event, ...SETS, ...SOUND_EVENTS.filter((e) => e !== event)].map((from) => {
    const free = [...LIBRARY].filter(([key, s]) => s.event === from && !used.has(key) && !discards[key]);
    return el('optgroup', { label: from === event ? `Made for this` : from.set ? `${from.set}: ${from.name.toLowerCase()}` : `Made for: ${from.name}` }, ...free.map(([key, s]) => el('option', { value: key, textContent: `${s.name}: ${s.about}` })));
  });
  return [el('option', { value: '', textContent: 'Try an unused sound…' }), ...groups.filter((g) => g.children.length)];
}
function show() {
  for (const { event, now, list, use, none } of rows) {
    const sound = soundOf(event);
    const changed = picks[event.id] !== undefined;
    now.play.textContent = sound ? `▶ ${nameOf(sound, event)}` : 'No sound';
    now.play.disabled = !sound;
    now.note.textContent = changed ? 'Your pick' : event.chosen ? 'In the game' : 'Not chosen yet';
    now.note.className = changed ? 'chosen-now' : 'dim';
    now.undo.hidden = !changed;
    const old = list.value;
    list.replaceChildren(...unusedList(event));
    list.value = old;
    if (list.selectedIndex < 0)
      list.value = '';
    use.disabled = !list.value;
    none.classList.toggle('on', picks[event.id] === 'none');
    versionsOf(event).forEach((sound, v) => {
      if (!sound) return;
      const key = `${event.id}:${v}`;
      const card = cards.get(key);
      const user = SOUND_EVENTS.find((e) => soundOf(e) === key);
      card.classList.toggle('picked', !!user);
      card.pick.textContent = !user ? 'Pick' : user !== event ? `Used: ${user.name}` : picks[event.id] ? 'Picked' : 'In the game';
      card.pick.disabled = !!user;
    });
  }
  for (const { event, key, used } of setCards) {
    const users = usersOf(key);
    cards.get(key).classList.toggle('picked', users.length > 0);
    used.textContent = users.length ? `Used: ${users.join(', ')}` : `${event.name.replace(/s$/, '')}, unused`;
  }
  for (const { key, b } of flags) {
    const used = inUse(key);
    b.hidden = used;
    b.textContent = discards[key] ? '⚑ Discard: undo' : '⚐ Discard';
    cards.get(key).classList.toggle('discarded', !used && !!discards[key]);
    cards.get(key).classList.toggle('tuned', Object.keys(tuningOf(key)).length > 0);
  }
  const n = Object.keys(picks).length;
  const t = tunedKeys().length;
  const thrown = discarded().length;
  const open = SOUND_EVENTS.filter((e) => !e.chosen && picks[e.id] === undefined).length;
  count.textContent = `${n} change${n === 1 ? '' : 's'} from the game${open ? `, ${open} not chosen yet` : ''}${t ? `, ${t} tuned` : ''}${thrown ? `, ${thrown} to discard` : ''}`;
}
const tunedKeys = () => Object.keys(tunings).filter((key) => LIBRARY.has(key) && !same(tunings[key], LIBRARY.get(key).tune));
const discarded = () => Object.keys(discards).filter((key) => LIBRARY.has(key) && !inUse(key));
/** A sound's name and where it's from, for the list to copy. */
const fullName = (key) => {
  const { name, event } = LIBRARY.get(key);
  return `${name} (${event.name}) [${key}]`;
};
function words() {
  const lines = SOUND_EVENTS.filter((e) => picks[e.id] !== undefined || !e.chosen).map((e) => {
    const key = picks[e.id];
    return `- ${e.id} (${e.name}): ${key === undefined ? 'not decided' : key === 'none' ? 'none of these' : `${nameOf(key, e)} [${key}]`}`;
  });
  const parts = [];
  if (lines.length)
    parts.push('Use these sounds from previews/sounds/recipes.js (picked on the sound preview page):', ...lines);
  const t = tunedKeys();
  if (t.length)
    parts.push('Tune these sounds (changes for tuned() in previews/sounds/tune.js):', ...t.map((key) => `- ${fullName(key)}${inUse(key) ? ', in use' : ''}: ${JSON.stringify(tuningOf(key))}`));
  const thrown = discarded();
  if (thrown.length)
    parts.push('Discard these unused sounds from previews/sounds/recipes.js:', ...thrown.map((key) => `- ${fullName(key)}`));
  return parts.length ? parts.join('\n') : 'Sound preview page: no changes from the sounds in the game.';
}
const count = el('span', { className: 'dim' });
const manual = el('textarea', { hidden: true, readOnly: true, rows: 10, cols: 60 });
const copy = el('button', { textContent: 'Copy my picks for Claude' });
copy.onclick = async () => {
  try {
    await navigator.clipboard.writeText(words());
    copy.textContent = 'Copied!';
    setTimeout(() => (copy.textContent = 'Copy my picks for Claude'), 1500);
  }
  catch {
    manual.hidden = false;
    manual.value = words();
    manual.select();
  }
};
// ---------- The page ----------
const volume = el('input', { type: 'range', min: '0', max: '1', step: '0.05', value: '0.6' });
const setVolume = () => (master.gain.value = Number(volume.value));
volume.oninput = setVolume;
setVolume();
const stop = () => {
  run++;
  for (const p of playing) p.stop();
  playing = [];
  for (const card of cards.values()) card.classList.remove('sounding');
};
// (Not the Cortex's background: a loop of 16 seconds.)
const playSet = () => void play(SOUND_EVENTS.filter((e) => e.id !== 'cortexRoom').map((event) => ({ key: soundOf(event), event })).filter((s) => s.key));
page.append(
  el('h1', { textContent: 'Sound preview' }),
  el('p', { className: 'dim', textContent: "The game's sounds, all made by code. Click a name to hear it, or use the small window beside each of the game's sounds to hear it where it happens: it always plays your pick, with its tuning. To change one, pick another version of it, or choose any unused sound from the list beside it: it plays as soon as you choose it, and Use it makes it your pick. Every sound here can be tuned: play one, and the panel at the bottom opens for it. Flag unused sounds you never want to hear again with Discard. Then copy your picks for Claude." }),
  el('div', { className: 'bar' }, el('label', {}, 'Volume', volume), el('button', { textContent: 'Play the whole set', title: "The game's sounds, with your picks", onclick: playSet }), el('button', { textContent: 'Stop', onclick: stop }), copy, count),
  manual,
);
for (const [i, event] of SETS.entries()) {
  if (event.set !== SETS[i - 1]?.set)
    page.append(el('h2', { textContent: `New family: ${event.set}` }), el('p', { className: 'dim', textContent: "Not made for one of the game's sounds. Listen here; to use one, choose it from the list beside any sound below." }));
  const grid = el('div', { className: 'versions' });
  event.sounds.forEach((v, n) => {
    if (!v) return; // (Discarded.)
    const key = `${event.id}:${n}`;
    const used = el('span', { className: 'set-use' });
    const card = el('div', { className: 'version' }, el('button', { onclick: () => void play([{ key, event }]) }, `▶ ${v.name}`, el('span', { className: 'about', textContent: v.about })), used, flagButton(key));
    cards.set(key, card);
    setCards.push({ event, key, used });
    grid.append(card);
  });
  page.append(el('div', { className: 'line' }, el('strong', { textContent: event.name }), el('span', { className: 'dim', textContent: event.when }), el('button', { textContent: `Play all ${event.name.toLowerCase()}`, onclick: () => void play(event.sounds.flatMap((v, n) => (v ? [{ key: `${event.id}:${n}`, event }] : []))) })), grid);
}
for (const event of SOUND_EVENTS) {
  const grid = el('div', { className: 'versions' });
  versionsOf(event).forEach((v, n) => {
    if (!v) return; // (Discarded.)
    const key = `${event.id}:${n}`;
    const listen = el('button', { onclick: () => void play([{ key, event }]) }, `▶ ${v.name}`, el('span', { className: 'about', textContent: v.about }));
    const card = el('div', { className: 'version' }, listen);
    card.pick = el('button', { onclick: () => pick(event, key) });
    card.append(card.pick, flagButton(key));
    cards.set(key, card);
    grid.append(card);
  });
  const now = { play: el('button', { onclick: () => void play([{ key: soundOf(event), event }]) }), note: el('span'), undo: el('button', { textContent: 'Undo', onclick: () => pick(event, event.chosen ?? picks[event.id]) }) };
  const list = el('select', { ariaLabel: `Unused sounds for ${event.name}` });
  const use = el('button', { textContent: 'Use it', onclick: () => pick(event, list.value) });
  list.onchange = () => {
    use.disabled = !list.value;
    if (list.value)
      void play([{ key: list.value, event }]);
  };
  const none = el('button', { textContent: 'None of these', onclick: () => pick(event, 'none') });
  rows.push({ event, now, list, use, none });
  page.append(
    el('h2', { textContent: event.name }),
    el('p', { className: 'dim', textContent: event.when }),
    el('div', { className: 'stage' }, scene(event.id, () => soundOf(event) && void play([{ key: soundOf(event), event }])), el('div', { className: 'line' }, now.play, now.note, now.undo, list, use, none)),
    el('details', { open: true }, el('summary', { textContent: `All ${versionsOf(event).filter(Boolean).length} versions made for it` }), el('div', { className: 'line' }, el('button', { textContent: `Play all ${versionsOf(event).length}`, onclick: () => void play(versionsOf(event).map((_, n) => ({ key: `${event.id}:${n}`, event }))) })), grid),
  );
}
page.append(
  el('h2', { textContent: 'Hear a whole family' }),
  el('p', { className: 'dim', textContent: 'All eight sounds in one style. Staying mostly in one family makes a game feel consistent, but mixing is fine.' }),
  ...FAMILIES.map((f, version) => el('div', { className: 'line' }, el('button', { textContent: `Play ${f.name}`, onclick: () => void play(SOUND_EVENTS.filter((e) => e.tunes).map((event) => ({ key: `${event.id}:${version}`, event }))) }), el('span', { className: 'dim', textContent: f.about }))),
);
// ---------- Tuning ----------
/** What the panel tunes: a sound, and what it's played for. */
let tuning = null;
const sliders = CONTROLS.map((c) => {
  const input = el('input', { type: 'range', min: c.min, max: c.max, step: c.step, value: c.off });
  const text = el('span');
  // (Dragging changes the number; letting go plays it.)
  input.oninput = () => change(c.id, Number(input.value));
  input.onchange = () => play([tuning]);
  return { c, input, text, row: el('label', { title: c.about }, el('span', { textContent: c.name }), input, text) };
});
const speaker = el('select', { ariaLabel: 'Speaker', onchange: () => { change('speaker', speaker.value); void play([tuning]); } }, ...Object.entries(SPEAKERS).map(([value, { name }]) => el('option', { value, textContent: name })));
const reverbKind = el('select', { ariaLabel: 'Kind of reverb', onchange: () => { change('reverbKind', reverbKind.value); void play([tuning]); } }, ...Object.entries(REVERBS).map(([value, textContent]) => el('option', { value, textContent })));
const tuneName = el('strong');
const tuneNote = el('span', { className: 'dim' });
const hear = el('button', { textContent: '▶ Tuned', onclick: () => void play([tuning]) });
const hearFirst = el('button', { textContent: '▶ Original', onclick: () => void play([{ ...tuning, original: true }]) });
const reset = el('button', { textContent: 'Reset', onclick: () => { setTuning(tuning.key, LIBRARY.get(tuning.key).tune); showTuning(); show(); void play([tuning]); } });
const fold = el('button', { textContent: 'Hide sliders', onclick: () => { panel.classList.toggle('folded'); fold.textContent = panel.classList.contains('folded') ? 'Show sliders' : 'Hide sliders'; } });
const panel = el('div', { className: 'tuning', hidden: true },
  el('div', { className: 'line' }, tuneName, tuneNote, hear, hearFirst, reset, fold),
  el('div', { className: 'knobs' }, ...sliders.map((s) => s.row), el('label', { title: "What it's heard through" }, el('span', { textContent: 'Speaker' }), speaker), el('label', { title: 'What kind of place or machine makes the reverb (does nothing without Reverb)' }, el('span', { textContent: 'Reverb kind' }), reverbKind)));
page.append(panel);
// (On a phone the sliders would cover the sounds, so they start folded away.)
if (matchMedia('(max-width: 40rem)').matches)
  fold.click();
/** What's set on the controls that need another one first (they're kept there until it's on). */
const waiting = () => ({ ...Object.fromEntries(sliders.filter((s) => NEEDS[s.c.id]).map((s) => [s.c.id, Number(s.input.value)])), reverbKind: reverbKind.value });
function change(id, value) {
  setTuning(tuning.key, real({ ...tuningOf(tuning.key), ...waiting(), [id]: value }));
  showTuning(id);
  show();
}
/** `moving`: the slider being dragged, which already is where it should be. */
function showTuning(moving) {
  const now = tuningOf(tuning.key);
  const yours = !same(now, LIBRARY.get(tuning.key).tune);
  const n = Object.keys(now).length;
  for (const { c, input, text, row } of sliders) {
    // (Throb's speed and the reverb's length stay on their sliders while there's no throb or reverb yet.)
    if (c.id !== moving && !(NEEDS[c.id] && moving && now[c.id] === undefined))
      input.value = now[c.id] ?? c.off;
    text.textContent = `${input.value}${c.unit ?? ''}`;
    row.classList.toggle('changed', now[c.id] !== undefined);
  }
  speaker.value = now.speaker ?? 'made';
  speaker.parentElement.classList.toggle('changed', now.speaker !== undefined);
  if (!moving || now.reverb)
    reverbKind.value = now.reverbKind ?? 'hall';
  reverbKind.parentElement.classList.toggle('changed', now.reverbKind !== undefined);
  tuneNote.textContent = n ? `${n} change${n === 1 ? '' : 's'}${yours ? '' : ', saved in the page'}` : 'as made';
  hearFirst.disabled = !n;
  reset.disabled = !yours;
}
/** Opens the panel for a sound (called when one is played on its own). */
function tuneThis({ key, event }) {
  const other = tuning?.key !== key;
  tuning = { key, event };
  panel.hidden = false;
  tuneName.textContent = `Tuning: ${LIBRARY.get(key).name}`;
  if (other)
    showTuning();
}
show();
// ---------- Long tracks ----------
let track = null;
const file = el('input', { type: 'file', accept: 'audio/*' });
const toggle = el('button', { textContent: 'Play', disabled: true });
const nearEnd = el('button', { textContent: 'Jump to the loop', disabled: true, title: 'To 5 seconds before its end starts to fade into its start' });
const level = el('input', { type: 'range', min: '0', max: '1', step: '0.05', value: '0.4' });
const cross = el('input', { type: 'range', min: '0', max: '12', step: '0.5', value: '4' });
const crossText = el('span');
const about = el('p', { className: 'dim' });
const mb = (bytes) => `${(bytes / 1e6).toFixed(1)} MB`;
file.onchange = () => {
  const f = file.files?.[0];
  if (!f)
    return;
  if (track) {
    track.loop.destroy();
    URL.revokeObjectURL(track.url);
  }
  void ctx.resume();
  const url = URL.createObjectURL(f);
  track = { url, bytes: f.size, loop: new StreamLoop(ctx, master, url, { volume: Number(level.value), crossfade: Number(cross.value) }) };
  track.loop.unlock();
  track.loop.start(1);
  toggle.disabled = nearEnd.disabled = false;
};
toggle.onclick = () => {
  if (!track)
    return;
  void ctx.resume();
  if (track.loop.playing)
    track.loop.stop(1);
  else
    track.loop.start(1);
};
nearEnd.onclick = () => track?.loop.seek(track.loop.duration - Math.min(Number(cross.value), track.loop.duration / 3) - 5);
level.oninput = () => track?.loop.setVolume(Number(level.value));
const showCross = () => (crossText.textContent = `${cross.value} s`);
cross.oninput = () => {
  track?.loop.setCrossfade(Number(cross.value));
  showCross();
};
showCross();
setInterval(() => {
  toggle.textContent = track?.loop.playing ? 'Stop' : 'Play';
  if (!track)
    return;
  const { position, duration } = track.loop;
  const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  about.textContent = duration
    ? `${clock(position)} of ${clock(duration)}. File: ${mb(track.bytes)}. Fully unpacked it would take about ${mb(duration * ctx.sampleRate * 2 * 4)} of memory; streamed, only a small part at a time.`
    : 'Opening… (if this stays, the browser cannot play this file)';
}, 250);
page.append(el('h2', { textContent: 'Try a long track' }), el('p', { className: 'dim', textContent: 'Choose an MP3 from your computer (from Pixabay, for example). It plays the way the game would: streamed, and looping by fading its end into its start. The file stays on your computer.' }), el('div', { className: 'line' }, file, toggle, nearEnd), el('div', { className: 'line' }, el('label', { className: 'line' }, 'Volume', level), el('label', { className: 'line' }, 'Loop fade', cross, crossText)), about);
