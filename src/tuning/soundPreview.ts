// The sound preview page (sounds.html): hear five versions of each sound, pick, and copy the picks for
// Claude. Below them: try out a long track from this computer, streamed the way the game would.

import { StreamLoop } from '../engine/stream';
import { render } from '../engine/synth';
import { loadSetting, saveSetting } from '../engine/settings';
import { FAMILIES, SOUND_EVENTS, recipeOf } from '../game/soundRecipes';

const page = document.getElementById('sounds')!;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: object = {}, ...inside: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  Object.assign(e, props);
  e.append(...inside);
  return e;
};

// ---------- Playing ----------

const ctx = new AudioContext();
const master = ctx.createGain();
master.connect(ctx.destination);
const made = new Map<string, Promise<AudioBuffer>>();
let playing: AudioBufferSourceNode[] = [];
let run = 0;

function buffer(event: number, version: number) {
  const key = `${event}.${version}`;
  if (!made.has(key)) made.set(key, render(recipeOf(SOUND_EVENTS[event], version)));
  return made.get(key)!;
}

/** Plays sounds one after another (whatever was playing stops). */
async function play(list: { event: number; version: number }[]) {
  const mine = ++run;
  void ctx.resume();
  for (const p of playing) p.stop();
  playing = [];
  for (const { event, version } of list) {
    const sound = await buffer(event, version);
    if (mine !== run) return;
    const source = new AudioBufferSourceNode(ctx, { buffer: sound });
    source.connect(master);
    source.start();
    playing.push(source);
    const card = cards[event][version];
    card.classList.add('sounding');
    // (The next one starts while this one is still ringing out.)
    const wait = list.length > 1 ? Math.min(sound.duration, 1.9) : sound.duration;
    await new Promise((r) => setTimeout(r, wait * 1000));
    card.classList.remove('sounding');
    if (mine !== run) return;
  }
}

// ---------- Picks ----------

/** Event id -> the version picked, or -1 for "none of these". */
const picks: Record<string, number> = (() => {
  try {
    return JSON.parse(loadSetting('soundPicks') ?? '{}') as Record<string, number>;
  } catch {
    return {};
  }
})();
const cards: HTMLElement[][] = [];
const nones: HTMLButtonElement[] = [];

function pick(event: number, version: number) {
  const { id } = SOUND_EVENTS[event];
  if (picks[id] === version) delete picks[id];
  else picks[id] = version;
  saveSetting('soundPicks', JSON.stringify(picks));
  show();
}

function show() {
  SOUND_EVENTS.forEach(({ id }, e) => {
    cards[e].forEach((c, v) => {
      c.classList.toggle('picked', picks[id] === v);
      c.lastElementChild!.textContent = picks[id] === v ? 'Picked' : 'Pick';
    });
    nones[e].classList.toggle('on', picks[id] === -1);
  });
  const n = SOUND_EVENTS.filter(({ id }) => picks[id] !== undefined).length;
  count.textContent = `${n} of ${SOUND_EVENTS.length} decided`;
}

const picked = () => SOUND_EVENTS.map(({ id }, event) => ({ event, version: picks[id] ?? -1 })).filter((p) => p.version >= 0);

function words() {
  const lines = SOUND_EVENTS.map(({ id, name }) => `- ${id} (${name}): ${picks[id] === undefined ? 'not decided' : picks[id] < 0 ? 'none of these' : FAMILIES[picks[id]].name}`);
  return ['Use these sounds from src/game/soundRecipes.ts (picked on the sound preview page):', ...lines].join('\n');
}

const count = el('span', { className: 'dim' });
const manual = el('textarea', { hidden: true, readOnly: true, rows: 10, cols: 60 });
const copy = el('button', { textContent: 'Copy my picks for Claude' });
copy.onclick = async () => {
  try {
    await navigator.clipboard.writeText(words());
    copy.textContent = 'Copied!';
    setTimeout(() => (copy.textContent = 'Copy my picks for Claude'), 1500);
  } catch {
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

page.append(
  el('h1', { textContent: 'Sound preview' }),
  el('p', { className: 'dim', textContent: 'Five versions of each sound, all made by code. Click a name to hear it, then pick the one you like. The game still plays its old sound until you send your picks.' }),
  el('div', { className: 'bar' }, el('label', {}, 'Volume', volume), el('button', { textContent: 'Play my picks', onclick: () => void play(picked()) }), copy, count),
  manual,
  el('h2', { textContent: 'Hear a whole family' }),
  el('p', { className: 'dim', textContent: 'All eight sounds in one style. Staying mostly in one family makes a game feel consistent, but mixing is fine.' }),
  ...FAMILIES.map((f, version) =>
    el('div', { className: 'line' }, el('button', { textContent: `Play ${f.name}`, onclick: () => void play(SOUND_EVENTS.map((_, event) => ({ event, version }))) }), el('span', { className: 'dim', textContent: f.about })),
  ),
);

SOUND_EVENTS.forEach((s, event) => {
  cards[event] = FAMILIES.map((f, version) =>
    el('div', { className: 'version' }, el('button', { textContent: `▶ ${f.name}`, onclick: () => void play([{ event, version }]) }), el('button', { onclick: () => pick(event, version) })),
  );
  nones[event] = el('button', { textContent: 'None of these', onclick: () => pick(event, -1) });
  page.append(el('h2', { textContent: s.name }), el('p', { className: 'dim', textContent: s.when }), el('div', { className: 'versions' }, ...cards[event]), el('div', { className: 'line' }, nones[event]));
});
show();

// ---------- Long tracks ----------

let track: { loop: StreamLoop; url: string; bytes: number } | null = null;
const file = el('input', { type: 'file', accept: 'audio/*' });
const toggle = el('button', { textContent: 'Play', disabled: true });
const nearEnd = el('button', { textContent: 'Jump to the loop', disabled: true, title: 'To 5 seconds before its end starts to fade into its start' });
const level = el('input', { type: 'range', min: '0', max: '1', step: '0.05', value: '0.4' });
const cross = el('input', { type: 'range', min: '0', max: '12', step: '0.5', value: '4' });
const crossText = el('span');
const about = el('p', { className: 'dim' });
const mb = (bytes: number) => `${(bytes / 1e6).toFixed(1)} MB`;

file.onchange = () => {
  const f = file.files?.[0];
  if (!f) return;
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
  if (!track) return;
  void ctx.resume();
  if (track.loop.playing) track.loop.stop(1);
  else track.loop.start(1);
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
  if (!track) return;
  const { position, duration } = track.loop;
  const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  about.textContent = duration
    ? `${clock(position)} of ${clock(duration)}. File: ${mb(track.bytes)}. Fully unpacked it would take about ${mb(duration * ctx.sampleRate * 2 * 4)} of memory; streamed, only a small part at a time.`
    : 'Opening… (if this stays, the browser cannot play this file)';
}, 250);

page.append(
  el('h2', { textContent: 'Try a long track' }),
  el('p', { className: 'dim', textContent: 'Choose an MP3 from your computer (from Pixabay, for example). It plays the way the game would: streamed, and looping by fading its end into its start. The file stays on your computer.' }),
  el('div', { className: 'line' }, file, toggle, nearEnd),
  el('div', { className: 'line' }, el('label', { className: 'line' }, 'Volume', level), el('label', { className: 'line' }, 'Loop fade', cross, crossText)),
  about,
);
