// The welcome screen with two rings. It uses nothing from the game: the few numbers it shares are copies.
const $ = (id) => document.getElementById(id);

/** The planet's radius in far orbit, as a share of the screen's shorter side (CONFIG.globe: radius x far.scale). */
const PLANET = 0.42 * 0.5;
/** Screen points per pixel of the drawing. */
const PIXEL = 2;
/** The planet's day in seconds (CONFIG.day.length). */
const DAY = 300;
/** After the button: merging (seconds; first time, returning), then the white ring by itself, then the planet appearing in it. */
const MERGE = { new: 1.8, back: 0.5 };
const HOLD = 0.8;
const APPEAR = 1.2;

const steady = (n) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};
const between = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
/** From orange to white. */
const colour = (t, dim = 1) => `rgb(${[[255, 255], [150, 255], [50, 255]].map(([a, b]) => Math.round(between(a, b, t) * dim)).join(' ')})`;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const scope = $('scope');
const g = scope.getContext('2d');
const layer = document.createElement('canvas');
const l = layer.getContext('2d');

/** One ring: ragged dots, then a clean wave with `peaks` peaks all the way round. */
function ring(cx, cy, r, s, clean, seed) {
  const steps = Math.ceil(r * 7);
  const tick = Math.floor(s * 24);
  for (let n = 0; n < steps; n++) {
    const a = (n / steps) * Math.PI * 2;
    const loud = 0.3 + 0.7 * steady(Math.floor(n / 14) + tick * 13 + seed);
    const wild = (steady(Math.floor(n / 3) * 3 + tick * 977 + seed) * 2 - 1) * 0.2 * loud * Number($('jitter').value) * (1 - clean);
    const at = r * (1 + wild + Math.sin(a * Number($('peaks').value) + s * 2) * Number($('height').value) * (0.35 + 0.65 * clean));
    for (const thick of [0, 1]) l.fillRect(Math.round(cx + Math.cos(a) * (at + thick)), Math.round(cy + Math.sin(a) * (at + thick)), 1, 1);
  }
}

/** `seen`: how much of the ring shows. `m`: how far the two have merged (0 to 1). */
function drawRings(s, m, R, seen) {
  const back = $('player').value === 'back';
  const r = R / PIXEL;
  const W = Math.ceil(r * 5) * 2;
  const H = Math.ceil(r * 1.5) * 2;
  if (scope.width !== W || scope.height !== H) {
    for (const c of [scope, layer]) Object.assign(c, { width: W, height: H });
    Object.assign(scope.style, { width: `${W * PIXEL}px`, height: `${H * PIXEL}px` });
  }
  const clean = back ? between(0.6, 1, m) : m;
  const white = smooth(Math.max(0, (m - 0.55) / 0.45));
  const apart = r * Number($('apart').value) * (1 - m);
  g.clearRect(0, 0, W, H);
  l.clearRect(0, 0, W, H);
  l.fillStyle = colour(white);
  ring(W / 2 - apart, H / 2, r, s, clean, 0);
  ring(W / 2 + apart, H / 2, r, s, clean, 5000 * (1 - m > 0.001));
  scope.style.opacity = seen;
  // The glitch comes in short bursts: bands of the picture slip sideways, leaving a darker copy behind.
  const tick = Math.floor(s * 14);
  const strength = calm.matches ? 0 : Number($('glitch').value) * (1 - m) * (back ? 0.5 : 1);
  const burst = steady(tick * 3 + 7) < 0.35 * Math.min(1.5, strength) || (m > 0.05 && m < 0.7 && strength > 0);
  if (!burst) {
    g.drawImage(layer, 0, 0);
    return;
  }
  for (let y = 0, n = 0; y < H; n++) {
    const tall = 2 + Math.floor(steady(n * 5 + tick * 31) * 12);
    const slips = steady(n * 11 + tick * 17) < 0.35;
    const by = slips ? Math.round((steady(n * 7 + tick * 19) * 2 - 1) * r * 0.28 * Math.max(0.4, strength)) : 0;
    if (slips) {
      g.globalAlpha = 0.35;
      g.drawImage(layer, 0, y, W, tall, -by, y, W, tall);
      g.globalAlpha = 1;
    }
    g.drawImage(layer, 0, y, W, tall, by, y, W, tall);
    y += tall;
  }
}

/** Clears the rings behind a clock, so its words stay readable. */
function clearBehind(e, x, y) {
  const w = e.offsetWidth / PIXEL + 6;
  const h = e.offsetHeight / PIXEL + 2;
  g.clearRect(Math.round(scope.width / 2 + x / PIXEL - w / 2), Math.round(scope.height / 2 + y / PIXEL - h / 2), Math.round(w), Math.round(h));
}

let started = null; // when the button was pressed (ms), or null while waiting
let byHand = false;
function frame(now) {
  requestAnimationFrame(frame);
  const s = now / 1000;
  const screen = $('screen');
  const w = screen.clientWidth;
  const h = screen.clientHeight;
  const R = Math.min(w, h) * PLANET;
  const back = $('player').value === 'back';
  const merge = MERGE[$('player').value];
  const since = started === null ? 0 : (now - started) / 1000;
  const p = byHand ? Number($('by').value) : Math.min(1, since / merge);
  if (!byHand) $('by').value = p;
  const m = smooth(p);
  const appear = byHand ? 0 : Math.min(1, Math.max(0, (since - merge - HOLD) / APPEAR));

  Object.assign($('planet').style, { width: `${R * 2}px`, height: `${R * 2}px`, opacity: appear });
  drawRings(s, m, R, 1 - appear);

  // The three clocks: where they wait, and stacked in the middle once merged.
  const row = $('spin').offsetHeight + 2;
  const loops = $('times').value === 'loops';
  const out = R * Number($('apart').value);
  const spots = { station: loops ? [-out, 0] : [0, -row], spin: loops ? [0, R + row * 0.7] : [0, 0], local: loops ? [out, 0] : [0, row] };
  const merged = { station: [0, -row], spin: [0, 0], local: [0, row] };
  for (const [id, [x, y]] of Object.entries(spots)) {
    const at = [between(x, merged[id][0], m), between(y, merged[id][1], m)];
    clearBehind($(id), ...at);
    Object.assign($(id).style, { left: `${w / 2 + at[0]}px`, top: `${h / 2 + at[1]}px`, opacity: 1 - appear });
  }
  $('station').lastElementChild.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  $('local').lastElementChild.textContent = (((0.314 + s / DAY) % 1) * 100).toFixed(1);

  // The words above and below keep clear of the ring's jitter.
  const gap = R * 1.12 + (h < 450 ? 4 : 20);
  $('hail').style.bottom = `${h / 2 + gap}px`;
  $('foot').style.top = `${h / 2 + gap + (loops ? row * (h < 450 ? 0.9 : 1.1) * (1 - m) : 0)}px`;
  $('hail').style.opacity = $('foot').style.opacity = 1 - appear;
  const text = `Ansible signal: ${back || p >= 1 ? 'locked' : p > 0 ? `locking ${Math.floor(p * 100)}%` : 'weak'}`;
  if ($('signal').textContent !== text) $('signal').textContent = text;
  const button = p >= 1 ? 'Connected' : p > 0 ? 'Connecting' : 'Establish connection';
  if ($('connect').textContent !== button) $('connect').textContent = button;
  $('connect').disabled = p > 0;
}

// ---------- The controls (kept in this browser, so a reload doesn't lose them) ----------

const KEPT = 'plasmodia.preview.welcomeRings';
const controls = ['size', 'player', 'times', 'apart', 'jitter', 'glitch', 'peaks', 'height'].map($);
function restart() {
  started = null;
  byHand = false;
}
function changed() {
  $('screen').className = `screen ${$('size').value}`;
  for (const c of controls) if (c.type === 'range') c.nextElementSibling.textContent = c.value;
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
    if (c.id === 'player') restart();
    changed();
    try {
      localStorage.setItem(KEPT, JSON.stringify(Object.fromEntries(controls.map((x) => [x.id, x.value]))));
    } catch {
      // Not kept, then.
    }
  });
}
changed();
$('connect').onclick = () => {
  byHand = false;
  started = performance.now();
};
$('again').onclick = restart;
$('by').oninput = () => {
  started = null;
  byHand = true;
};
$('leave').onclick = () => {
  $('size').value = innerWidth < 640 ? 'phone' : '';
  $('size').dispatchEvent(new Event('input'));
};
$('copy').onclick = async () => {
  const text = `Welcome screen (previews/welcome-rings): two rings, times ${$('times').selectedOptions[0].text}, ${['apart', 'jitter', 'glitch', 'peaks', 'height'].map((id) => `${id} ${$(id).value}`).join(', ')}. Looked at last: ${$('size').selectedOptions[0].text}, ${$('player').selectedOptions[0].text}.`;
  try {
    await navigator.clipboard.writeText(text);
    $('copy').textContent = 'Copied!';
  } catch {
    $('copy').textContent = text;
  }
  setTimeout(() => ($('copy').textContent = 'Copy my choice for Claude'), 2500);
};
requestAnimationFrame(frame);
