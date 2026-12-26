// The startup log, second by second. Everything on screen follows from the time alone, so the slider can
// stop anywhere. It uses nothing from the game: the words, times and noise are copies of the game's.
import { SETS } from './sounds.js';
import { render } from './synth.js';
import { tuned } from './tune.js';

const $ = (id) => document.getElementById(id);

// Times in seconds, as in the game (CONFIG.globe.reveal and CONFIG.bootConsole).
const LOADED = 12.3; // the planet has finished loading in
const END_EARLY = 1.5; // the last line comes this long before that
const SHOWN = 12; // most lines at once
const WAIT = 0.35; // noise before the first digit comes clear
const FOLD = 0.5;
const WELCOME = 3;

/** Data, which decodes. Anything else is words. */
const data = (text) => ({ data: text });
const time = (text) => text.split(/(\d+)/).filter(Boolean).map((p) => (/\d/.test(p) ? data(p) : p));
const spin = (text, to, decimals = 0) => ({ text, to, decimals });
const lines = () => [
  'Recovery OS v232 - cold boot', spin('Core memory check', 100), 'Loading orbital drivers ... OK', 'Acquiring satellite carrier ... locked',
  'Handshake with Recovery Orbiter ... OK', spin('Receiving sensor data', 100), 'Orbit stable / attitude nominal', 'Surface scan: no active field station',
  spin('Ice coverage:', 21.4, 1), spin('Land coverage:', 58.2, 1), spin('Water coverage:', 20.4, 1), spin('Downloading xenocontamination report', 100), spin('Xenocontamination of surface:', 3.1, 1),
  { stats: [['Last expedition: ', ...time('00d 02h 41m')], [data('63'), ' built'], [data('48.2K'), ' gathered'], [data($('how').value)]] },
  { stats: [['Restoration Program: Plasmodia'], [data('14'), ' expeditions']] },
  { stats: [['Program total: ', ...time('01d 05h 12m')], [data('712'), ' built'], [data('1.2M'), ' gathered']] },
  'Command Center drop on standby',
];
const FIRST_STAT = 13;

const steady = (n) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};
const NOISE = '#%&*+=/<>?0123456789';
const noiseAt = (t, row, i) => NOISE[Math.floor(steady(Math.floor(t * 24) * 31 + i * 7 + row * 101) * NOISE.length)];

function words(line, t, row, gap) {
  if (typeof line === 'string') return [line];
  if (line.stats) {
    let n = 0;
    const digit = Number($('digit').value);
    return line.stats.flatMap((pieces, i) => {
      const part = document.createElement('span');
      part.className = 'part';
      part.textContent = pieces.map((p) => (typeof p === 'string' ? p : [...p.data].map((c) => {
        const at = WAIT + n++ * digit;
        return c === ' ' || t >= at ? c : noiseAt(t, row, n);
      }).join(''))).join('') + (i < line.stats.length - 1 ? ' /' : '');
      return i ? [' ', part] : [part];
    });
  }
  const p = Math.min(1, t / Math.min(1.2, gap * 0.9));
  const v = p >= 1 ? line.to : Math.min(line.to, Math.max(0, line.to * (p + (steady(Math.floor(t * 20) + row) - 0.5) * 0.3)));
  return [`${line.text} ${v.toFixed(line.decimals)}%`];
}

// ---------- Sounds ----------

/** Every sound that can be picked, by key ("click:0"). One tuned on the sound page is there as it was first made too ("beep:0:first"). */
const SOUNDS = new Map(SETS.flatMap((set) => set.sounds.flatMap((s, i) => {
  const { voices, echo, room, speaker, reverb } = s;
  const recipe = { voices, echo, room, speaker, reverb, loudness: 0.1 * set.level };
  const key = `${set.id}:${i}`;
  return s.tune ? [[key, { set, name: `${s.name} (tuned)`, recipe: tuned(recipe, s.tune) }], [`${key}:first`, { set, name: `${s.name} (first version)`, recipe }]] : [[key, { set, name: s.name, recipe }]];
})));
/** When sounds play. */
const MOMENTS = { line: 'A line appears', check: 'A check passes', number: 'A number clears', fold: 'It folds away', welcome: 'The welcome' };
/** Mixes to start from: moment -> [sound, volume]. */
const MIXES = {
  Both: { line: ['click:0', 0.35], check: ['beep:0', 0.4], number: ['beep:0:first', 0.35], fold: ['click:4', 0.6], welcome: ['beep:2', 0.6] },
  'Clicks only': { line: ['click:0', 0.35], check: ['click:1', 0.4], number: ['click:0', 0.5], fold: ['click:4', 0.7], welcome: ['click:2', 0.4] },
  'Beeps only': { line: ['beep:0:first', 0.2], check: ['beep:0', 0.4], number: ['beep:0:first', 0.35], fold: ['beep:3', 0.35], welcome: ['beep:4', 0.6] },
  Sparse: { line: ['', 0.35], check: ['beep:0', 0.4], number: ['', 0.35], fold: ['click:4', 0.6], welcome: ['beep:2', 0.6] },
  Silent: { line: ['', 0.35], check: ['', 0.4], number: ['', 0.35], fold: ['', 0.6], welcome: ['', 0.6] },
};
const ctx = new AudioContext();
const master = ctx.createGain();
master.connect(ctx.destination);
/** Each sound is worked out once, before it's needed. */
const made = new Map();
function ready(key) {
  if (key && !made.has(key)) {
    made.set(key, null);
    void render(SOUNDS.get(key).recipe).then((buffer) => made.set(key, buffer));
  }
}
const moments = Object.entries(MOMENTS).map(([id, name]) => {
  const box = Object.assign(document.createElement('div'), { className: 'moment' });
  const pick = document.createElement('select');
  pick.ariaLabel = `Sound: ${name}`;
  pick.append(new Option('No sound', ''));
  for (const set of SETS) {
    const group = Object.assign(document.createElement('optgroup'), { label: set.name });
    for (const [key, s] of SOUNDS) if (s.set === set) group.append(new Option(s.name, key));
    pick.append(group);
  }
  const loud = Object.assign(document.createElement('input'), { type: 'range', min: 0, max: 1, step: 0.05, ariaLabel: `Volume: ${name}` });
  const m = { id, name, box, pick, loud, lit: 0 };
  // (A change plays the sound, and makes the mix your own.)
  pick.onchange = loud.onchange = () => {
    $('mix').value = 'Yours';
    ready(pick.value);
    void ctx.resume().then(() => setTimeout(() => sound(id), 120));
  };
  box.append(name, pick, loud);
  $('moments').append(box);
  return m;
});
$('mix').append(...Object.keys(MIXES).map((m) => new Option(m)), new Option('Yours'));
function setMix(name) {
  for (const m of moments) {
    [m.pick.value, m.loud.value] = MIXES[name][m.id];
    ready(m.pick.value);
  }
}
setMix('Both');
$('mix').onchange = () => MIXES[$('mix').value] && setMix($('mix').value);

function sound(id) {
  const m = moments.find((x) => x.id === id);
  const buffer = made.get(m.pick.value);
  if (!buffer || !$('sound').classList.contains('on') || ctx.state !== 'running') return;
  const level = new GainNode(ctx, { gain: Number(m.loud.value) });
  const source = new AudioBufferSourceNode(ctx, { buffer });
  source.connect(level).connect(master);
  source.start();
  m.box.classList.add('sounding');
  clearTimeout(m.lit);
  m.lit = setTimeout(() => m.box.classList.remove('sounding'), 150);
}

/** Every sound of the sequence: when, and which moment it is. From the same times as the picture. */
function cues() {
  const all = lines();
  const gap = gapOf(all);
  const digit = Number($('digit').value);
  const out = all.flatMap((line, i) => {
    const at = i * gap;
    const list = [{ at, id: 'line' }];
    if (line.stats) {
      // Each number, as its last digit comes clear.
      let n = 0;
      for (const p of line.stats.flat()) if (typeof p !== 'string') list.push({ at: at + WAIT + ((n += p.data.length) - 1) * digit, id: 'number' });
    } else if (line.text) list.push({ at: at + Math.min(1.2, gap * 0.9), id: 'check' });
    else if (/ (OK|locked|nominal)$/.test(line)) list.push({ at: at + 0.12, id: 'check' });
    return list;
  });
  const foldAt = LOADED + hold();
  return [...out, { at: foldAt, id: 'fold' }, { at: foldAt + FOLD, id: 'welcome' }];
}
$('sound').onclick = () => {
  $('sound').textContent = $('sound').classList.toggle('on') ? 'Sound on' : 'Sound off';
  void ctx.resume();
};
const setVolume = () => (master.gain.value = Number($('volume').value));
$('volume').oninput = setVolume;
setVolume();
// (Browsers only allow sound after a click or tap.)
ctx.onstatechange = () => ($('blocked').hidden = ctx.state === 'running');

// ---------- Playing ----------

let t = 0;
let playing = true;
const hold = () => Number($('hold').value);
const end = () => LOADED + hold() + FOLD + WELCOME;
const gapOf = (all) => (LOADED - END_EARLY) / all.length;

function draw() {
  const all = lines();
  const gap = gapOf(all);
  const foldAt = LOADED + hold();
  const boot = $('boot');
  const cursor = document.createElement('i');
  cursor.style.opacity = Math.floor(t * 2.5) % 2 ? 0.6 : 1;
  const row = (content) => {
    const e = document.createElement('div');
    e.append(...content);
    return e;
  };
  if (t >= foldAt) boot.replaceChildren(row(['This world can still be saved, Commander.']));
  else boot.replaceChildren(...all.map((l, i) => ({ l, i })).filter(({ i }) => i * gap <= t).slice(-SHOWN).map(({ l, i }) => row(words(l, t - i * gap, i, gap))));
  boot.lastElementChild?.append(cursor);
  const phone = $('screen').classList.contains('phone');
  const tall = (phone ? Math.min(SHOWN * 1.35 * 11, 196) : SHOWN * 1.35 * 12);
  const small = (phone ? 2 : 1) * 1.35 * (phone ? 11 : 12);
  const folding = Math.min(1, Math.max(0, (t - foldAt) / FOLD));
  boot.style.maxHeight = `${tall + (small - tall) * folding}px`;
  boot.style.opacity = Math.min(1, Math.max(0, (end() - t) / 0.4));
  $('planet').style.opacity = Math.min(1, t / LOADED);
  const statsAt = FIRST_STAT * gap;
  $('now').textContent = t < statsAt ? 'the planet loads in, the log types out' : t < LOADED - END_EARLY ? "the expeditions' numbers decode" : t < LOADED ? 'the last of the load-in' : t < foldAt ? 'the extra pause, to read it' : t < foldAt + FOLD ? 'folding to one line' : t < end() ? 'the welcome' : 'finished';
  $('time').max = end();
  $('time').value = t;
  $('clock').textContent = `${t.toFixed(1)} of ${end().toFixed(1)} s`;
  $('holdText').textContent = `${hold()} s`;
  $('digitText').textContent = `${$('digit').value} s`;
  $('play').textContent = playing ? 'Stop' : 'Replay';
}

$('play').onclick = async () => {
  const start = !playing;
  // (Sound takes a moment to wake up the first time: wait for it, but not for long, so the first line is heard too.)
  await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 300))]);
  playing = start;
  if (playing) t = $('from').value === 'stats' ? FIRST_STAT * gapOf(lines()) - 0.5 : 0;
  draw();
};
$('time').oninput = () => {
  playing = false;
  t = Number($('time').value);
  draw();
};
for (const id of ['how', 'hold', 'digit']) $(id).oninput = draw;
$('phone').onclick = () => {
  $('phone').classList.toggle('on', $('screen').classList.toggle('phone'));
  draw();
};
$('copy').onclick = async () => {
  const text = `Startup log (previews/boot-console): extra pause ${hold()} s, decode ${$('digit').value} s per digit.\nSounds (${$('mix').value}; from previews/sounds): ${moments.map((m) => `${m.name}: ${m.pick.value ? `${SOUNDS.get(m.pick.value).name} [${m.pick.value}] at ${m.loud.value}` : 'none'}`).join('; ')}.`;
  try {
    await navigator.clipboard.writeText(text);
    $('copy').textContent = 'Copied!';
  } catch {
    $('copy').textContent = text;
  }
  setTimeout(() => ($('copy').textContent = 'Copy my choice for Claude'), 2500);
};
if (innerWidth < 640) $('phone').click();
let before = performance.now();
function frame(now) {
  if (playing) {
    const from = t;
    t = Math.min(end(), t + (now - before) / 1000);
    for (const c of cues()) if ((c.at > from || (from === 0 && c.at === 0)) && c.at <= t) sound(c.id);
    if (t >= end()) playing = false;
    draw();
  }
  before = now;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
