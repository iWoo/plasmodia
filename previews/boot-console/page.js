// The startup log, second by second. Everything on screen follows from the time alone, so the slider can
// stop anywhere. It uses nothing from the game: the words, times and noise are copies of the game's.
// The sounds are the sound page's (previews/sounds/), so whatever is tuned there can be used here.
import { LIBRARY, SETS, SOUND_EVENTS, recipeFor } from '../sounds/recipes.js';
import { render } from '../sounds/synth.js';
import { real, tuned } from '../sounds/tune.js';
import { APPEAR, HOLD, between, createRings, keptLook, smooth } from '../welcome-rings/rings.js';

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

/** The slider settings kept in this browser by the sound page (they count before the ones in recipes.js). */
let mine = {};
try {
  mine = JSON.parse(localStorage.getItem('plasmodia.soundTunings') ?? localStorage.getItem('my-game.soundTunings') ?? '{}');
} catch {
  // Storage blocked, or damaged: only the tunings in recipes.js.
}
/** Every sound that can be picked, by key ("click:0"). A tuned one is there as it was first made too ("beep:0:first"). */
const SOUNDS = new Map([...LIBRARY].flatMap(([key, { event, name, tune }]) => {
  const changes = real(mine[key] ?? tune);
  const recipe = recipeFor(key, event);
  return Object.keys(changes).length ? [[key, { event, name: `${name} (tuned)`, tuned: true, recipe: tuned(recipe, changes) }], [`${key}:first`, { event, name: `${name} (first version)`, recipe }]] : [[key, { event, name, recipe }]];
}));
/** When sounds play. */
const MOMENTS = { press: 'Rings: picked up', white: 'Rings: turn white', apart: 'Rings: let go early', link: 'Rings: connected', line: 'A line appears', check: 'A check passes', number: 'A number clears', fold: 'It folds away', welcome: 'The welcome' };
/** Mixes to start from: moment -> [sound, volume]. */
const MIXES = {
  Both: { press: ['click:0', 0.7], white: ['beep:0:first', 0.4], apart: ['', 0.4], link: ['whirr:3', 0.5], line: ['click:0', 0.35], check: ['beep:0', 0.4], number: ['beep:0:first', 0.35], fold: ['click:4', 0.6], welcome: ['beep:2', 0.6] },
  'Clicks only': { press: ['click:0', 0.7], white: ['click:1', 0.4], apart: ['', 0.4], link: ['click:3', 0.6], line: ['click:0', 0.35], check: ['click:1', 0.4], number: ['click:0', 0.5], fold: ['click:4', 0.7], welcome: ['click:2', 0.4] },
  'Beeps only': { press: ['beep:0:first', 0.5], white: ['beep:0:first', 0.4], apart: ['', 0.4], link: ['beep:4', 0.5], line: ['beep:0:first', 0.2], check: ['beep:0', 0.4], number: ['beep:0:first', 0.35], fold: ['beep:3', 0.35], welcome: ['beep:4', 0.6] },
  Sparse: { press: ['click:0', 0.7], white: ['', 0.4], apart: ['', 0.4], link: ['whirr:3', 0.5], line: ['', 0.35], check: ['beep:0', 0.4], number: ['', 0.35], fold: ['click:4', 0.6], welcome: ['beep:2', 0.6] },
  Silent: { press: ['', 0.7], white: ['', 0.4], apart: ['', 0.4], link: ['', 0.5], line: ['', 0.35], check: ['', 0.4], number: ['', 0.35], fold: ['', 0.6], welcome: ['', 0.6] },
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
  const group = (label, test) => {
    const g = Object.assign(document.createElement('optgroup'), { label });
    for (const [key, s] of SOUNDS) if (test(s)) g.append(new Option(s.name, key));
    if (g.children.length) pick.append(g);
  };
  group('Your tuned sounds', (s) => s.tuned);
  for (const set of SETS) group(set.name, (s) => s.event === set && !s.tuned);
  for (const event of SOUND_EVENTS) group(`Made for: ${event.name}`, (s) => s.event === event && !s.tuned);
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
    const [key, loud] = MIXES[name][m.id];
    // (One that isn't tuned any more, or was thrown away, is still found if there's any version of it.)
    m.pick.value = [key, key.replace(':first', '')].find((k) => SOUNDS.has(k)) ?? '';
    m.loud.value = loud;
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
let playing = false;

// ---------- The welcome screen ----------

/** How long connecting takes, in seconds: the first time, and for a returning player. */
const connectTime = () => ($('player').value === 'back' ? 0.5 : 1.8);
/** The planet's day ("spin"), in seconds (CONFIG.day.length), and in hours of the story: a minute of play is an hour there. */
const DAY = 300;
const DAY_HOURS = DAY / 60;
const two = (n) => String(Math.floor(n)).padStart(2, '0');
/** The station's local time (0 and 1 are midnight, 0.5 noon). A made-up start, running at the game's pace. */
function localTime(s) {
  const spin = (0.314 + s / DAY) % 1;
  const minutes = spin * DAY_HOURS * 60;
  const centi = (spin * 100).toFixed(1);
  const clock = `${two(minutes / 60)}:${two(minutes % 60)}`;
  return { centi, hours: clock, both: `${clock} (${centi})` }[$('units').value];
}
const timesLine = (s) => `<div class="times"><span>Station time: ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span><i> &nbsp;|&nbsp; </i><span>Spin: ${DAY_HOURS}h day cycle</span><i> &nbsp;|&nbsp; </i><span>Local time: ${localTime(s)}</span></div>`;
/** 'welcome': waiting for the button. 'linking': connecting. 'log': the startup log. */
let stage = 'welcome';
let linked = 0;
const HAIL = {
  Rings: [],
  Signal: ['<span class="big">Restoration Program</span>', 'Recovery Orbiter now holding', 'geostationary around <em>Plasmodia</em>', '', ''],
  Orbiter: ['<span class="big"><em>Plasmodia</em></span>', 'Restoration Program orbiter', 'now holding geostationary', 'Awaiting its Commander'],
  Console: ['Restoration Program terminal', 'Orbiter .... holding geostationary', 'Planet ..... <em>Plasmodia</em>', 'Status ..... awaiting Commander', 'Uplink ..... <b>not connected</b>', '&nbsp;', 'Connect to take command.'],
};
const orbiter = Object.assign(new Image(), { src: './orbiter.png' });
const scope = $('scope');
const g = scope.getContext('2d');

// Each waveform: noise that gives way to something clean and regular as `clean` goes from 0 to 1.
const CYAN = '#5ff4ff';
const lit = (clean) => (clean > 0.97 ? '#ffffff' : CYAN);
/** Jumpy values between -1 and 1, new ones 24 times a second. */
const hiss = (n, s) => steady(n * 3 + Math.floor(s * 24) * 977) * 2 - 1;
/** Slower patches of louder and quieter noise. */
const swell = (n, s) => 0.35 + 0.65 * steady(Math.floor(n / 9) + Math.floor(s * 24) * 13);
const WAVES = {
  // One line across a scope: static, then a single pure wave.
  Trace(W, H, s, clean) {
    g.fillStyle = '#0c3a46';
    for (let x = 0; x < W; x += 24) g.fillRect(x, H / 2, 12, 1);
    let last = null;
    for (let x = 0; x < W; x++) {
      const edge = Math.sin((Math.PI * x) / W);
      const y = Math.round(H / 2 + edge * (Math.sin(x / 9 - s * 6) * (3 + 15 * clean) + hiss(x, s) * 17 * swell(x, s) * (1 - clean)));
      g.fillStyle = lit(clean);
      g.fillRect(x, Math.min(y, last ?? y), 1, Math.abs(y - (last ?? y)) + 1);
      last = y;
    }
  },
  // A row of level bars: jumping about, then one smooth swell rolling across.
  Bars(W, H, s, clean) {
    for (let n = 0; n < 40; n++) {
      const edge = 0.25 + 0.75 * Math.sin((Math.PI * (n + 0.5)) / 40);
      const wild = steady(n * 7 + Math.floor(s * 12) * 311) ** 2;
      const tall = Math.max(1, Math.round(edge * (H / 2 - 2) * (wild * (1 - clean) + (0.5 + 0.5 * Math.sin(n / 3 - s * 5)) * clean)));
      for (let k = 0; k < tall; k += 3) {
        g.fillStyle = k > 18 ? '#ffffff' : k > 9 ? CYAN : '#2a9aa8';
        g.fillRect(n * 6 + 1, H / 2 - 2 - k, 4, 2);
        g.fillRect(n * 6 + 1, H / 2 + 1 + k, 4, 2);
      }
    }
  },
  // Data: broken, flickering blocks, then a steady square pulse marching past.
  Digital(W, H, s, clean) {
    let last = null;
    for (let x = 0; x < W; x += 2) {
      const cell = Math.floor((x + s * 40) / 12);
      const broken = steady(Math.floor(x / 4) * 5 + Math.floor(s * 14) * 71);
      const good = steady(Math.floor(x / 12) * 17 + 5) < clean * 1.02;
      const high = good ? cell % 2 === 0 : broken > 0.5;
      if (!good && broken > 0.82) {
        last = null;
        continue;
      }
      const y = H / 2 + (high ? -12 : 12);
      g.fillStyle = good ? lit(clean) : '#2a9aa8';
      g.fillRect(x, y, 2, 2);
      if (last !== null && last !== y) g.fillRect(x, Math.min(y, last), 2, Math.abs(y - last) + 2);
      last = y;
    }
  },
  // A ring: ragged all round, then an even circle with ripples going out from its middle.
  Ring(W, H, s, clean) {
    const dot = (r, a, colour) => {
      g.fillStyle = colour;
      g.fillRect(Math.round(W / 2 + Math.cos(a) * r), Math.round(H / 2 + Math.sin(a) * r), 1, 1);
    };
    for (let k = 0; k < 3; k++) {
      const out = (s * 0.5 + k / 3) % 1;
      if (steady(k + Math.floor(s * 3)) < 0.25 + clean) for (let a = 0; a < 90; a++) if (a % 3) dot(4 + out * 22, (a / 90) * Math.PI * 2, out > 0.6 ? '#0c3a46' : '#1c6a78');
    }
    for (let n = 0; n < 420; n++) {
      const a = (n / 420) * Math.PI * 2;
      const r = 33 + hiss(Math.floor(n / 3), s) * 11 * swell(n / 4, s) * (1 - clean) + Math.sin(a * 12 + s * 4) * 3.5 * clean;
      dot(r, a, lit(clean));
      if (n % 2) dot(r + 1, a, lit(clean));
    }
  },
  // Rows of ridges, like a pulsar's trace: scattered, then the same peak lined up in every row.
  Ridges(W, H, s, clean) {
    const rows = 9;
    for (let k = 0; k < rows; k++) {
      const base = 22 + k * 6;
      const peak = W / 2 + (steady(k * 31 + Math.floor(s * 1.5)) - 0.5) * 120 * (1 - clean);
      for (let x = 40; x < W - 40; x++) {
        const near = Math.exp(-(((x - peak) / 17) ** 2));
        const up = near * (12 + 5 * Math.sin(s * 5 - k * 0.7)) * (0.45 + 0.55 * clean) + Math.abs(hiss(x + k * 400, s)) * (1 - clean) * 5 * (0.3 + near);
        const y = Math.round(base - up);
        // (Each row hides what's behind it.)
        g.fillStyle = '#000000';
        g.fillRect(x, y, 1, base + 1 - y);
        g.fillStyle = up > 9 ? lit(clean) : up > 3 ? CYAN : '#2a9aa8';
        g.fillRect(x, y, 1, 1);
      }
    }
  },
};
/** The rings, with the look kept by their own page. They fade by themselves, over the start of the log. */
const look = { ...keptLook(), player: $('player').value };
const rings = createRings($('screen'), look, (what) => {
  // (A phone's first touch can't make sound until it's lifted: a sound that would come too late is left out.)
  const at = performance.now();
  void ctx.resume().then(() => performance.now() - at < 400 && sound(what));
});
const isRings = () => $('style').value === 'Rings';
function drawWelcome(now, dt = 0) {
  const style = $('style').value;
  const fading = isRings() && playing && t < APPEAR && rings.since >= 0;
  rings.root.hidden = !isRings() || (stage === 'log' && !fading);
  if (!rings.root.hidden) rings.step(now, dt);
  const shown = stage !== 'log' && !isRings();
  $('welcome').hidden = !shown;
  if (!shown) return;
  const s = now / 1000;
  /** How far the connection is (0 to 1), a little unevenly. */
  const p = stage === 'linking' ? Math.min(1, linked / connectTime()) : 0;
  $('welcome').classList.toggle('console', style === 'Console');
  const text = [...HAIL[style]];
  const back = $('player').value === 'back';
  if (style === 'Signal') {
    text[3] = timesLine(s);
    text[4] = `Ansible signal: ${back ? 'locked' : 'weak'}`;
  }
  if (stage === 'linking') {
    const dots = '.'.repeat(1 + Math.min(4, Math.floor(p * 7))).padEnd(5, '\u00a0');
    if (style === 'Signal' && !back) text[4] = `Ansible signal: ${p > 0.75 ? 'locked' : `locking ${Math.floor(p * 133)}%`}`;
    if (style === 'Orbiter') text[3] = p > 0.75 ? 'Connection established' : 'Beam acquired';
    if (style === 'Console') text[4] = `Uplink ${dots} <b>${p > 0.75 ? 'connected' : 'connecting'}</b>`;
  }
  const html = text.map((l) => `<div>${l}</div>`).join('');
  if ($('hail').innerHTML !== html) $('hail').innerHTML = html;
  $('connect').disabled = stage === 'linking';
  $('connect').textContent = stage === 'linking' ? (p > 0.75 ? 'Connected' : 'Connecting') : 'Establish connection';
  if (style === 'Console') return;
  const W = 240;
  const H = style === 'Orbiter' ? 110 : { Ring: 96, Ridges: 80 }[$('wave').value] ?? 60;
  if (scope.width !== W || scope.height !== H) Object.assign(scope, { width: W, height: H });
  g.clearRect(0, 0, W, H);
  if (style === 'Signal') {
    // (A returning player's signal is nearly clean from the start.)
    const eased = p * p * (3 - 2 * p);
    WAVES[$('wave').value](W, H, s, back ? 0.85 + 0.15 * eased : eased);
    return;
  }
  for (let i = 0; i < 46; i++) {
    g.fillStyle = steady(i + Math.floor(s * 2 + i)) > 0.85 ? '#ffffff' : '#4a5a6a';
    g.fillRect(Math.floor(steady(i * 5) * W), Math.floor(steady(i * 9 + 3) * 76), 1, 1);
  }
  const planet = g.createLinearGradient(0, 84, 0, H);
  planet.addColorStop(0, '#8a6450');
  planet.addColorStop(0.2, '#4a3430');
  planet.addColorStop(1, '#0a0608');
  g.fillStyle = planet;
  g.beginPath();
  g.arc(W / 2, 334, 250, 0, Math.PI * 2);
  g.fill();
  const y = 8 + Math.round(Math.sin(s * 0.9) * 1.5);
  // The beam: a blinking call while it waits, reaching all the way down once connecting.
  g.fillStyle = p > 0.75 ? '#ffffff' : '#5ff4ff';
  const down = stage === 'linking' ? Math.min(1, p / 0.75) : 0.3;
  for (let d = 0; d < 30 * down; d += 3) if (stage === 'linking' || Math.floor(s * 6 - d / 3) % 4 === 0) g.fillRect(W / 2 - 1, y + 48 + d, 2, 2);
  g.drawImage(orbiter, Math.round(W / 2 - orbiter.width / 2), y);
}
$('connect').onclick = async () => {
  await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 300))]);
  linked = 0;
  stage = 'linking';
  playing = true;
  sound('press');
  setTimeout(() => sound('link'), 180);
  draw();
};
function begin() {
  const stats = $('from').value === 'stats';
  t = stats ? FIRST_STAT * gapOf(lines()) - 0.5 : 0;
  stage = stats || $('style').value === 'None' ? 'log' : 'welcome';
  playing = stage === 'log';
  // (Shown first: a button that's hidden or switched off can't be selected. Then Enter presses it.)
  rings.reset();
  drawWelcome(performance.now());
  if (stage === 'welcome') (isRings() ? rings.button : $('connect')).focus({ preventScroll: true });
}
$('style').onchange = $('player').onchange = $('wave').onchange = () => {
  look.player = $('player').value;
  $('from').value = '0';
  begin();
  draw();
};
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
  boot.style.visibility = stage === 'log' ? '' : 'hidden';
  boot.style.opacity = Math.min(1, Math.max(0, (end() - t) / 0.4));
  $('planet').style.opacity = Math.min(1, t / LOADED);
  if (isRings()) {
    // The planet starts in the ring, at its size in far orbit, and glides in to its usual size if an expedition is under way.
    const full = phone ? 300 : 352;
    const far = rings.root.parentElement.clientWidth ? Math.min($('screen').clientWidth, $('screen').clientHeight) * 0.42 : full;
    const size = look.then === 'glide' ? between(far, full, smooth(Math.min(1, Math.max(0, (t - APPEAR) / look.glide)))) : far;
    Object.assign($('planet').style, { width: `${size}px`, height: `${size}px`, opacity: stage === 'log' ? 0.35 * Math.min(1, t / APPEAR) + 0.65 * Math.min(1, t / LOADED) : 0 });
  } else Object.assign($('planet').style, { width: '', height: '' });
  $('waveBox').hidden = $('unitsBox').hidden = isRings();
  const statsAt = FIRST_STAT * gap;
  $('now').textContent = stage === 'welcome' ? 'the welcome screen, waiting for you' : stage === 'linking' ? 'connecting' : t < statsAt ? 'the planet loads in, the log types out' : t < LOADED - END_EARLY ? "the expeditions' numbers decode" : t < LOADED ? 'the last of the load-in' : t < foldAt ? 'the extra pause, to read it' : t < foldAt + FOLD ? 'folding to one line' : t < end() ? 'the welcome' : 'finished';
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
  if (start) begin();
  else playing = false;
  draw();
};
$('time').oninput = () => {
  playing = false;
  stage = 'log';
  t = Number($('time').value);
  draw();
};
for (const id of ['how', 'hold', 'digit']) $(id).oninput = draw;
$('phone').onclick = () => {
  $('phone').classList.toggle('on', $('screen').classList.toggle('phone'));
  draw();
};
$('copy').onclick = async () => {
  const text = `Startup log (previews/boot-console): welcome screen ${$('style').value}${isRings() ? '' : `, waveform ${$('wave').value}, local time in ${$('units').value}`}, extra pause ${hold()} s, decode ${$('digit').value} s per digit.\nSounds (${$('mix').value}; from previews/sounds): ${moments.map((m) => `${m.name}: ${m.pick.value ? `${SOUNDS.get(m.pick.value).name} [${m.pick.value}] at ${m.loud.value}` : 'none'}`).join('; ')}.`;
  try {
    await navigator.clipboard.writeText(text);
    $('copy').textContent = 'Copied!';
  } catch {
    $('copy').textContent = text;
  }
  setTimeout(() => ($('copy').textContent = 'Copy my choice for Claude'), 2500);
};
// Every choice is kept in this browser, so a reload doesn't lose it.
const CHOICES = 'plasmodia.preview.startupLog';
const kept = ['style', 'player', 'wave', 'units', 'how', 'hold', 'digit', 'volume', 'mix'].map($);
try {
  const saved = JSON.parse(localStorage.getItem(CHOICES) ?? '{}') ?? {};
  for (const c of kept) {
    const was = c.value;
    if (typeof saved[c.id] === 'string') c.value = saved[c.id];
    if (c.value === '') c.value = was;
  }
  for (const m of moments) {
    const [key, loud] = saved.sounds?.[m.id] ?? [];
    if (key === '' || SOUNDS.has(key)) [m.pick.value, m.loud.value] = [key, loud];
    ready(m.pick.value);
  }
} catch {
  // Storage blocked, or damaged: the page's own choices.
}
look.player = $('player').value;
setVolume();
document.addEventListener('change', () => {
  try {
    localStorage.setItem(CHOICES, JSON.stringify({ ...Object.fromEntries(kept.map((c) => [c.id, c.value])), sounds: Object.fromEntries(moments.map((m) => [m.id, [m.pick.value, m.loud.value]])) }));
  } catch {
    // Not kept, then.
  }
});
begin();
draw();
if (innerWidth < 640) $('phone').click();
let before = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - before) / 1000);
  // The rings have connected: the white ring stays a moment, then the log starts as the planet appears in it.
  if (stage === 'welcome' && isRings() && rings.since >= HOLD) {
    stage = 'log';
    playing = true;
    t = 0;
    draw();
  }
  if (playing && stage === 'linking') {
    linked += (now - before) / 1000;
    if (linked >= connectTime()) {
      stage = 'log';
      t = 0;
    }
    draw();
  } else if (playing) {
    const from = t;
    t = Math.min(end(), t + (now - before) / 1000);
    for (const c of cues()) if ((c.at > from || (from === 0 && c.at === 0)) && c.at <= t) sound(c.id);
    if (t >= end()) playing = false;
    draw();
  }
  before = now;
  drawWelcome(now, dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
