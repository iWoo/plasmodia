// The welcome screen's own page: the search for a signal (signals.js), then the two rings (rings.js), with sliders for their look.
import { APPEAR, HOLD, KEPT, between, createRings, keptLook, smooth } from './rings.js';
import { LOOKS, createSearch } from './signals.js';
import { ENDINGS, prepare } from './endings.js';
import { createStarChoices } from './starChoices.js';
import { allTunings, createTuning, tuningOf } from './tuning.js';
import { choices, ctx, play, ready, setModem, wake } from './sounds.js';

const $ = (id) => document.getElementById(id);
/** The planet's size when an expedition is under way, against far orbit (1 / CONFIG.globe.far.scale). */
const CLOSER = 2;

/** The sounds: moment -> [sound, volume]. The last three are the game's. */
const MOMENTS = { false: ['beep:3', 0.6], found: ['whirr:3', 0.6], press: ['chip:4', 0.7], white: ['beep:0', 0.4], link: ['click:2', 0.5] };
for (const id of Object.keys(MOMENTS)) {
  choices($(`s-${id}`));
  $(`s-${id}`).value = MOMENTS[id][0];
}
const sound = (what) => {
  if (what === 'continue') return go('notice');
  // (An update's screen only has the modem.)
  if (isUpdate()) return;
  // (Nothing there: the wrong signal's sound, softer.)
  const id = what === 'empty' ? 'false' : what;
  if (MOMENTS[id]) play($(`s-${id}`).value, MOMENTS[id][1] * (what === 'empty' ? 0.4 : 1));
};

for (const [id, { name }] of Object.entries(ENDINGS)) $('modemEnd').append(new Option(name, id));

/** Only for "connection lost" and "out of sync". */
const LOST = ['dark', 'tear', 'pulse', 'glow', 'countdown', 'why', 'warn', 'dark2', 'low', 'high', 'drift'];
const controls = ['view', ...LOST, 'search', 'count', 'stands', 'back', 'modem', 'modemStart', 'modemEnd', 'modemLoud', ...Object.keys(MOMENTS).map((id) => `s-${id}`), 'size', 'player', 'times', 'then', 'apart', 'jitter', 'glitch', 'peaks', 'height', 'fit', 'glide', 'snap'].map($);
const set = { ...keptLook(), player: 'new' };
try {
  set.view = JSON.parse(localStorage.getItem(KEPT) ?? '{}')?.view;
} catch {
  // The welcome screen, then.
}
const rings = createRings($('screen'), set, sound);
const search = createSearch($('screen'), rings, set, () => stars.signals, sound);
const stars = createStarChoices({ rings, box: $('starChoices'), show: $('show'), all: $('all'), screen: $('screen'), replay: () => restart() });

let before = performance.now();
let frozen = false;
let hearing = null; // playing only a part of the modem: { t, from, to, seconds }, and `original` for an ending without its tuning
let ending = null; // the ending's notes, once they're made
let making = 0;
/** Gets the chosen ending ready. The old one stays until then, so dragging a slider doesn't leave a gap. */
async function makeEnding(original = false) {
  const mine = ++making;
  await new Promise((r) => setTimeout(r, 60));
  if (mine !== making) return;
  const next = await prepare(set.modemEnd, original ? {} : tuningOf(set.modemEnd));
  if (mine === making) ending = next;
}
/** The game behind "connection lost": one picture, with the glitch the planet loads in with (src/engine/glitch.ts), 24 times a second. */
const picture = new Image();
picture.src = './behind.webp';
let torn = -1;
function behind(now) {
  const tear = set.view === 'lost' && (phase === 'warning' || phase === 'screen') ? set.tear : 0;
  const c = $('behind');
  const step = Math.floor((now / 1000) * 24);
  if (!isUpdate() || step === torn || !picture.complete || !picture.naturalWidth) return;
  torn = step;
  const [w, h] = [c.clientWidth, c.clientHeight];
  if (c.width !== w || c.height !== h) Object.assign(c, { width: w, height: h });
  const g = c.getContext('2d');
  const k = Math.max(w / picture.naturalWidth, h / picture.naturalHeight);
  g.globalAlpha = 1;
  g.drawImage(picture, (w - picture.naturalWidth * k) / 2, (h - picture.naturalHeight * k) / 2, picture.naturalWidth * k, picture.naturalHeight * k);
  const strength = tear;
  if (strength <= 0.01) return;
  let s = (Math.imul(step, 2654435761) ^ 0x9e3779b9) >>> 0;
  const rand = () => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296;
  for (let i = Math.round(10 * strength * (0.5 + rand() * 0.5)); i > 0; i--) {
    const tall = Math.max(1, Math.round(h * (0.004 + rand() * 0.05)));
    const y = Math.floor(rand() * (h - tall));
    const by = Math.round((rand() * 2 - 1) * 0.06 * w * strength);
    if (!by) continue;
    g.drawImage(c, 0, y, w, tall, by, y, w, tall);
    g.drawImage(c, 0, y, w, tall, by - Math.sign(by) * w, y, w, tall);
  }
  g.globalCompositeOperation = 'screen';
  for (let i = Math.round(4 * strength * rand()); i > 0; i--) {
    const tall = Math.max(1, Math.round(h * (0.003 + rand() * 0.03)));
    const y = Math.floor(rand() * (h - tall));
    g.globalAlpha = 0.15 + 0.25 * strength * rand();
    g.fillStyle = rand() < 0.5 ? '#00e5ff' : '#ff2bd6';
    g.fillRect(0, y, w, tall);
  }
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  for (let i = Math.round(8 * strength * rand()); i > 0; i--) {
    const [bw, bh] = [Math.max(2, Math.round(w * (0.01 + rand() * 0.06))), Math.max(2, Math.round(h * (0.005 + rand() * 0.03)))];
    const [sx, sy, dx, dy] = [w - bw, h - bh, w - bw, h - bh].map((v) => Math.floor(rand() * v));
    g.drawImage(c, sx, sy, bw, bh, dx, dy, bw, bh);
  }
}
// ---------- An update, as it goes in the game: its notice, the screen, then the notice after restarting ----------
const isUpdate = () => set.view === 'lost' || set.view === 'desync';
let phase = '';
let phaseFor = 0; // seconds
function go(to) {
  phase = to;
  phaseFor = 0;
  rings.reset();
  $('warning').hidden = to !== 'warning';
  $('offer').hidden = to !== 'notice';
  $('synced').hidden = to !== 'after';
  rings.root.style.visibility = isUpdate() && to !== 'screen' ? 'hidden' : '';
}
$('offer').onclick = () => go('screen');
function stepUpdate(dt) {
  phaseFor += dt;
  if (phase === 'warning' && phaseFor >= set.warn) go('screen');
  else if (phase === 'screen' && (rings.since > 1 || (set.view === 'lost' && phaseFor > set.countdown + 1))) go('after');
}
function frame(now) {
  behind(now);
  const dt = Math.min(0.1, (now - before) / 1000);
  before = now;
  if (!isUpdate()) stars.step(now, rings.since, Math.min($('screen').clientWidth, $('screen').clientHeight) < 500);
  if (isUpdate()) stepUpdate(dt);
  rings.step(now, dt);
  if (stars.big) search.step(now, dt);
  $('blocked').style.visibility = ctx.state === 'running' ? 'hidden' : 'visible'; // (Keeps its place: the page mustn't move under a finger.)
  if (hearing && (hearing.t += dt / hearing.seconds) > 1) {
    const again = hearing.end && $('repeat').checked;
    if (!again && hearing.original) void makeEnding();
    hearing = again ? { ...hearing, t: -0.1 } : null;
  }
  const heard = set.modem !== 'none' && (isUpdate() ? phase === 'screen' && rings.since < 0.3 : rings.held);
  const at = hearing ? between(hearing.from, hearing.to, Math.max(0, hearing.t)) : Math.max(0, 1 - Math.abs(1 - rings.aligned));
  setModem(at, (hearing && hearing.t >= 0) || heard ? set.modemLoud * 0.4 : 0, set.modem === 'far' ? 'far' : 'near', set.modemStart, ending);
  const past = rings.since - HOLD;
  const glide = set.then === 'glide' ? smooth(Math.min(1, Math.max(0, (past - APPEAR) / set.glide))) : 0;
  const size = `${rings.radius() * 2 * between(1, CLOSER, glide)}px`;
  Object.assign($('planet').style, { width: size, height: size, opacity: Math.min(1, Math.max(0, past / APPEAR)) });
  if (!frozen) $('by').value = rings.aligned;
  requestAnimationFrame(frame);
}

// ---------- The controls (kept in this browser, so a reload doesn't lose them, and the startup log's page uses them) ----------

function restart() {
  frozen = false;
  rings.reset();
  if (isUpdate()) {
    search.stop();
    go(set.view === 'lost' ? 'warning' : 'notice');
  }
  else {
    stars.restart();
    search.start();
  }
}
function changed() {
  $('screen').className = `screen ${$('size').value}`;
  document.body.classList.toggle('lost', $('view').value !== 'welcome');
  document.body.classList.toggle('choice', $('view').value === 'desync');
  for (const c of controls) {
    if (c.type === 'range') c.nextElementSibling.textContent = c.value;
    set[c.id] = c.type === 'range' ? Number(c.value) : c.value;
  }
  // (The same hold as a returning player's.)
  if (isUpdate()) set.player = 'back';
  for (const [name, value] of Object.entries({ '--dark': set.view === 'desync' ? set.dark2 : set.dark, '--pulse': `${set.pulse}s`, '--glow': set.glow })) $('screen').style.setProperty(name, value);
}
let kept = {};
try {
  kept = JSON.parse(localStorage.getItem(KEPT) ?? '{}') ?? {};
} catch {
  // Storage blocked, or damaged: the page's own settings.
}
if (innerWidth < 640) $('size').value = 'phone';
for (const c of controls) {
  if (typeof kept[c.id] === 'string') c.value = kept[c.id];
  if (c.value === '' && c.id !== 'size' && c.id !== 'why') c.selectedIndex = 0;
  c.addEventListener('input', () => {
    changed();
    if (['search', 'count', 'stands', 'back', 'player', 'size', 'apart', 'countdown'].includes(c.id)) restart();
    try {
      localStorage.setItem(KEPT, JSON.stringify(Object.fromEntries(controls.map((x) => [x.id, x.value]))));
    } catch {
      // Not kept, then.
    }
    // (The other screen has other words: made afresh.)
    if (c.id === 'view') location.reload();
  });
}
changed();
for (const id of Object.keys(MOMENTS)) {
  const pick = $(`s-${id}`);
  ready(pick.value);
  pick.addEventListener('input', () => {
    ready(pick.value);
    setTimeout(() => sound(id), 150);
  });
}
restart();
// (Dragging or holding again lets go of a frozen picture.)
rings.root.addEventListener('pointerdown', () => (frozen = false));
rings.button.addEventListener('keydown', () => (frozen = false));
$('again').onclick = restart;
// Only a part of the modem, without the rings, as if they came slowly towards each other: the start, on into the
// answer tone; or the end, from the two machines talking.
$('hearStart').onclick = () => {
  void wake();
  hearing = { t: 0, from: 0, to: 0.26, seconds: 3.6 };
};
async function hearEnd(original = false) {
  void wake();
  await makeEnding(original);
  hearing = { t: 0, from: 0.55, to: 0.95, seconds: 4.5, end: true, original };
}
$('hearEnd').onclick = () => hearEnd();
const tuning = createTuning(() => set.modemEnd, hearEnd, () => void makeEnding());
$('modemEnd').addEventListener('input', () => {
  tuning.show();
  void hearEnd();
});
$('repeat').onchange = () => !$('repeat').checked || hearing || void hearEnd();
tuning.show();
void makeEnding();
$('by').oninput = () => {
  frozen = true;
  search.stop();
  rings.freeze(Number($('by').value));
};
$('leave').onclick = () => {
  $('size').value = innerWidth < 640 ? 'phone' : '';
  $('size').dispatchEvent(new Event('input'));
};
$('copy').onclick = async () => {
  const picks = Object.keys(MOMENTS).map((id) => `${id}: ${$(`s-${id}`).selectedOptions[0].text}${$(`s-${id}`).value && ` [${$(`s-${id}`).value}]`}`).join('; ');
  const opening = LOOKS[set.search] ? `search ${$('search').selectedOptions[0].text}, ${set.count} signals, stands out ${set.stands}, returning player: ${$('back').selectedOptions[0].text}` : 'no search';
  const ringsAre = ['apart', 'jitter', 'peaks', 'height', 'fit'].map((id) => `${id} ${$(id).value}`).join(', ');
  const text = set.view === 'desync' ? `Out of sync (previews/welcome-rings): dark layer ${set.dark2}, signal ${set.low} to ${set.high}, drifts every ${set.drift} s, orange pulse ${set.pulse} s, orange ${set.glow}, modem volume ${set.modemLoud}. Rings (shared with the welcome screen): ${ringsAre}. Looked at last: ${$('size').selectedOptions[0].text}.` : set.view === 'lost' ? `Connection lost (previews/welcome-rings): warning ${set.warn} s, modem volume ${set.modemLoud}, dark layer ${set.dark}, screen glitch ${set.tear}, orange pulse ${set.pulse} s, orange ${set.glow}, countdown ${set.countdown} s, reason "${set.why}". Rings (shared with the welcome screen): ${ringsAre}. Looked at last: ${$('size').selectedOptions[0].text}.` : `Welcome screen (previews/welcome-rings): ${opening}. While aligning: ${$('modem').selectedOptions[0].text}, starts with ${$('modemStart').selectedOptions[0].text} [${set.modemStart}], then ${$('modemEnd').selectedOptions[0].text} [${set.modemEnd}]${allTunings().length ? ` (tuned: ${allTunings().join('; ')})` : ''}, volume ${set.modemLoud}. Sounds: ${picks}. Two rings, times ${$('times').selectedOptions[0].text}, ${['apart', 'jitter', 'glitch', 'peaks', 'height', 'fit', 'glide', 'snap'].map((id) => `${id} ${$(id).value}`).join(', ')}. Looked at last: ${$('size').selectedOptions[0].text}, ${$('player').selectedOptions[0].text}.`;
  try {
    await navigator.clipboard.writeText(text);
    $('copy').textContent = 'Copied!';
  } catch {
    $('copy').textContent = text;
  }
  setTimeout(() => ($('copy').textContent = 'Copy my choice for Claude'), 2500);
};
requestAnimationFrame(frame);
