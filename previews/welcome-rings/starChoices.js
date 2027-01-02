// The stars' settings on the right, the switch between the chosen one and all, and the button that copies them.
import { AFTER, ARRIVE, CONNECT, arrivalSeconds, createStars } from './stars.js';

const KEPT = 'plasmodia.preview.welcomeStars';
/** [name, label, options or [low, high, step, unit], suggested, when it counts]. */
const SETTINGS = [
  ['arrive', 'How they arrive', ARRIVE, 'spin'],
  ['warpSeconds', 'Warp: seconds until they stop', [0.5, 5, 0.1, ' s'], 2, (s) => s.arrive === 'warp'],
  ['warpFar', 'Warp: how fast it starts', [3, 60, 1, ''], 25, (s) => s.arrive === 'warp'],
  ['warpTrail', 'Warp: how long the streaks are', [0, 0.5, 0.01, ' s'], 0.1, (s) => s.arrive === 'warp'],
  ['spinSeconds', 'Long exposure: seconds until it stops', [1, 12, 0.5, ' s'], 5, (s) => s.arrive === 'spin'],
  ['spinAngle', 'Long exposure: how far they turn', [20, 720, 10, '°'], 200, (s) => s.arrive === 'spin'],
  ['spinTrail', 'Long exposure: how long the arcs are', [0.1, 3, 0.1, ' s'], 1, (s) => s.arrive === 'spin'],
  ['after', 'What they do afterwards', AFTER, 'twinkle'],
  ['speed', 'Afterwards: speed, or strength for the pointer (slow turn at 1: once round in 5 minutes)', [0.2, 6, 0.2, '×'], 1, (s) => !['still', 'twinkle'].includes(s.after)],
  ['trail', 'Afterwards: a trace behind each star', [0, 10, 0.5, ' s'], 0, (s) => ['turn', 'drift', 'approach'].includes(s.after)],
  ['twinkle', 'How much they twinkle (the game: 30%)', [0, 1, 0.05, '%'], 0.3, (s) => s.after !== 'still'],
  ['shooting', 'A shooting star about every (0: none)', [0, 60, 2, ' s'], 0],
  ['connect', 'When you connect', CONNECT, 'none'],
  ['moves', 'How they move', { smooth: ['Smoothly', ''], steps: ['Pixel by pixel', ''] }, 'smooth'],
  ['fps', 'Drawings a second, once they have arrived (fewer is lighter on phones; the game: 10)', [5, 60, 5, ''], 20],
];
const make = (tag, more = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), more);
  e.append(...kids);
  return e;
};
const says = ([, , range], v) => (Array.isArray(range) ? (range[3] === '%' ? `${Math.round(v * 100)}%` : `${v}${range[3]}`) : range[v][0]);

/** `box`: where the settings go; `show`: the switch; `all`: the small ones; `screen`: the big one; `replay`: starts it again. */
export function createStarChoices({ box, show, all, screen, replay }) {
  const set = Object.fromEntries(SETTINGS.map(([id, , , v]) => [id, v]));
  try {
    const kept = JSON.parse(localStorage.getItem(KEPT) ?? '{}') ?? {};
    for (const [id, , range] of SETTINGS) if (Array.isArray(range) ? Number.isFinite(kept[id]) : Object.hasOwn(range, kept[id] ?? '')) set[id] = kept[id];
  } catch {
    // Storage blocked, or damaged: as suggested.
  }
  let many = false;
  const rows = [];
  const tiles = [];
  function changed(id) {
    try {
      localStorage.setItem(KEPT, JSON.stringify(set));
    } catch {
      // Not kept, then.
    }
    refresh();
    if (id === 'arrive' || /^(warp|spin)/.test(id)) replay();
  }
  function refresh() {
    for (const r of rows) r();
    for (const t of tiles) t.button.classList.toggle('picked', set[t.id] === t.value);
    one.classList.toggle('picked', !many);
    every.classList.toggle('picked', many);
    screen.hidden = many;
    all.hidden = !many;
  }
  for (const s of SETTINGS) {
    const [id, label, range, suggested, counts] = s;
    const row = make('div', { className: 'choice' }, make('span', { textContent: label }));
    if (Array.isArray(range)) {
      const input = make('input', { type: 'range', min: range[0], max: range[1], step: range[2], ariaLabel: label });
      const value = make('span');
      input.oninput = () => {
        set[id] = Number(input.value);
        changed(id);
      };
      row.append(input, value);
      rows.push(() => {
        input.value = set[id];
        value.textContent = says(s, set[id]);
      });
    } else {
      const about = make('small');
      for (const [value, [name]] of Object.entries(range)) {
        const button = make('button', { type: 'button', textContent: name + (value === suggested ? ' ·' : ''), title: value === suggested ? 'Suggested' : '' });
        button.onclick = () => {
          set[id] = value;
          changed(id);
        };
        row.append(button);
        rows.push(() => button.classList.toggle('picked', set[id] === value));
      }
      row.append(about);
      rows.push(() => (about.textContent = range[set[id]][1]));
    }
    rows.push(() => (row.hidden = counts ? !counts(set) : false));
    box.append(row);
  }
  const cost = make('p', { className: 'dim' });
  const copy = make('button', { type: 'button', id: 'copyStars', textContent: 'Copy the stars for Claude' });
  const back = make('button', { type: 'button', textContent: 'Back to the suggestions' });
  back.onclick = () => {
    for (const [id, , , v] of SETTINGS) set[id] = v;
    changed('arrive');
  };
  copy.onclick = async () => {
    const lines = SETTINGS.filter(([, , , , counts]) => !counts || counts(set)).map((s) => `- ${s[1]}: ${says(s, set[s[0]])}${set[s[0]] === s[3] ? '' : ` (suggested: ${says(s, s[3])})`}`);
    const text = `Welcome screen stars (previews/welcome-rings), my choices:\n${lines.join('\n')}`;
    try {
      await navigator.clipboard.writeText(text);
      copy.textContent = 'Copied!';
      setTimeout(() => (copy.textContent = 'Copy the stars for Claude'), 2500);
    } catch {
      box.append(make('pre', { textContent: text }));
    }
  };
  box.append(make('div', { className: 'done' }, copy, back), cost);

  const one = make('button', { type: 'button', textContent: 'The chosen one' });
  const every = make('button', { type: 'button', textContent: 'All' });
  const again = make('button', { type: 'button', textContent: '↻ Play again' });
  one.onclick = () => {
    many = false;
    refresh();
    replay();
  };
  every.onclick = () => {
    many = true;
    refresh();
  };
  again.onclick = () => {
    began = performance.now();
    replay();
  };
  show.append(one, every, again);

  let began = performance.now();
  for (const [id, group, title] of [['arrive', ARRIVE, 'How they arrive'], ['after', AFTER, 'What they do afterwards']]) {
    all.append(make('h2', { textContent: title }));
    for (const [value, [name, about]] of Object.entries(group)) {
      const canvas = make('canvas');
      const button = make('button', { type: 'button' }, canvas, make('span', { textContent: name }), make('small', { textContent: about }));
      button.onclick = () => {
        set[id] = value;
        changed(id);
      };
      tiles.push({ id, value, button, stars: createStars(canvas) });
      all.append(button);
    }
  }
  refresh();

  const canvas = make('canvas', { id: 'stars' });
  screen.prepend(canvas);
  const stars = createStars(canvas);
  const point = (e) => {
    const box = (many ? all : screen).getBoundingClientRect();
    const at = { x: ((e.clientX - box.left) / box.width) * 2 - 1, y: ((e.clientY - box.top) / box.height) * 2 - 1 };
    for (const s of [stars, ...tiles.map((t) => t.stars)]) Object.assign(s.pointer, at);
  };
  for (const e of [screen, all]) e.addEventListener('pointermove', point);
  const took = [];
  let toldAt = 0;
  return {
    /** The screen itself shows (not all the small ones). */
    get big() {
      return !many;
    },
    /** They arrive again. */
    restart() {
      began = performance.now();
    },
    step(now, since, phone) {
      const t = (now - began) / 1000;
      const pixel = phone ? 1 : 2 / Math.min(2, Math.max(1, devicePixelRatio));
      if (!many) {
        const ms = stars.draw(set, t, since, now, pixel);
        if (ms && t > arrivalSeconds(set) + 3) took.push(ms);
        if (took.length > 40) took.shift();
      } else
        for (const s of tiles) {
          // (Each arrival plays again after a pause; the others are there from the start.)
          const mine = { ...set, arrive: 'fade', after: 'twinkle', connect: 'none', shooting: 0, [s.id]: s.value };
          s.stars.draw(mine, s.id === 'arrive' ? t % (arrivalSeconds(mine) + 2.5) : t + 10, -1, now, 1);
        }
      if (now - toldAt > 1000 && took.length) {
        toldAt = now;
        const ms = took.reduce((a, b) => a + b) / took.length;
        cost.textContent = `Here, drawing them takes ${ms.toFixed(2)} ms, ${set.fps} times a second.`;
      }
    },
  };
}
