// The chosen version: held over storage (or, after a click, percent full over income), pips that count
// down to the next income, and a day clock. A small planet to move the camera along shows how the clock follows it.

const DAY = 300; // seconds, as in the game
const MAP_W = 800; // tiles round the planet
const DUSK = 60; // tiles
const ZOOMS = [16, 32, 48, 64, 96];

function el(tag, props = {}, ...children) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}
const wrap = (n, size) => ((n % size) + size) % size;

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
  let camera = 400;
  let zoom = 2;
  const from = 1; // the clock shows from 32px
  let seven = false;
  let twoLines = false;
  let domeBelow = false;
  const extra = MORE.map((m) => ({ ...m }));
  let latest = null;

  const parts = [...resources, ...MORE].map((r) => {
    const [upper, lower] = ['now', 'cap'].map((className) => el('span', { className }));
    const [held, gain, loss] = ['have', 'gain', 'loss'].map((className) => el('i', { className }));
    const box = el('button', { className: 'r', title: 'Click to switch every resource between amounts and income', onclick: () => { percent = !percent; draw(latest); } },
      el('img', { src: `./art/${r.id}.png`, alt: r.name }),
      el('span', { className: 'sum' }, upper, el('span', { className: 'bar' }, held, gain, loss), lower));
    return { box, upper, lower, held, gain, loss };
  });
  const pips = Array.from({ length: 5 }, () => el('i'));
  const wheel = el('span', { className: 'wheel' });
  const clock = el('span', { className: 'clock', tabIndex: 0 }, wheel, el('img', { className: 'dome', src: './art/dome.png', alt: '' }),
    el('span', { className: 'tip' }, 'Time of day where you are looking.', el('br'), `A full day here lasts ${DAY / 60} minutes.`));
  const corner = el('div', { className: 'corner' }, el('span', { className: 'temp' }, el('img', { src: './art/temperature.png', alt: '' }), '16\u00b0'), clock);
  const top = el('div', { className: 'top chosen' },
    el('span', { className: 'menu' }, el('i'), el('i'), el('i')),
    el('span', { className: 'all' }, ...parts.map((p) => p.box)),
    el('span', { className: 'pips' }, ...pips));

  // The planet as a strip, day and night on it, and the camera.
  const strip = el('canvas', { width: MAP_W, height: 1, className: 'strip' });
  const view = el('i', { className: 'view' });
  const planet = el('div', { className: 'planet', title: 'Drag to move the camera' }, strip, view);
  const drag = (e) => {
    const r = planet.getBoundingClientRect();
    camera = Math.min(MAP_W - 1, Math.max(0, ((e.clientX - r.left) / r.width) * MAP_W));
    drawSky();
  };
  planet.onpointerdown = (e) => {
    planet.setPointerCapture(e.pointerId);
    drag(e);
  };
  planet.onpointermove = (e) => planet.hasPointerCapture(e.pointerId) && drag(e);

  const says = el('p', { className: 'dim says' });
  const zooms = ZOOMS.map((z, i) => el('button', { textContent: `${z}px`, onclick: () => { zoom = i; drawSky(); } }));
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
  const dome = button(() => `Dome: ${domeBelow ? 'at the bottom, sky above' : 'over the top half'}`, () => (domeBelow = !domeBelow));
  let speed = 1;
  const fast = el('button', { onclick: () => { speed = speed === 1 ? 20 : 1; drawSky(); } });

  const box = el('section', { className: 'card picked' },
    el('div', { className: 'head' }, el('h2', { textContent: 'Chosen, with the new parts' })),
    el('p', { className: 'dim', textContent: 'Click or tap a resource to switch all of them to percent full over income. The pips light up one a second until the next income.' }),
    el('div', { className: 'line' }, count, lines, dome),
    el('div', { className: 'screen big' }, top, corner),
    el('p', { className: 'what', textContent: 'The planet, seen flat: drag to move the camera. The sun is highest at the bright line.' }),
    planet, says,
    el('div', { className: 'line' }, el('span', { className: 'dim', textContent: 'Zoom:' }), ...zooms),
    el('div', { className: 'line' }, fast),
    el('p', { className: 'what', textContent: 'The clock at three times the size, at each time of day (top: dome over the top half; below: dome at the bottom):' }),
    ...[false, true].map((below) => el('div', { className: 'closer' }, ...[0, 0.125, 0.25, 0.5, 0.75].map((t) => {
      const c = clock.cloneNode(true);
      c.classList.toggle('below', below);
      c.querySelector('.tip').remove();
      c.querySelector('.wheel').style.transform = `rotate(${t * 360 + (below ? 0 : 180)}deg)`;
      return c;
    }))),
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
    const t = timeAt(camera);
    // The wheel turns clockwise as time passes, so the hours run anticlockwise round it.
    // Now is in the middle of the half that shows: at the bottom, or at the top with the dome below.
    wheel.style.transform = `rotate(${t * 360 + (domeBelow ? 0 : 180)}deg)`;
    clock.classList.toggle('below', domeBelow);
    clock.hidden = zoom < from;
    const quarter = ['near noon', 'sunset', 'middle of the night', 'sunrise'][Math.floor(wrap(t + 0.125, 1) * 4)];
    says.textContent = `At the camera: ${quarter}.${zoom < from ? ' (Clock hidden at this zoom.)' : ''}`;
    view.style.left = `${(camera / MAP_W) * 100}%`;
    zooms.forEach((b, i) => b.classList.toggle('on', i === zoom));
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
    look: () => `dome ${domeBelow ? 'at the bottom, sky above' : 'over the top half'}; seven resources on phones in ${twoLines ? 'two lines' : 'one line'}`,
  };
}
