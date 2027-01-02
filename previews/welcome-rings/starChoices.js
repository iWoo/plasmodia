// The settings on the right (the words, the signals and the stars), the switch between the chosen one and all, and the button that copies them.
import { smooth } from './rings.js';
import { LIFE, WHEN, paintSignal } from './signals.js';
import { AFTER, ARRIVE, CONNECT, arrivalSeconds, createStars } from './stars.js';

const KEPT = 'plasmodia.preview.welcomeStars';
const PLANET = 'Plasmodia';
/** The two lines at the top: [name, about, first line, second line]. {planet} turns white, and grows into the title later. */
const WORDS = {
  fixed: ['Fixed orbit', 'Says what geostationary means, in plainer words.', 'Connecting to Recovery Orbiter', 'in fixed orbit above {planet}'],
  geo: ['Geostationary, of the orbiter', 'Keeps the word, and it now clearly belongs to the orbiter.', 'Connecting to Recovery Orbiter', 'geostationary over {planet}'],
  ansible: ['Ansible link', 'Goes with the line “Ansible signal: searching” below.', 'Opening Ansible link', 'to the orbiter above {planet}'],
  hailing: ['Hailing', 'Short, like a radio call.', 'Hailing Recovery Orbiter', 'on station above {planet}'],
  awaits: ['The orbiter is waiting', 'The orbiter is already there. The link is up to you.', 'Recovery Orbiter awaits uplink', 'in orbit around {planet}'],
  now: ['The game before', '', 'Recovery Orbiter now holding', 'geostationary around {planet}'],
};
/** [name, label, options or [low, high, step, unit], suggested, when it counts]. */
const SETTINGS = [
  ['words', 'The words at the top', WORDS, 'geo'],
  ['sigLife', 'Signals: how they look', LIFE, 'ripple'],
  ['sigWhen', 'Signals: when they appear', WHEN, 'after'],
  ['sigFade', 'Signals: seconds each takes to fade in', [0, 5, 0.1, ' s'], 2.5],
  ['sigPulse', 'Signals: seconds from one swell to the next', [0.8, 8, 0.1, ' s'], 5, (s) => s.sigLife !== 'flicker'],
  ['sigDepth', 'Signals: how far they dim in between', [0, 1, 0.05, '%'], 0.7, (s) => s.sigLife !== 'flicker'],
  ['sigGlow', 'Signals: how strong the glow is', [0, 1, 0.05, '%'], 0.25, (s) => s.sigLife !== 'flicker'],
  ['sigSize', 'Signals: how far the glow reaches (1: the ring of specks)', [1, 5, 0.1, '×'], 5, (s) => s.sigLife !== 'flicker'],
  ['sigFps', 'Signals: drawings a second (higher: smoother)', [2, 60, 1, ''], 30, (s) => s.sigLife !== 'flicker'],
  ['sigMelt', 'Signals: how often each speck moves, times a second', [0.2, 12, 0.2, ''], 2, (s) => ['pulse', 'ripple'].includes(s.sigLife)],
  ['arrive', 'Stars: how they arrive', ARRIVE, 'warp'],
  ['warpSeconds', 'Warp: seconds until they stop', [0.5, 5, 0.1, ' s'], 5, (s) => s.arrive === 'warp'],
  ['warpFar', 'Warp: how fast it starts', [3, 60, 1, ''], 60, (s) => s.arrive === 'warp'],
  ['warpTrail', 'Warp: how long the streaks are', [0, 0.5, 0.01, ' s'], 0.1, (s) => s.arrive === 'warp'],
  ['spinSeconds', 'Long exposure: seconds until it stops', [1, 12, 0.5, ' s'], 5, (s) => s.arrive === 'spin'],
  ['spinAngle', 'Long exposure: how far they turn', [20, 720, 10, '°'], 200, (s) => s.arrive === 'spin'],
  ['spinTrail', 'Long exposure: how long the arcs are', [0.1, 3, 0.1, ' s'], 1, (s) => s.arrive === 'spin'],
  ['after', 'Stars: what they do afterwards', AFTER, 'twinkle'],
  ['speed', 'Afterwards: speed, or strength for the pointer (slow turn at 1: once round in 5 minutes)', [0.2, 6, 0.2, '×'], 1, (s) => !['still', 'twinkle'].includes(s.after)],
  ['trail', 'Afterwards: a trace behind each star', [0, 10, 0.5, ' s'], 0, (s) => ['turn', 'drift', 'approach'].includes(s.after)],
  ['twinkle', 'Stars: how much they twinkle (in orbit: 30%)', [0, 1, 0.05, '%'], 0.8, (s) => s.after !== 'still'],
  ['shooting', 'A shooting star about every (0: none)', [0, 60, 2, ' s'], 0],
  ['connect', 'Stars: when you connect', CONNECT, 'none'],
  ['moves', 'Stars: how they move', { smooth: ['Smoothly', ''], steps: ['Pixel by pixel', ''] }, 'steps'],
  ['fps', 'Drawings a second, once they have arrived (fewer is lighter on phones)', [5, 60, 5, ''], 20],
];
const make = (tag, more = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), more);
  e.append(...kids);
  return e;
};
const says = ([, , range], v) => (Array.isArray(range) ? (range[3] === '%' ? `${Math.round(v * 100)}%` : `${v}${range[3]}`) : range[v][0]);

/** `box`: where the settings go; `show`: the switch; `all`: the small ones; `screen`: the big one; `replay`: starts it again. */
export function createStarChoices({ rings, box, show, all, screen, replay }) {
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
    if (['arrive', 'sigWhen', 'sigFade'].includes(id) || /^(warp|spin)/.test(id)) replay();
  }
  const hail = [...rings.root.querySelectorAll('.rings-hail > div')].slice(1);
  /** The words, in the screen or a small one. */
  const write = (lines, [, , ...words]) => words.forEach((w, n) => lines[n].replaceChildren(...w.split('{planet}').flatMap((part, i) => (i ? [make('em', { textContent: PLANET }), part] : [part]))));
  function refresh() {
    if (!document.body.classList.contains('lost')) write(hail, WORDS[set.words]);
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
  const copy = make('button', { type: 'button', id: 'copyStars', textContent: 'Copy my choices for Claude' });
  const back = make('button', { type: 'button', textContent: 'Back to the suggestions' });
  back.onclick = () => {
    for (const [id, , , v] of SETTINGS) set[id] = v;
    changed('arrive');
  };
  copy.onclick = async () => {
    const lines = SETTINGS.filter(([, , , , counts]) => !counts || counts(set)).map((s) => `- ${s[1]}: ${says(s, set[s[0]])}${s[0] === 'words' ? ` (“${WORDS[set.words].slice(2).join(' / ').replace('{planet}', PLANET)}”)` : ''}${set[s[0]] === s[3] ? '' : ` (suggested: ${says(s, s[3])})`}`);
    const text = `Welcome screen: words, signals and stars (previews/welcome-rings), my choices:\n${lines.join('\n')}`;
    try {
      await navigator.clipboard.writeText(text);
      copy.textContent = 'Copied!';
      setTimeout(() => (copy.textContent = 'Copy my choices for Claude'), 2500);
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
  for (const [id, group, title] of [['words', WORDS, 'The words'], ['sigLife', LIFE, 'The signals: a weak one, and the real one'], ['arrive', ARRIVE, 'How the stars arrive'], ['after', AFTER, 'What the stars do afterwards']]) {
    all.append(make('h2', { textContent: title }));
    for (const [value, [name, about]] of Object.entries(group)) {
      const canvas = make(id === 'words' ? 'div' : 'canvas', { className: id === 'words' ? 'say' : '' });
      if (id === 'words') {
        canvas.append(make('div'), make('div'));
        write(canvas.children, group[value]);
      }
      const button = make('button', { type: 'button' }, canvas, make('span', { textContent: name }), make('small', { textContent: about }));
      button.onclick = () => {
        set[id] = value;
        changed(id);
      };
      tiles.push({ id, value, button, canvas, stars: id === 'arrive' || id === 'after' ? createStars(canvas) : null });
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
    for (const s of [stars, ...tiles.flatMap((t) => t.stars ?? [])]) Object.assign(s.pointer, at);
  };
  for (const e of [screen, all]) e.addEventListener('pointermove', point);
  /** A weak signal and the real one, side by side, fading in again now and then. */
  function small({ canvas: c, value }, t) {
    const [w, h] = [Math.ceil(c.clientWidth / 2), Math.ceil(c.clientHeight / 2)];
    if (c.width !== w || c.height !== h) Object.assign(c, { width: w, height: h });
    const g = c.getContext('2d');
    g.clearRect(0, 0, w, h);
    const here = smooth(Math.min(1, (t % (set.sigFade + 12)) / Math.max(0.01, set.sigFade)));
    for (const [x, p, seed] of [[0.3, 0.24, 5], [0.7, 0.55, 42]]) paintSignal(g, 'static', w * x, h / 2, p, t, seed, here, { ...set, sigLife: value });
    g.globalAlpha = 1;
  }
  const took = [];
  let toldAt = 0;
  return {
    /** The screen itself shows (not all the small ones). */
    get big() {
      return !many;
    },
    /** What the search needs to know (signals.js). */
    get signals() {
      return { ...set, arrived: arrivalSeconds(set) };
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
          if (s.id === 'sigLife') small(s, t);
          if (!s.stars) continue;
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
