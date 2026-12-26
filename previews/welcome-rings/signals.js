// The search before the two rings: several weak signals flicker around the screen, and one is a bit stronger. Tapping
// that one opens it into the rings. Any tap also lets the browser play sound, wrong ones too, which is why it's here:
// phones don't count a drag or a long hold.
import { between, smooth } from './rings.js';

/** Screen points per pixel of the drawing (as the rings). */
const PIXEL = 2;
/** The size of the invisible button on each signal, in screen points, and the least distance between two of them. */
const TOUCH = 56;
/** How strong the weak ones are (0 to 1). */
const WEAK = [0.12, 0.36];
/** Seconds: a wrong one fading, the right one gliding to the middle, and a message staying up. */
const FADE = 0.5;
const GLIDE = 0.6;
const READ = 3;
const ORANGE = '#ff9632';

export const PROMPT = 'Several signals. Tap the strongest.';
export const EMPTY = 'Only static there.';
export const FOUND = 'Carrier found. Tuning in.';
/** What a wrong one turns out to be. */
export const FALSE = [
  'Pulsar. Regular, but natural.',
  'Solar wind. No carrier.',
  'Echo of our own hail.',
  'Reflection off orbital debris.',
  'Old beacon. Its sender is long gone.',
  'Lightning in the upper atmosphere.',
  'Background radiation. Keep listening.',
  'Wreck transponder. No one aboard.',
];

const steady = (n) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};
const shuffled = (list) => list.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);

/** How a signal can look: draws one at (x, y) in pixels, `p` strong (0 to 1). */
export const LOOKS = {
  waves(g, x, y, p, s, seed) {
    const half = Math.round(7 + 13 * p);
    for (let i = -half; i <= half; i++) {
      const calm = Math.cos((i / half) * (Math.PI / 2));
      const noise = (steady(i * 3 + Math.floor(s * 14) * 71 + seed) * 2 - 1) * 2.5 * (1 - p);
      g.fillRect(Math.round(x + i), Math.round(y + (Math.sin(i * 0.65 + s * 7) * (1 + 7 * p) + noise) * calm), 1, p > 0.4 ? 2 : 1);
    }
  },
  dots(g, x, y, p, s, seed) {
    const core = p > 0.4 ? 3 : 2;
    g.fillRect(Math.round(x - core / 2), Math.round(y - core / 2), core, core);
    const out = (s * 0.7 + seed * 0.37) % 1;
    const r = 2 + out * (4 + 12 * p);
    const alpha = g.globalAlpha;
    g.globalAlpha = alpha * (1 - out);
    for (let a = 0; a < 24; a++) if (steady(a + seed) < 0.35 + 0.65 * p) g.fillRect(Math.round(x + Math.cos(a * 0.2618) * r), Math.round(y + Math.sin(a * 0.2618) * r), 1, 1);
    g.globalAlpha = alpha;
  },
  static(g, x, y, p, s, seed) {
    // (The stronger it is, the more of the specks lie on a ring.)
    const tick = Math.floor(s * 12);
    const R = 5 + 8 * p;
    for (let i = 0; i < 14 + 60 * p; i++) {
      const a = steady(i * 7 + tick * 13 + seed) * Math.PI * 2;
      const r = steady(i * 5 + seed) < p ? R : R * 1.3 * Math.sqrt(steady(i * 11 + tick * 17 + seed));
      g.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), 1, 1);
    }
  },
};

/**
 * The search, over `screen`, in front of `rings`. `set` is read as it goes: `search` (a look, or 'none'), `count`,
 * `stands` (how far the real one stands out, 0 to 1), `player` and `back` ('same', or 'one': a returning player sees
 * only the real signal). `on(what)`: 'false', 'empty' or 'found'.
 */
export function createSearch(screen, rings, set, on = () => {}) {
  const root = Object.assign(document.createElement('div'), { className: 'search', hidden: true });
  root.innerHTML = '<canvas></canvas><div class="search-says" role="status"></div>';
  screen.append(root);
  const [scope, says] = root.children;
  const g = scope.getContext('2d');
  let signals = [];
  let messages = [];
  let found = null;
  let foundFor = 0;
  let readFor = 0;
  let size = '';

  const say = (text, seconds = 0) => {
    says.textContent = text;
    readFor = seconds;
  };
  const prompt = () => (signals.filter((q) => q.fading < 0).length > 1 ? PROMPT : 'Signal detected. Tap to receive.');

  /** Random places, clear of the words, the edges and each other. */
  function place() {
    const w = root.clientWidth;
    const h = root.clientHeight;
    const box = root.getBoundingClientRect();
    const edge = TOUCH / 2 + 6;
    const words = [...rings.root.querySelectorAll('.rings-hail > div, .rings-signal'), says].map((e) => {
      const range = document.createRange();
      range.selectNodeContents(e);
      const r = range.getBoundingClientRect();
      return { left: r.left - box.left, right: r.right - box.left, top: r.top - box.top, bottom: r.bottom - box.top };
    });
    const pad = TOUCH / 2 - 4;
    const clear = (x, y) => words.every((r) => x < r.left - pad || x > r.right + pad || y < r.top - pad || y > r.bottom + pad);
    const put = [];
    for (const q of signals) {
      let best = null;
      // (The first spot that's well apart; or else the roomiest of all those tried.)
      for (let n = 0; n < 300; n++) {
        const x = between(edge, w - edge, Math.random());
        const y = between(edge, h - edge, Math.random());
        if (!clear(x, y)) continue;
        const room = Math.min(Infinity, ...put.map((o) => Math.hypot(o.x - x, o.y - y)));
        if (!best || room > best.room) best = { x, y, room };
        if (room > TOUCH * 1.8) break;
      }
      Object.assign(q, best ?? { x: w / 2, y: h / 2 });
      put.push(q);
      Object.assign(q.button.style, { left: `${q.x}px`, top: `${q.y}px` });
    }
  }

  function pick(q) {
    if (found || q.fading >= 0) return;
    q.button.remove();
    if (q.real) {
      found = q;
      foundFor = 0;
      for (const o of signals) if (o !== q && o.fading < 0) o.fading = 0;
      say(FOUND);
      navigator.vibrate?.(12);
      on('found');
      return;
    }
    q.fading = 0;
    say(messages.pop() ?? FALSE[0], READ);
    on('false');
  }

  function stop() {
    root.hidden = true;
    for (const q of signals) q.button.remove();
    signals = [];
    found = null;
    rings.search(false);
  }
  function start() {
    stop();
    if (!LOOKS[set.search]) return;
    const count = set.player === 'back' && set.back === 'one' ? 1 : set.count;
    messages = shuffled(FALSE);
    signals = shuffled(Array.from({ length: count }, (_, i) => i === 0)).map((real, i) => {
      const button = Object.assign(document.createElement('button'), { type: 'button', className: 'search-signal' });
      const q = { real, button, seed: Math.floor(Math.random() * 900) + i * 1000, fading: -1, power: real ? between(WEAK[1], 1, set.stands) : between(...WEAK, Math.random()) };
      button.ariaLabel = `${real && count > 1 ? 'Stronger signal' : 'Signal'} ${i + 1}`;
      button.onclick = (e) => {
        e.stopPropagation();
        pick(q);
      };
      root.append(button);
      return q;
    });
    root.hidden = false;
    rings.search(true);
    say(prompt());
    size = '';
    step(performance.now(), 0);
  }
  root.onclick = () => {
    if (found) return;
    say(EMPTY, READ / 2);
    on('empty');
  };

  function step(now, dt) {
    if (root.hidden) return;
    const w = root.clientWidth;
    const h = root.clientHeight;
    if (!w) return;
    root.classList.toggle('small', Math.min(w, h) < 500);
    const foot = rings.root.querySelector('.rings-signal').getBoundingClientRect();
    says.style.top = `${foot.bottom - root.getBoundingClientRect().top + 6}px`;
    // (Placed again when the screen changes, or the words on it have moved to fit.)
    const fits = `${w} ${h} ${Math.round(foot.bottom - foot.top)} ${says.style.top}`;
    if (size !== fits) {
      size = fits;
      Object.assign(scope, { width: Math.ceil(w / PIXEL), height: Math.ceil(h / PIXEL) });
      Object.assign(scope.style, { width: `${scope.width * PIXEL}px`, height: `${scope.height * PIXEL}px` });
      place();
    }
    if (readFor > 0 && (readFor -= dt) <= 0 && !found) say(prompt());
    const s = now / 1000;
    if (found) foundFor += dt;
    const way = smooth(Math.min(1, foundFor / GLIDE));
    g.clearRect(0, 0, scope.width, scope.height);
    g.fillStyle = ORANGE;
    for (const q of signals) {
      if (q.fading >= 0) q.fading += dt;
      const left = q.fading < 0 ? 1 : 1 - q.fading / FADE;
      if (left <= 0) continue;
      const mine = q === found;
      const p = mine ? between(q.power, 1, way) : q.power;
      // (Weak ones keep dropping out. The real one hardly does.)
      if (!mine && steady(Math.floor(s * 7) + q.seed) > 0.45 + 0.7 * p) continue;
      g.globalAlpha = (0.3 + 0.7 * p) * left;
      LOOKS[set.search](g, (mine ? between(q.x, w / 2, way) : q.x) / PIXEL, (mine ? between(q.y, h / 2, way) : q.y) / PIXEL, p, s, q.seed);
    }
    g.globalAlpha = 1;
    if (found && foundFor >= GLIDE) {
      stop();
      rings.open();
    }
  }

  return { root, start, stop, step };
}
