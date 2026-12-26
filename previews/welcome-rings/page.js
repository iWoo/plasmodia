// The two-ring welcome screen's own page: sliders for its look (rings.js draws it).
import { APPEAR, HOLD, KEPT, between, calm, createRings, keptLook, smooth } from './rings.js';

const $ = (id) => document.getElementById(id);
/** The planet's size when an expedition is under way, against far orbit (1 / CONFIG.globe.far.scale). */
const CLOSER = 2;

const controls = ['size', 'player', 'times', 'then', 'apart', 'jitter', 'glitch', 'peaks', 'height', 'fit', 'glide', 'snap'].map($);
const set = { ...keptLook(), player: 'new' };
const rings = createRings($('screen'), set);

let before = performance.now();
let frozen = false;
function frame(now) {
  const dt = Math.min(0.1, (now - before) / 1000);
  before = now;
  rings.step(now, dt);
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
}
function changed() {
  $('screen').className = `screen ${$('size').value}`;
  for (const c of controls) {
    if (c.type === 'range') c.nextElementSibling.textContent = c.value;
    set[c.id] = c.type === 'range' ? Number(c.value) : c.value;
  }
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
  if (c.value === '' && c.id !== 'size') c.selectedIndex = 0;
  c.addEventListener('input', () => {
    if (['player', 'size', 'apart'].includes(c.id)) restart();
    changed();
    try {
      localStorage.setItem(KEPT, JSON.stringify(Object.fromEntries(controls.map((x) => [x.id, x.value]))));
    } catch {
      // Not kept, then.
    }
  });
}
changed();
$('still').hidden = !calm.matches;
// (Dragging or holding again lets go of a frozen picture.)
rings.root.addEventListener('pointerdown', () => (frozen = false));
rings.button.addEventListener('keydown', () => (frozen = false));
$('again').onclick = restart;
$('by').oninput = () => {
  frozen = true;
  rings.freeze(Number($('by').value));
};
$('leave').onclick = () => {
  $('size').value = innerWidth < 640 ? 'phone' : '';
  $('size').dispatchEvent(new Event('input'));
};
$('copy').onclick = async () => {
  const text = `Welcome screen (previews/welcome-rings): two rings, times ${$('times').selectedOptions[0].text}, ${['apart', 'jitter', 'glitch', 'peaks', 'height', 'fit', 'glide', 'snap'].map((id) => `${id} ${$(id).value}`).join(', ')}. Looked at last: ${$('size').selectedOptions[0].text}, ${$('player').selectedOptions[0].text}.`;
  try {
    await navigator.clipboard.writeText(text);
    $('copy').textContent = 'Copied!';
  } catch {
    $('copy').textContent = text;
  }
  setTimeout(() => ($('copy').textContent = 'Copy my choice for Claude'), 2500);
};
requestAnimationFrame(frame);
