// The chosen version: held over storage (or, after a click, percent full over income), pips that count
// down to the next income, and a clock with the sky wheeling over the Command Center.

const DAY = 300; // seconds, as in the game
const MAP_W = 800; // tiles round the planet
const DUSK = 60; // tiles
const HOME = 400; // the Command Center's column

/** The sun as painted (the main colour of its picture), before the planet's hue (CONFIG.sun.hue in the game) turns it. */
const SUN = [255, 184, 76];
const NIGHT = [74, 42, 140];
const SUN_SIZE = 3.6; // radius
const SUN_PATH = 13.4; // the sun's circle round the clock's own middle (3px inside its edge); the Command Center hides the bottom of it
/** The sky is a wheel larger than the clock, turning round a point low behind the Command Center, so the horizon
 *  is hidden there: all day at noon, all night at midnight. The clock is a round window on it. */
const PIVOT_Y = 40.6;
const SKY = 41.6; // the wheel's radius
const DUSK_PX = 7; // the blend reaches this far to each side of the line between day and night
const DUSK_STEPS = 6; // from day to night, so five colours in between
const LAMP_DAY = [158, 92, 44];
const LAMP_NIGHT = [255, 160, 40];
const STYLES = [['smooth', 'Smooth'], ['steps', 'Pixel art, blended in steps (chosen)'], ['dots', 'Pixel art, blended with dots']];
/** Which pixels turn first in a dotted blend. */
const DOTS = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16);
/** On the night side: degrees from midnight, distance from the pivot, size, brightness. */
const STARS = [
  [2, 36, 0.9, 0.95], [-14, 32, 0.6, 0.5], [16, 31, 0.7, 0.75], [-25, 35, 0.8, 0.85], [28, 34, 0.6, 0.6], [-4, 26.5, 0.6, 0.6],
  [-31, 26, 0.7, 0.7], [27, 24, 0.5, 0.45], [-43, 32, 0.5, 0.45], [42, 29, 0.9, 0.9], [-49, 23, 0.9, 0.9], [55, 35, 0.6, 0.55],
  [-61, 31, 0.7, 0.75], [62, 23, 0.5, 0.5], [-72, 36, 0.6, 0.6], [73, 32, 0.8, 0.8], [-70, 22, 0.5, 0.45], [10, 24, 0.5, 0.5],
  [-9, 38, 0.5, 0.5], [9, 28.5, 0.5, 0.4], [-20, 29, 0.5, 0.45], [36, 37, 0.5, 0.5], [-35, 38, 0.5, 0.55], [21, 37.5, 0.6, 0.65],
];
/** The same, as places on the wheel from its middle, noon up. */
const STAR_PLACES = STARS.map(([deg, away, size, light]) => ({ x: away * Math.sin((deg * Math.PI) / 180), y: away * Math.cos((deg * Math.PI) / 180), size, light }));

function el(tag, props = {}, ...children) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}
const wrap = (n, size) => ((n % size) + size) % size;

/** A colour turned `deg` degrees round the colour wheel, as the game does for the sun in the globe view. */
function turnHue([r, g, b], deg) {
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (!d) return [r, g, b];
  const h = max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const at = wrap(h * 60 + deg, 360) / 60;
  const part = (n) => {
    const k = wrap(n + at, 6);
    return Math.round(max - d * Math.max(0, Math.min(1, k, 4 - k)));
  };
  return [part(5), part(3), part(1)];
}

const blend = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
const clamp = (n) => Math.min(1, Math.max(0, n));

/** The smooth sky, drawn with noon up and turned as a whole. */
let skies = 0;
function smoothSky() {
  const id = `sky${skies++}`;
  const stars = STAR_PLACES.map((s) => `<circle cx="${s.x}" cy="${s.y}" r="${s.size}" fill="#fff" opacity="${s.light}"/>`).join('');
  const edge = DUSK_PX / SKY / 2;
  return `<svg viewBox="${-SKY} ${-SKY} ${SKY * 2} ${SKY * 2}"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="${0.5 - edge}" stop-color="var(--day)"/><stop offset="${0.5 + edge}" stop-color="rgb(${NIGHT})"/></linearGradient></defs><circle r="${SKY}" fill="url(#${id})"/>${stars}</svg>`;
}

/** The pixel-art sky: the same sky worked out pixel by pixel, so nothing ever sits between two pixels. */
function pixelSky(g, turn, sun, day, dots) {
  const sin = Math.sin(turn);
  const cos = Math.cos(turn);
  const image = g.createImageData(40, 40);
  // Only inside the round window.
  const put = (x, y, c) => Math.hypot(x - 19.5, y - 19.5) <= 20 && image.data.set([...c, 255], (y * 40 + x) * 4);
  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < 40; x++) {
      const towardNoon = (x + 0.5 - 20) * sin - (y + 0.5 - PIVOT_Y) * cos;
      const night = clamp((DUSK_PX - towardNoon) / (DUSK_PX * 2));
      put(x, y, blend(day, NIGHT, dots ? Number(night > DOTS[(y % 4) * 4 + (x % 4)]) : Math.round(night * DUSK_STEPS) / DUSK_STEPS));
    }
  }
  /** The pixel where a place on the wheel is now. */
  const at = (x, y) => [19.5 + x * cos - y * sin, PIVOT_Y - 0.5 + x * sin + y * cos].map(Math.round);
  for (const s of STAR_PLACES) {
    const [x, y] = at(s.x, s.y);
    if (x < 0 || y < 0 || x > 39 || y > 39) continue;
    const i = (y * 40 + x) * 4;
    put(x, y, blend([...image.data.slice(i, i + 3)], [255, 255, 255], s.light));
  }
  const [sx, sy] = [19.5 + SUN_PATH * sin, 19.5 - SUN_PATH * cos].map(Math.round);
  for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (x * x + y * y <= 11) put(sx + x, sy + y, sun);
  g.putImageData(image, 0, 0);
}

/** A clock: the sky, then the light behind the Command Center's windows, then the Command Center.
 *  `draw(t, style, sun, day)`: noon overhead at t = 0, then counterclockwise, as the sun goes from right to left. */
function makeClock(...inside) {
  const sky = el('span', { className: 'sky', innerHTML: smoothSky() });
  const smoothSun = el('span', { className: 'sun', innerHTML: `<svg viewBox="-20 -20 40 40"><circle cy="${-SUN_PATH}" r="${SUN_SIZE}" fill="var(--sun)"/></svg>` });
  const pixels = el('canvas', { width: 40, height: 40, className: 'pixels' });
  const lamp = el('i', { className: 'lamp' });
  const e = el('span', { className: 'clock' }, el('span', { className: 'window' }, sky, smoothSun, pixels), lamp, el('img', { className: 'station', src: './art/station.png', alt: '' }), ...inside);
  let drawn = '';
  function draw(t, style, sun, day) {
    const smooth = style === 'smooth';
    sky.hidden = smoothSun.hidden = !smooth;
    pixels.hidden = smooth;
    lamp.style.background = `rgb(${blend(LAMP_NIGHT, LAMP_DAY, clamp((Math.cos(t * Math.PI * 2) + 0.3) / 0.6))})`;
    if (smooth) sky.style.transform = smoothSun.style.transform = `rotate(${-t * 360}deg)`;
    // (Half a degree at a time is less than a pixel.)
    const next = `${Math.round(t * 720)} ${style} ${sun}`;
    if (!smooth && next !== drawn) pixelSky(pixels.getContext('2d'), -t * Math.PI * 2, sun, day, style === 'dots');
    drawn = next;
  }
  return { e, draw };
}

/** Every amount the same way: 950, 1K, 1.2K, 48.2K, 999K, 1M, 1.2M. Rounded down, so it never shows more than there is. */
export function short(n) {
  let i = 0;
  while (n >= 1000 && i < 3) {
    n /= 1000;
    i++;
  }
  // (One decimal place, up to 100.)
  const shown = i === 0 || n >= 100 ? Math.floor(n) : Math.floor(n * 10 + 1e-6) / 10;
  return `${shown}${['', 'K', 'M', 'B'][i]}`;
}
const rateText = (n, unit) => `${n < 0 ? '\u2212' : '+'}${short(Math.abs(n))}${unit}`;

/** Made-up resources, to see how seven would fit. */
const MORE = [
  { id: 'oxygen', name: 'Oxygen', have: 340, cap: 500, rate: 15 },
  { id: 'alloy', name: 'Alloy', have: 1240, cap: 2000, rate: 40 },
  { id: 'isotopes', name: 'Isotopes', have: 12, cap: 100, rate: -1 },
];

/** `resources`: [{ id, name }]. Returns the section, and how to update it. */
export function chosenVersion(resources, extras) {
  let percent = false;
  let phase = 0.12;
  let seven = false;
  let twoLines = false;
  const extra = MORE.map((m) => ({ ...m }));
  let latest = null;

  const parts = [...resources, ...MORE].map((r) => {
    const [upper, lower] = ['now', 'cap'].map((className) => el('span', { className }));
    const [held, gain, loss] = ['have', 'gain', 'loss'].map((className) => el('i', { className }));
    const box = el('button', { className: 'r', title: 'Click to switch every resource between amounts and income', onclick: () => { percent = !percent; draw(latest); } },
      el('span', { className: 'sum' }, el('span', { className: 'held' }, el('img', { src: `./art/${r.id}.png`, alt: r.name }), upper), el('span', { className: 'bar' }, held, gain, loss), lower));
    return { box, upper, lower, held, gain, loss };
  });
  const pips = Array.from({ length: 5 }, () => el('i'));
  let style = 'steps';
  const clock = makeClock(el('span', { className: 'tip' }, 'Time of day at the Command Center.', el('br'), `A full day here lasts ${DAY / 60} minutes.`));
  clock.e.tabIndex = 0;
  const examples = STYLES.flatMap(([id]) => [0.75, 0.87, 0, 0.13, 0.25, 0.5].map((t) => ({ id, t, clock: makeClock() })));
  const styles = STYLES.map(([id, name]) => el('button', { textContent: name, onclick: () => { style = id; drawSky(); } }));
  const corner = el('div', { className: 'corner' }, el('span', { className: 'temp' }, el('img', { src: './art/temperature.png', alt: '' }), '16\u00b0'), clock.e);
  const top = el('div', { className: 'top chosen' },
    el('span', { className: 'menu' }, el('i'), el('i'), el('i')),
    el('span', { className: 'all' }, ...parts.map((p) => p.box)),
    el('span', { className: 'pips' }, ...pips));

  // The planet as a strip, with day and night on it and the Command Center.
  const strip = el('canvas', { width: MAP_W, height: 1, className: 'strip' });
  const planet = el('div', { className: 'planet' }, strip, el('i', { className: 'view' }));

  const says = el('p', { className: 'dim says' });
  const button = (text, change) => {
    const b = el('button');
    const show = () => (b.textContent = text());
    b.onclick = () => {
      change();
      show();
      draw(latest);
      drawSky();
    };
    show();
    return b;
  };
  const count = button(() => `Resources: ${seven ? 7 : 4}`, () => (seven = !seven));
  const lines = button(() => `Seven on phones: ${twoLines ? 'two lines' : 'one line'}`, () => (twoLines = !twoLines));
  let speed = 1;
  const hue = el('input', { type: 'range', min: -180, max: 180, step: 5, value: 0, oninput: () => drawSky() });
  const hueText = el('span');
  const fast = el('button', { onclick: () => { speed = speed === 1 ? 20 : 1; drawSky(); } });

  const box = el('section', { className: 'card picked' },
    el('div', { className: 'head' }, el('h2', { textContent: 'Chosen, with the new parts' })),
    el('p', { className: 'dim', textContent: 'Click or tap a resource to switch all of them to percent full over income. The pips light up one a second until the next income.' }),
    el('div', { className: 'line' }, count, lines),
    el('div', { className: 'line' }, el('span', { className: 'dim', textContent: 'Clock:' }), ...styles),
    el('div', { className: 'screen big' }, top, corner),
    el('p', { className: 'what', textContent: 'The planet, seen flat: noon (the bright line) moves from right to left past the Command Center (the frame).' }),
    planet, says,
    el('div', { className: 'line' }, fast, el('label', { className: 'hue' }, 'Sun hue', hue, hueText)),
    el('p', { className: 'what', textContent: 'The clock at three times the size: sunrise, morning, noon, afternoon, sunset, midnight.' }),
    ...STYLES.flatMap(([id, name]) => [
      el('p', { className: 'dim', textContent: name }),
      el('div', { className: 'closer' }, ...examples.filter((x) => x.id === id).map((x) => x.clock.e)),
    ]),
    ...extras);

  function draw(s) {
    latest = s;
    parts.forEach((p, i) => {
      const m = extra[i - resources.length];
      p.box.hidden = !!m && !seven;
      const have = m ? m.have : s.have[i];
      const cap = m ? m.cap : s.cap[i];
      const rate = m ? m.rate : s.rate[i];
      const pct = (n) => `${(n / cap) * 100}%`;
      const gain = Math.min(cap - have, Math.max(0, rate));
      const loss = Math.min(have, Math.max(0, -rate));
      p.upper.textContent = percent ? `${Math.floor((have / cap) * 100)}%` : short(have);
      p.lower.textContent = percent ? rateText(rate, seven && !twoLines ? '' : ' /5s') : short(cap);
      p.lower.classList.toggle('falling', percent && rate < 0);
      p.box.classList.toggle('full', have >= cap);
      p.held.style.width = pct(have);
      p.gain.style.left = pct(have);
      p.gain.style.width = pct(gain);
      p.loss.style.left = pct(have - loss);
      p.loss.style.width = pct(loss);
    });
    top.classList.toggle('seven', seven);
    top.classList.toggle('two', seven && twoLines);
  }

  /** Time of day at a column: 0 noon, 0.25 sunset, 0.5 midnight, 0.75 sunrise. (Noon moves west, so east of it is the afternoon.) */
  const timeAt = (x) => wrap(x / MAP_W - (1 - phase), 1);

  function drawSky() {
    const t = timeAt(HOME);
    const sun = turnHue(SUN, Number(hue.value));
    box.style.setProperty('--sun', `rgb(${sun})`);
    // The day sky: white with a fifth of the sun's colour.
    const day = blend([255, 255, 255], sun, 0.2);
    box.style.setProperty('--day', `rgb(${day})`);
    clock.draw(t, style, sun, day);
    for (const x of examples) x.clock.draw(x.t, x.id, sun, day);
    styles.forEach((b, i) => b.classList.toggle('on', STYLES[i][0] === style));
    hueText.textContent = `${hue.value}\u00b0`;
    says.textContent = `At the Command Center: ${['midday', 'sunset', 'night', 'sunrise'][Math.floor(wrap(t + 0.125, 1) * 4)]}.`;
    fast.textContent = speed === 1 ? 'Day speed: normal (5 min)' : 'Day speed: 20 times';
    const g = strip.getContext('2d');
    const half = Math.sin((Math.PI * DUSK) / MAP_W);
    for (let x = 0; x < MAP_W; x++) {
      const k = Math.min(1, Math.max(0, (Math.cos(timeAt(x) * Math.PI * 2) + half) / (2 * half)));
      const light = k * k * (3 - 2 * k);
      const mix = (day, night) => Math.round(day * light + night * (1 - light));
      const noon = Math.min(timeAt(x), 1 - timeAt(x)) * MAP_W < 1.5;
      g.fillStyle = noon ? '#fff4d8' : `rgb(${mix(122, 27)} ${mix(92, 14)} ${mix(74, 44)})`;
      g.fillRect(x, 0, 1, 1);
    }
  }

  return {
    box,
    draw,
    /** `dt`: seconds gone by; `elapsed`: seconds into this income cycle. */
    tick(dt, elapsed) {
      phase = wrap(phase + (dt * speed) / DAY, 1);
      const lit = Math.min(5, Math.floor(elapsed) + 1);
      pips.forEach((p, i) => p.classList.toggle('lit', i < lit));
      drawSky();
    },
    /** An income cycle ends. */
    pay() {
      for (const m of extra) m.have = Math.min(m.cap, Math.max(0, m.have + m.rate));
    },
    look: () => `clock: ${STYLES.find(([id]) => id === style)[1]}, sun hue ${hue.value}; seven resources on phones in ${twoLines ? 'two lines' : 'one line'}`,
  };
}
