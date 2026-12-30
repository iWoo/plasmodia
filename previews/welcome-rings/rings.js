// The two-ring welcome screen, shared by its own page and the startup log's. It uses nothing from the game: the few
// numbers they share are copies.

/** The planet's radius in far orbit, as a share of the screen's shorter side (CONFIG.globe: radius x far.scale). */
export const PLANET = 0.42 * 0.5;
/** After connecting: the white ring by itself, then fading as the planet appears in it (seconds). */
export const HOLD = 0.8;
export const APPEAR = 1.2;
/** The chosen look. The welcome-rings page's sliders change it, and are kept in this browser under this name. */
export const LOOK = { times: 'middle', apart: 0.9, jitter: 2, glitch: 0, peaks: 24, height: 0.04, fit: 0, snap: 6, glide: 4, then: 'stay' };
export const KEPT = 'plasmodia.preview.welcomeRings';

/** Screen points per pixel of the drawing. */
const PIXEL = 2;
/** The planet's day in seconds (CONFIG.day.length). */
const DAY = 300;
/** Holding the button brings the rings together in this long (seconds; first time, returning). */
const MERGE = { new: 1.8, back: 0.8 };
/** How far apart the rings wait, as a share of the whole way. (A returning player's started partly aligned, at 0.4, until it was tried on a phone.) */
const WAITS = { new: 1, back: 1 };
/** Letting go while they're white: how long the snap takes. */
const SNAP = 0.12;
/** Let go early: the rings drift apart this many times faster than the button brings them together. */
const REVERT = 1.5;
/** After the search (signals.js): one signal opening into the two rings (seconds). */
const OPEN = 0.9;

/** What a word shows while it comes clear, letter by letter. */
const NOISE = '#%&*+=/<>?0123456789';
const steady = (n) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};
export const between = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => t * t * (3 - 2 * t);
/** From orange (far apart) to cyan (close). White is only for close enough to let go. */
const colour = (t) => `rgb(${[[255, 95], [150, 244], [50, 255]].map(([a, b]) => Math.round(between(a, b, t))).join(' ')})`;

/** The look as kept in this browser, over the chosen one. */
export function keptLook() {
  let kept = {};
  try {
    kept = JSON.parse(localStorage.getItem(KEPT) ?? '{}') ?? {};
  } catch {
    // Storage blocked, or damaged: the chosen look.
  }
  return Object.fromEntries(Object.entries(LOOK).map(([k, v]) => [k, typeof v === 'number' ? (Number.isFinite(parseFloat(kept[k])) ? Number(kept[k]) : v) : (kept[k] ?? v)]));
}

/**
 * Puts the welcome screen over `screen`. `set`: the look (see LOOK) and `player` ('new' or 'back'), read every frame,
 * so it can be changed at any time. `on(what)` hears what happens: 'press' (picked up, or the button held), 'white'
 * (close enough to let go), 'apart' (let go too early) and 'link' (connected).
 * With set.view 'lost', it's the "connection lost" screen of an urgent update instead: the same rings, over the game.
 * With 'desync', that of an update that can wait: the rings waver, nearly in line, and there's a button to go on ('continue').
 */
export function createRings(screen, set, on = () => {}) {
  const root = document.createElement('div');
  const choice = set.view === 'desync';
  const lost = set.view === 'lost' || choice;
  root.className = `rings${lost ? ' lost' : ''}${choice ? ' choice' : ''}`;
  root.innerHTML = `<canvas></canvas>
    <div class="rings-hail"><div><span>Restoration Program</span></div>${choice ? '<div>Ansible desynchronization detected.</div><div>Not critical. You may continue or reload.</div>' : lost ? '<div>Ansible connection has been lost</div><div>Progress saved. Recovery probability: <em class="chance"></em></div>' : '<div>Recovery Orbiter now holding</div><div>geostationary around <em>Plasmodia</em></div>'}</div>
    <div class="rings-time">Station time<b></b></div><div class="rings-time">Spin<b>${DAY / 60}h day cycle</b></div><div class="rings-time">Local time<b></b></div>
    <div class="rings-foot"><div class="rings-signal"></div><div class="rings-press"><button type="button"></button><label aria-hidden="true"><input type="checkbox" switch tabindex="-1" /></label>${choice ? '<button type="button" class="go-on">Continue</button>' : ''}</div></div>`;
  screen.append(root);
  const find = (what) => root.querySelector(what);
  const scope = find('canvas');
  const hail = find('.rings-hail');
  const foot = find('.rings-foot');
  const signal = find('.rings-signal');
  const button = find('button');
  const pad = find('label');
  const [station, spin, local] = root.querySelectorAll('.rings-time');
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
      const wild = (steady(Math.floor(n / 3) * 3 + tick * 977 + seed) * 2 - 1) * 0.2 * loud * set.jitter * (1 - clean);
      const at = r * (1 + wild + Math.sin(a * set.peaks + s * 2) * set.height * (0.35 + 0.65 * clean));
      for (const thick of [0, 1]) l.fillRect(Math.round(cx + Math.cos(a) * (at + thick)), Math.round(cy + Math.sin(a) * (at + thick)), 1, 1);
    }
  }

  /** `d`: how far each ring is from the middle, in screen points (below 0: past each other). `m`: how well they're aligned (0 to 1). `seen`: how much of them shows. */
  function drawRings(s, d, m, white, R, seen, open) {
    // (The peaks' outer edge, two pixels thick, lies on the planet's edge.)
    const r = (Math.max(8, (R + set.fit) / PIXEL - 2) / (1 + set.height)) * between(0.15, 1, open);
    const W = Math.ceil((R / PIXEL) * 5.2) * 2;
    const H = Math.ceil((R / PIXEL) * 1.6) * 2;
    if (scope.width !== W || scope.height !== H) {
      for (const c of [scope, layer]) Object.assign(c, { width: W, height: H });
      Object.assign(scope.style, { width: `${W * PIXEL}px`, height: `${H * PIXEL}px` });
    }
    const clean = smooth(m);
    g.clearRect(0, 0, W, H);
    l.clearRect(0, 0, W, H);
    l.fillStyle = white ? '#ffffff' : colour(m);
    ring(W / 2 - d / PIXEL, H / 2, r, s, clean, 0);
    ring(W / 2 + d / PIXEL, H / 2, r, s, clean, m < 1 ? 5000 : 0);
    scope.style.opacity = seen;
    // The glitch: now and then the picture tears for a moment. Wide bands slip sideways and stay there, leaving a darker copy behind.
    const strength = set.glitch * (1 - m);
    const beat = Math.floor(s / 0.22);
    if (steady(beat * 3 + 7) >= 0.3 * Math.min(1.6, strength)) {
      g.drawImage(layer, 0, 0);
      return;
    }
    for (let y = 0, n = 0; y < H; n++) {
      const tall = 5 + Math.floor(steady(n * 5 + beat * 31) * 14);
      const by = steady(n * 11 + beat * 17) < 0.5 ? Math.round((steady(n * 7 + beat * 19) * 2 - 1) * r * 0.5 * Math.min(1.5, strength + 0.3)) : 0;
      if (by) {
        g.globalAlpha = 0.4;
        g.drawImage(layer, 0, y, W, tall, -by, y, W, tall);
        g.globalAlpha = 1;
      }
      g.drawImage(layer, 0, y, W, tall, by, y, W, tall);
      y += tall;
    }
  }

  /** Clears the rings behind a clock, so its words stay readable. */
  function clearBehind(e, x, y) {
    const w = e.offsetWidth / PIXEL + (root.classList.contains('small') ? 2 : 6);
    const h = e.offsetHeight / PIXEL + 2;
    g.clearRect(Math.round(scope.width / 2 + x / PIXEL - w / 2), Math.round(scope.height / 2 + y / PIXEL - h / 2), Math.round(w), Math.round(h));
  }

  let d = null; // how far each ring is from the middle, in points (below 0: they've passed each other)
  let holding = false; // the button, or its key, is held
  let drag = null; // a drag: { id, x, side, from }: which ring it has hold of (-1 left, 1 right)
  let since = -1; // seconds since the rings connected (-1: not yet)
  let snapFrom = 0;
  let searching = false; // the search for a signal is in front: only the words above show
  let opening = -1; // seconds since the found signal began to open into the rings (-1: it isn't)
  let frozen = null; // held still at this alignment, to look at it (0 to 2; 1: aligned)
  let buzzed = false;
  let wasNear = false;
  const radius = () => Math.min(root.clientWidth, root.clientHeight) * PLANET;
  const apart = () => radius() * set.apart;
  const rest = () => apart() * WAITS[set.player];
  const near = () => since < 0 && opening < 0 && d !== null && Math.abs(d) <= set.snap;
  /** A short buzz. Browsers allow it once a finger has been lifted; iPhones don't have it at all (there, the switch under the button may tick instead). */
  function buzz() {
    if (!buzzed) buzzed = navigator.vibrate?.([18, 40, 30]) ?? false;
  }
  let shown = 0; // seconds since it opened (connection lost: the countdown)
  let waver = 0.75; // (Out of sync: how well the rings line up while nothing is held, where that's heading, and until when.)
  let toward = 0.75;
  let turnAt = 0;
  let held = 0; // how far the button has got (0 to 1)
  if (choice) find('.go-on').onclick = () => on('continue');
  function reset() {
    shown = turnAt = held = 0;
    d = drag = frozen = null;
    since = opening = -1;
    holding = buzzed = wasNear = false;
    root.classList.remove('dragging');
  }

  /** Draws it, `dt` seconds after the last time. */
  function step(now, dt) {
    const s = now / 1000;
    const w = root.clientWidth;
    const h = root.clientHeight;
    if (!w) return;
    root.classList.toggle('small', Math.min(w, h) < 500);
    root.classList.toggle('short', h < 450);
    const R = radius();
    const whole = apart();
    if (opening >= 0 && (opening += dt) >= OPEN) opening = -1;
    const open = opening < 0 ? 1 : smooth(opening / OPEN);
    if (frozen !== null) d = whole * (1 - frozen);
    else if (choice && since < 0) {
      if (shown >= turnAt) {
        const [low, high] = [Math.min(set.low, set.high), Math.max(set.low, set.high)];
        toward = low + Math.random() * (high - low);
        turnAt = shown + set.drift * (0.5 + Math.random());
      }
      waver += (toward - waver) * Math.min(1, dt * 3);
      held = Math.min(1, Math.max(0, held + (holding ? 1 : -1.2) * (dt / MERGE.back)));
      d = whole * (1 - waver) * (1 - held);
      if (held >= 1) letGo();
    } else if (since >= 0) {
      since += dt;
      d = snapFrom * Math.max(0, 1 - since / SNAP);
    } else if (opening >= 0) d = rest() * open;
    else {
      d ??= rest();
      const move = (rest() / MERGE[set.player]) * dt;
      if (holding) d = Math.sign(d) * Math.max(0, Math.abs(d) - move);
      // (Connection lost: no need to let go.)
      if (lost && holding && d === 0) letGo();
      // (Let go: back to where they waited, on whichever side they are. The two look the same.)
      else if (!drag) {
        const side = d < 0 ? -1 : 1;
        d = side * (Math.abs(d) < rest() ? Math.min(rest(), Math.abs(d) + move * REVERT) : Math.max(rest(), Math.abs(d) - move * REVERT));
      }
    }
    const m = opening >= 0 ? 0 : Math.max(0, 1 - Math.abs(d) / whole);
    if (near() && !wasNear && (holding || drag)) {
      navigator.vibrate?.(8);
      on('white');
    }
    wasNear = near();
    const seen = 1 - Math.min(1, Math.max(0, (since - HOLD) / APPEAR));
    root.classList.toggle('connected', since >= 0);
    root.classList.toggle('searching', searching);
    if (!searching) drawRings(s, d, m, near() || since >= 0, R, seen, open);

    // The three clocks: where they wait, and stacked in the middle once merged.
    const row = spin.offsetHeight + 2;
    const loops = set.times === 'loops';
    for (const [e, x, y, line] of [[station, loops ? -whole : 0, loops ? 0 : -row, -row], [spin, 0, loops ? R + row * 0.7 : 0, 0], [local, loops ? whole : 0, loops ? 0 : row, row]]) {
      const at = [between(x, 0, m), between(y, line, m)];
      clearBehind(e, ...at);
      Object.assign(e.style, { left: `${w / 2 + at[0]}px`, top: `${h / 2 + at[1]}px`, opacity: seen * Math.max(0, open * 2 - 1) });
    }
    station.lastElementChild.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    // (Centispins: hundredths of a day, from midnight. 50.0 is noon. A made-up start.)
    // (Connection lost: the game stands still, and it calls for attention.)
    const reading = (((0.314 + s / DAY) % 1) * 100).toFixed(1);
    if (!lost) local.lastElementChild.textContent = reading;
    else if (!local.querySelector('.attention')) local.lastElementChild.innerHTML = '<span class="attention" data-text="72.3 · on hold">72.3 · on hold</span>';
    // (An update that can wait: the game goes on, and so does its clock.)
    if (choice) {
      const pulsing = local.querySelector('.attention');
      if (pulsing.dataset.text !== reading) pulsing.dataset.text = pulsing.textContent = reading;
    }

    // The words above and below keep clear of the ring's jitter.
    const gap = R * 1.12 + (h < 450 ? 4 : 20);
    hail.style.bottom = `${h / 2 + gap}px`;
    foot.style.top = `${h / 2 + gap + (loops ? row * (h < 450 ? 0.9 : 1.1) * (1 - m) : 0)}px`;
    hail.style.opacity = foot.style.opacity = seen;
    shown += dt;
    const left = Math.max(0, Math.ceil(set.countdown - shown));
    if (lost && !choice) root.querySelector('.chance').textContent = [...'Very high'].map((letter, i) => (letter === ' ' || shown >= 1.35 + i * 0.09 ? letter : NOISE[Math.floor(steady(Math.floor(shown * 24) * 31 + i * 7) * NOISE.length)])).join('');
    const text = choice && since < 0 ? `Ansible signal: ${Math.floor(m * 100)}%` : choice ? 'The page would load again now' : lost ? `${set.why}\n${since >= 0 || left === 0 ? 'The page would load again now' : `Restarting in ${left} s`}` : `Ansible signal: ${searching ? 'searching' : `${since >= 0 ? 100 : Math.floor(m * 100)}%`}`;
    if (signal.textContent !== text) signal.textContent = text;
    const says = lost ? 'Hold to restart now' : near() ? 'Release to connect' : 'Hold to synchronize signal';
    if (button.textContent !== says) button.textContent = says;
    button.className = since >= 0 ? 'gone' : near() ? 'ready' : '';
    button.style.setProperty('--held', `${(choice ? held : m) * 100}%`);
    pad.hidden = since >= 0;
  }

  /** Letting go: connects if the rings are close enough. */
  function letGo(cancelled = false) {
    const was = holding || drag;
    holding = false;
    drag = null;
    root.classList.remove('dragging');
    if (!was) return;
    if (cancelled || !near()) {
      on('apart');
      return;
    }
    snapFrom = d;
    since = 0;
    buzz();
    on('link');
  }
  // Dragging, anywhere on the screen: the ring on that side goes with the pointer, and the other mirrors it.
  // The button can be dragged from too: pressing it holds, and moving sideways turns that into a drag.
  root.onpointerdown = (e) => {
    if (e.button || !e.isPrimary || since >= 0 || opening >= 0 || searching || (lost && !e.target.closest('label'))) return;
    if (frozen !== null) reset();
    root.setPointerCapture(e.pointerId);
    d = Math.abs(d ?? rest());
    const box = root.getBoundingClientRect();
    drag = { id: e.pointerId, x: e.clientX, side: e.clientX < box.left + box.width / 2 ? -1 : 1, from: d, waits: Boolean(e.target.closest('label')) };
    holding = drag.waits;
    root.classList.toggle('dragging', !holding);
    on('press');
  };
  root.onpointermove = (e) => {
    if (e.pointerId !== drag?.id) return;
    if (lost) return;
    if (drag.waits) {
      if (Math.abs(e.clientX - drag.x) < 10) return;
      drag = { ...drag, waits: false, x: e.clientX, from: d };
      holding = false;
      root.classList.add('dragging');
    }
    d = Math.max(-apart(), Math.min(apart(), drag.from + drag.side * (e.clientX - drag.x)));
  };
  root.onpointerup = () => letGo();
  root.onpointercancel = () => letGo(true);
  root.oncontextmenu = (e) => e.preventDefault();
  // (The click comes after letting go: it flips the switch, which ticks on an iPhone. Not certain to work: a browser
  // may not count a long hold as a click. Only a real iPhone can tell.)
  pad.onclick = (e) => since < 0 && e.preventDefault();
  button.onkeydown = (e) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (e.repeat || since >= 0 || opening >= 0 || searching) return;
    if (frozen !== null) reset();
    holding = true;
    on('press');
  };
  button.onkeyup = () => letGo();
  window.addEventListener('blur', () => letGo(true));

  return {
    root,
    button,
    step,
    reset,
    radius,
    freeze(at) {
      reset();
      frozen = at;
    },
    /** The search is in front (or done with). */
    search(on) {
      searching = on;
    },
    /** The found signal, in the middle, opens into the two rings. */
    open() {
      reset();
      opening = 0;
    },
    /** Being dragged, or held together. */
    get held() {
      return Boolean(holding || drag);
    },
    /** Seconds since the rings connected (-1: not yet), and how they're aligned (0 to 2; 1: aligned). */
    get since() {
      return since;
    },
    get aligned() {
      return d === null ? 0 : 1 - d / apart();
    },
  };
}
