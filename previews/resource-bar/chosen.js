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

/** Short number: 950, 1.2K, 25K. */
function short(n) {
  if (n < 10000) return Math.floor(n).toLocaleString('en-US');
  return `${(n / 1000).toFixed(n < 100000 ? 1 : 0).replace('.0', '')}K`;
}
const rateText = (n) => `${n < 0 ? '\u2212' : '+'}${Math.abs(n) < 1000 ? Math.abs(n) : `${(Math.abs(n) / 1000).toFixed(Math.abs(n) < 10000 ? 1 : 0).replace('.0', '')}K`} /5s`;

/** `resources`: [{ id, name }]. Returns the section, and how to update it. */
export function chosenVersion(resources, extras) {
  let percent = false;
  let phase = 0.12;
  let camera = 400;
  let zoom = 2;
  let from = 1;
  let latest = null;

  const parts = resources.map((r) => {
    const [upper, lower] = ['now', 'cap'].map((className) => el('span', { className }));
    const [held, gain, loss] = ['have', 'gain', 'loss'].map((className) => el('i', { className }));
    const box = el('button', { className: 'r', title: 'Click to switch every resource between amounts and income', onclick: () => { percent = !percent; draw(latest); } },
      el('img', { src: `./art/${r.id}.png`, alt: r.name }),
      el('span', { className: 'sum' }, upper, el('span', { className: 'bar' }, held, gain, loss), lower));
    return { box, upper, lower, held, gain, loss };
  });
  const pips = Array.from({ length: 5 }, () => el('i'));
  const wheel = el('span', { className: 'wheel' });
  const clock = el('span', { className: 'clock', title: 'Time of day where you are looking' }, wheel, el('i', { className: 'dot' }));
  const top = el('div', { className: 'top chosen' },
    el('span', { className: 'menu' }, el('i'), el('i'), el('i')),
    el('span', { className: 'all' }, ...parts.map((p) => p.box)),
    clock,
    el('span', { className: 'temp' }, el('img', { src: './art/temperature.png', alt: '' }), '16\u00b0'),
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
  const fromButton = el('button', { onclick: () => { from = from === 1 ? 2 : 1; drawSky(); } });
  const edges = el('button', { onclick: () => { clock.classList.toggle('soft'); drawSky(); } });
  let speed = 1;
  const fast = el('button', { onclick: () => { speed = speed === 1 ? 20 : 1; drawSky(); } });

  const box = el('section', { className: 'card picked' },
    el('div', { className: 'head' }, el('h2', { textContent: 'Chosen, with the new parts' })),
    el('p', { className: 'dim', textContent: 'Click or tap a resource to switch all of them to percent full over income. The pips light up one a second until the next income.' }),
    el('div', { className: 'screen' }, top),
    el('p', { className: 'what', textContent: 'The planet, seen flat: drag to move the camera. The sun is highest at the bright line.' }),
    planet, says,
    el('div', { className: 'line' }, el('span', { className: 'dim', textContent: 'Zoom:' }), ...zooms),
    el('div', { className: 'line' }, fromButton, edges, fast),
    el('p', { className: 'what', textContent: 'Twice the size, to look closely:' }),
    el('div', { className: 'closer' }, el('span', { className: 'chosen' }, clock.cloneNode(true))),
    ...extras);
  const bigWheel = box.querySelector('.closer .wheel');
  const bigClock = box.querySelector('.closer .clock');

  function draw(s) {
    latest = s;
    parts.forEach((p, i) => {
      const have = s.have[i];
      const cap = s.cap[i];
      const rate = s.rate[i];
      const pct = (n) => `${(n / cap) * 100}%`;
      const gain = Math.min(cap - have, Math.max(0, rate));
      const loss = Math.min(have, Math.max(0, -rate));
      p.upper.textContent = percent ? `${Math.floor((have / cap) * 100)}%` : short(have);
      p.lower.textContent = percent ? rateText(rate) : short(cap);
      p.lower.classList.toggle('falling', percent && rate < 0);
      p.box.classList.toggle('full', have >= cap);
      p.held.style.width = pct(have);
      p.gain.style.left = pct(have);
      p.gain.style.width = pct(gain);
      p.loss.style.left = pct(have - loss);
      p.loss.style.width = pct(loss);
    });
    top.classList.toggle('percent', percent);
  }

  /** Time of day at a column: 0 noon, 0.25 sunset, 0.5 midnight, 0.75 sunrise. (Noon moves west, so east of it is the afternoon.) */
  const timeAt = (x) => wrap(x / MAP_W - (1 - phase), 1);

  function drawSky() {
    const t = timeAt(camera);
    // The wheel turns clockwise as time passes, so the hours run anticlockwise round it; the dot stays at the top.
    for (const w of [wheel, bigWheel]) w.style.transform = `rotate(${t * 360}deg)`;
    bigClock.classList.toggle('soft', clock.classList.contains('soft'));
    clock.hidden = zoom < from;
    const quarter = ['near noon', 'sunset', 'middle of the night', 'sunrise'][Math.floor(wrap(t + 0.125, 1) * 4)];
    says.textContent = `At the camera: ${quarter}.${zoom < from ? ' (Clock hidden at this zoom.)' : ''}`;
    view.style.left = `${(camera / MAP_W) * 100}%`;
    zooms.forEach((b, i) => b.classList.toggle('on', i === zoom));
    fromButton.textContent = `Clock shows from: ${ZOOMS[from]}px`;
    edges.textContent = `Clock colours: ${clock.classList.contains('soft') ? 'blended' : 'four quarters'}`;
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
    look: () => `clock from ${ZOOMS[from]}px, ${clock.classList.contains('soft') ? 'blended colours' : 'four quarters'}`,
  };
}
