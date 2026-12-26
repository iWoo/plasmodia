// The sound preview page: hear every sound made so far, pick for each of the game's sounds, and copy
// the picks for Claude. Each has its own versions, and a list of every unused sound beside it.
// Below them: try out a long track from this computer, streamed the way the game would.
import { StreamLoop } from './stream.js';
import { render } from './synth.js';
import { FAMILIES, LIBRARY, SETS, SOUND_EVENTS, recipeFor, versionsOf } from './recipes.js';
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
function buffer(key, event) {
  const id = `${key}|${event.level}`;
  if (!made.has(id))
    made.set(id, render(recipeFor(key, event)));
  return made.get(id);
}
/** Plays sounds one after another (whatever was playing stops). `key`: the sound; `event`: what it's played for. */
async function play(list) {
  const mine = ++run;
  void ctx.resume();
  for (const p of playing)
    p.stop();
  playing = [];
  for (const { key, event } of list) {
    const sound = await buffer(key, event);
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
const PICKS = 'my-game.soundPicks3';
/** Event id -> the sound picked (a key in LIBRARY), or 'none' for "none of these". Only what's different from the game. */
const picks = (() => {
  try {
    return JSON.parse(localStorage.getItem(PICKS) ?? '{}');
  }
  catch {
    return {};
  }
})();
/** The sound an event has now: your pick, or the one in the game. */
const soundOf = ({ id, chosen }) => (picks[id] === 'none' ? undefined : (picks[id] ?? chosen));
const nameOf = (key, event) => {
  const s = LIBRARY.get(key);
  return s.event === event ? s.name : `${s.name} (${s.event.set ? `${s.event.set}, ${s.event.name.toLowerCase()}` : `made for "${s.event.name}"`})`;
};
const cards = new Map();
const rows = [];
const setCards = [];
function pick(event, key) {
  if (key === event.chosen || picks[event.id] === key)
    delete picks[event.id];
  else
    picks[event.id] = key;
  try {
    localStorage.setItem(PICKS, JSON.stringify(picks));
  }
  catch {
    // Storage blocked: the picks still work for this visit.
  }
  show();
}
/** The list of sounds that no event uses, by what they were made for. */
function unusedList(event) {
  const used = new Set(SOUND_EVENTS.map(soundOf));
  const groups = [event, ...SETS, ...SOUND_EVENTS.filter((e) => e !== event)].map((from) => {
    const free = [...LIBRARY].filter(([key, s]) => s.event === from && !used.has(key));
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
    versionsOf(event).forEach((_, v) => {
      const key = `${event.id}:${v}`;
      const card = cards.get(key);
      const user = SOUND_EVENTS.find((e) => soundOf(e) === key);
      card.classList.toggle('picked', !!user);
      card.lastElementChild.textContent = !user ? 'Pick' : user !== event ? `Used: ${user.name}` : picks[event.id] ? 'Picked' : 'In the game';
      card.lastElementChild.disabled = !!user;
    });
  }
  for (const { event, key, used } of setCards) {
    const users = SOUND_EVENTS.filter((e) => soundOf(e) === key);
    cards.get(key).classList.toggle('picked', users.length > 0);
    used.textContent = users.length ? `Used: ${users.map((e) => e.name).join(', ')}` : `${event.name.slice(0, -1)}, unused`;
  }
  const n = Object.keys(picks).length;
  const open = SOUND_EVENTS.filter((e) => !e.chosen && picks[e.id] === undefined).length;
  count.textContent = `${n} change${n === 1 ? '' : 's'} from the game${open ? `, ${open} not chosen yet` : ''}`;
}
function words() {
  const lines = SOUND_EVENTS.filter((e) => picks[e.id] !== undefined || !e.chosen).map((e) => {
    const key = picks[e.id];
    return `- ${e.id} (${e.name}): ${key === undefined ? 'not decided' : key === 'none' ? 'none of these' : `${nameOf(key, e)} [${key}]`}`;
  });
  return lines.length ? ['Use these sounds from previews/sounds/recipes.js (picked on the sound preview page):', ...lines].join('\n') : 'Sound preview page: no changes from the sounds in the game.';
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
const playSet = () => void play(SOUND_EVENTS.map((event) => ({ key: soundOf(event), event })).filter((s) => s.key));
page.append(
  el('h1', { textContent: 'Sound preview' }),
  el('p', { className: 'dim', textContent: "The game's sounds, all made by code. Click a name to hear it. To change one, pick another version of it, or choose any unused sound from the list beside it: it plays as soon as you choose it, and Use it makes it your pick. Then copy your picks for Claude." }),
  el('div', { className: 'bar' }, el('label', {}, 'Volume', volume), el('button', { textContent: 'Play the whole set', title: "The game's sounds, with your picks", onclick: playSet }), copy, count),
  manual,
);
for (const [i, event] of SETS.entries()) {
  if (event.set !== SETS[i - 1]?.set)
    page.append(el('h2', { textContent: `New family: ${event.set}` }), el('p', { className: 'dim', textContent: "Not made for one of the game's sounds. Listen here; to use one, choose it from the list beside any sound below." }));
  const grid = el('div', { className: 'versions' });
  event.sounds.forEach((v, n) => {
    const key = `${event.id}:${n}`;
    const used = el('span', { className: 'set-use' });
    const card = el('div', { className: 'version' }, el('button', { onclick: () => void play([{ key, event }]) }, `▶ ${v.name}`, el('span', { className: 'about', textContent: v.about })), used);
    cards.set(key, card);
    setCards.push({ event, key, used });
    grid.append(card);
  });
  page.append(el('div', { className: 'line' }, el('strong', { textContent: event.name }), el('span', { className: 'dim', textContent: event.when }), el('button', { textContent: `Play all ${event.name.toLowerCase()}`, onclick: () => void play(event.sounds.map((_, n) => ({ key: `${event.id}:${n}`, event }))) })), grid);
}
for (const event of SOUND_EVENTS) {
  const grid = el('div', { className: 'versions' });
  versionsOf(event).forEach((v, n) => {
    const key = `${event.id}:${n}`;
    const listen = el('button', { title: v.about, onclick: () => void play([{ key, event }]) }, `▶ ${v.name}`);
    if (n >= FAMILIES.length)
      listen.append(el('span', { className: 'about', textContent: v.about }));
    const card = el('div', { className: 'version' }, listen, el('button', { onclick: () => pick(event, key) }));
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
    el('div', { className: 'line' }, now.play, now.note, now.undo, list, use, none),
    el('details', { open: !event.chosen }, el('summary', { textContent: `All ${versionsOf(event).length} versions made for it` }), grid),
  );
}
page.append(
  el('h2', { textContent: 'Hear a whole family' }),
  el('p', { className: 'dim', textContent: 'All eight sounds in one style. Staying mostly in one family makes a game feel consistent, but mixing is fine.' }),
  ...FAMILIES.map((f, version) => el('div', { className: 'line' }, el('button', { textContent: `Play ${f.name}`, onclick: () => void play(SOUND_EVENTS.map((event) => ({ key: `${event.id}:${version}`, event }))) }), el('span', { className: 'dim', textContent: f.about }))),
);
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
