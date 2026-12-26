// The startup log, second by second. Everything on screen follows from the time alone, so the slider can
// stop anywhere. It uses nothing from the game: the words, times and noise are copies of the game's.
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

$('play').onclick = () => {
  playing = !playing;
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
  const text = `Startup log (previews/boot-console): extra pause ${hold()} s, decode ${$('digit').value} s per digit.`;
  try {
    await navigator.clipboard.writeText(text);
    $('copy').textContent = 'Copied!';
  } catch {
    $('copy').textContent = text;
  }
  setTimeout(() => ($('copy').textContent = 'Copy my choice for Claude'), 2500);
};
let before = performance.now();
function frame(now) {
  if (playing) {
    t = Math.min(end(), t + (now - before) / 1000);
    if (t >= end()) playing = false;
    draw();
  }
  before = now;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
