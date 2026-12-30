// The Command Center's window: a console with every brief message, and what its card holds today. The words are copies of the
// game's (2026-12-29); the station and its messages are made up.
import { el, makeChoices } from './choices.js';

const KINDS = {
  defence: { en: 'Defense', fr: 'Défense', colour: '#ffd24a' },
  research: { en: 'Research', fr: 'Recherche', colour: '#c8a0ff' },
  recovery: { en: 'Recovery', fr: 'Rétablissement', colour: '#7dff8a' },
  weather: { en: 'Weather', fr: 'Météo', colour: '#a8c8ff' },
  station: { en: 'Station', fr: 'Station', colour: '#5ff4ff' },
};
/** Spin, time of day (0 to 100), kind, English, French, and whether it's a warning. */
const LOG = [
  [18, 31.2, 'station', 'Command Center deployed', 'Centre de contrôle déployé'],
  [18, 44.0, 'research', 'Chip finished: Cluster Chip', 'Puce terminée : Puce de réseau'],
  [18, 71.9, 'defence', 'Slime: 4 sectors', 'Blob : 4 secteurs', 1],
  [19, 2.6, 'defence', 'Resonance 2: 600 energy a shot, 1 in 4 hits twice', "Résonance 2 : 600 d'énergie par tir, 1 sur 4 touche double"],
  [19, 20.3, 'research', 'Research complete: Geothermal Power', 'Recherche terminée : Énergie géothermique'],
  [19, 38.8, 'weather', 'Heatwave: 3 buildings overheating', 'Canicule : 3 bâtiments en surchauffe', 1],
  [19, 60.1, 'station', 'Not enough Water: 2 buildings off', "Réserve vide : Eau. 2 bâtiments à l'arrêt", 1],
  [19, 63.7, 'weather', 'Rain: washing slime away', 'Pluie : le blob est lessivé'],
  [20, 8.5, 'defence', 'Observation logged: cut off from its vent, slime withers', 'Observation notée : coupé de sa source, le blob dépérit'],
  [20, 9.1, 'station', 'Building recovered: Mine. The slime let go', 'Bâtiment récupéré : Mine. Le blob a lâché prise'],
  [20, 41.4, 'research', 'New chip slot: Solar Panels', 'Nouvel emplacement : Panneaux solaires'],
  [20, 77.0, 'weather', 'Extreme cold: 5 buildings slowed', 'Froid extrême : 5 bâtiments ralentis', 1],
  [21, 15.2, 'research', 'Research complete: Water Treatment', "Recherche terminée : Traitement de l'eau"],
  [21, 33.9, 'defence', 'Slime vent sealed: the outlet is closed, but there\'s slime below', 'Source de blob scellée : la sortie est fermée, mais il reste du blob dessous'],
  [21, 58.6, 'recovery', "A lake is clean again: 3 of the planet's 41 lakes and oceans are clean", 'Un lac est redevenu propre : 3 des 41 lacs et océans de la planète sont propres'],
  [21, 90.3, 'defence', 'Stalemate: the slime takes 62% of our energy', 'Impasse : le blob absorbe 62 % de notre énergie', 1],
  [22, 11.7, 'research', 'Chip finished: Capacitor Chip', 'Puce terminée : Puce condensateur'],
  [22, 40.5, 'defence', 'Resonance 3: 450 energy a shot, 1 in 4 hits twice', "Résonance 3 : 450 d'énergie par tir, 1 sur 4 touche double"],
  [22, 72.3, 'recovery', 'Atmosphere 25% restored', 'Atmosphère rétablie à 25 %'],
];
const MORE = [
  ['research', 'Research complete: Soil Ecology', 'Recherche terminée : Écologie des sols'],
  ['defence', 'Slime: 11 sectors', 'Blob : 11 secteurs', 1],
  ['recovery', "A lake is clean again: 4 of the planet's 41 lakes and oceans are clean", 'Un lac est redevenu propre : 4 des 41 lacs et océans de la planète sont propres'],
  ['weather', 'Cold snap in 60s', 'Vague de froid dans 60 s', 1],
  ['station', 'Building recovered: Solar Panel. The slime let go', 'Bâtiment récupéré : Panneau solaire. Le blob a lâché prise'],
];
const WORDS = {
  en: {
    name: 'Command Center', close: 'Close', hp: 'Hit points 350/350', spin: 'Spin', short: 'S', point: '.',
    resonance: 'Slime resonance 3 · 312/800 · 450 energy a shot', laser: 'Laser:', on: 'on', off: 'paused',
    aboard: 'Aboard the orbiter', rooms: ['Telemetry', 'Cortex'], protocol: 'Protocol',
    next: 'Next: build a Lake Restorer on the shore of a lake that\'s still dirty. A small one clears within a few spins.',
    tip: 'Tip:', another: 'Next tip', tips: ['Daylight stops the slime from spreading.', 'Only a Climate Regulator protects buildings from heatwaves and cold snaps.', "The planet's recovery, research, chips and opened slots are kept, however an expedition ends."],
    stalemate: ['Stalemate', 'Neither we nor the slime can gain ground here. I recommend ending this expedition.', 'Our data is worth 34 Telemetry, and 2 Command Centers are ready. Our research and chips are safe aboard the orbiter.', "Good thing we're more stubborn than the slime."], end: 'End expedition', keep: 'Keep going',
    none: 'No messages of these kinds.', newer: (n) => `${n} new ▾`, open: 'Open the console', back: 'Back to the planet',
  },
  fr: {
    name: 'Centre de contrôle', close: 'Fermer', hp: 'Points de vie 350/350', spin: 'Rotation', short: 'R', point: ',',
    resonance: "Résonance blob 3 · 312/800 · 450 d'énergie par tir", laser: 'Laser :', on: 'actif', off: 'en pause',
    aboard: "À bord de l'orbiteur", rooms: ['Télémétrie', 'Cortex'], protocol: 'Protocole',
    next: "Prochaine étape : construire un Assainisseur de lac au bord d'un lac encore pollué. Un petit lac se nettoie en quelques rotations.",
    tip: 'Conseil :', another: 'Autre conseil', tips: ["La lumière du jour empêche le blob de s'étendre.", 'Seul un Régulateur climatique protège les bâtiments des canicules et des vagues de froid.', "Le rétablissement de la planète, les recherches, les puces et les emplacements ouverts sont conservés, quelle que soit la fin d'une expédition."],
    stalemate: ['Impasse', 'Ni nous ni le blob ne gagnons de terrain ici. Recommandation : terminer cette expédition.', "Nos données valent 34 de Télémétrie, et 2 Centres de contrôle sont prêts. Nos recherches et nos puces sont à l'abri dans l'orbiteur.", 'Heureusement, nous sommes plus tenaces que le blob.'], end: "Terminer l'expédition", keep: 'Continuer',
    none: 'Aucun message de ces catégories.', newer: (n) => `${n} de plus ▾`, open: 'Ouvrir la console', back: 'Retour à la planète',
  },
};
const PARTS = { laser: 'Laser', orbiter: 'Orbiter buttons', next: 'Next: suggestion', tips: 'Tips' };

const view = document.querySelector('#view');
const button = (text, onclick) => el('button', { type: 'button', textContent: text, onclick });

// What the pretend game remembers while the page is open.
let open = 'window'; // 'window', 'card' (what the small one shows first), or 'none'
let room = '';
let landing = false;
let laser = true;
let tip = 0;
let sent = 0;
const shown = Object.fromEntries(Object.keys(KINDS).map((k) => [k, true]));
/** Where the console is scrolled to (null: at the newest). */
let scrolled = null;
let unread = 0;
let typing = 0;
let now;

const stamp = ([spin, time]) => `${WORDS[now.language].short}${spin} · ${time.toFixed(1).replace('.', WORDS[now.language].point)}`;
const textOf = (m) => m[now.language === 'fr' ? 4 : 3];

function lineOf(m) {
  const line = el('div', { className: `line${m[5] ? ' warn' : ''}` }, el('time', { textContent: stamp(m) }), el('span', { textContent: textOf(m) }));
  line.style.setProperty('--kind', KINDS[m[2]].colour);
  return line;
}

function consoleOf() {
  const words = WORDS[now.language];
  const newestFirst = now.newest === 'top';
  const lines = el('div', { className: 'lines', tabIndex: 0 });
  const list = LOG.filter((m) => shown[m[2]]);
  if (newestFirst) list.reverse();
  lines.append(...(list.length ? list.map(lineOf) : [el('div', { className: 'none', textContent: words.none })]));
  const newer = button(words.newer(unread), () => {
    scrolled = null;
    unread = 0;
    draw();
  });
  newer.className = 'newer';
  newer.hidden = !unread;
  const screen = el('div', { className: `screen${now.crt === 'on' ? ' crt' : ''}${now.flicker > 0 ? ' flickers' : ''}` }, lines, el('div', { className: 'tube' }), newer);
  lines.onscroll = () => {
    const atNewest = newestFirst ? lines.scrollTop < 8 : lines.scrollHeight - lines.clientHeight - lines.scrollTop < 8;
    scrolled = atNewest ? null : lines.scrollTop;
    if (atNewest && unread) {
      unread = 0;
      newer.hidden = true;
    }
  };
  const filters = el('div', { className: 'filters' }, ...Object.entries(KINDS).map(([k, kind]) => {
    const b = el('button', { type: 'button', title: kind[now.language], onclick: () => {
      shown[k] = !shown[k];
      scrolled = null;
      draw();
    } }, el('i'), ...(now.labels === 'names' ? [kind[now.language]] : []));
    b.setAttribute('aria-pressed', shown[k]);
    b.setAttribute('aria-label', kind[now.language]);
    if (now.colours === 'kinds') b.style.setProperty('--square', kind.colour);
    return b;
  }));
  const box = el('div', { className: `console${now.letters === 'capitals' ? ' upper' : ''}${now.colours === 'kinds' ? ' coloured' : ''}` }, ...(now.filters === 'above' ? [filters, screen] : [screen, filters]));
  return { box, lines, newest: () => (newestFirst ? lines.firstElementChild : lines.lastElementChild) };
}

function partsOf() {
  const words = WORDS[now.language];
  const goAboard = (name) => {
    room = name;
    draw();
  };
  const make = {
    laser: () => {
      const mode = el('b', { textContent: laser ? words.on : words.off, className: laser ? '' : 'off' });
      const b = el('button', { type: 'button', onclick: () => {
        laser = !laser;
        draw();
      } }, `${words.laser} `, mode);
      return el('div', { className: 'part laser' }, b, el('span', { className: 'dim', textContent: words.resonance }));
    },
    orbiter: () => el('div', { className: 'part' }, el('div', { className: 'dim', textContent: words.aboard }), el('div', { className: 'buttons' }, ...words.rooms.map((r) => button(r, () => goAboard(r))), button(words.protocol, () => {}))),
    next: () => el('div', { className: 'part', textContent: words.next }),
    tips: () => el('div', { className: 'part tip' }, el('span', { textContent: `${words.tip} ${words.tips[tip % words.tips.length]}` }), button(words.another, () => {
      tip++;
      draw();
    })),
  };
  let order = now.order.split(',');
  const parts = [];
  if (now.station === 'stalemate') {
    // (As today: the advice takes the place of the suggestion and the tip.)
    const [title, ...lines] = words.stalemate;
    parts.push(el('div', { className: 'part advice' }, el('div', { className: 'advice-title', textContent: title }), ...lines.map((l) => el('p', { textContent: l })), el('div', { className: 'buttons' }, button(words.end, () => {}), button(words.keep, () => {}))));
    order = order.filter((p) => p !== 'next' && p !== 'tips');
  }
  return el('div', { className: 'parts' }, ...parts, ...order.map((p) => make[p]()));
}

function draw() {
  clearInterval(typing);
  const words = WORDS[now.language];
  view.dataset.screen = now.screen;
  const set = (name, value) => view.style.setProperty(`--${name}`, value);
  set('width', `${now.width}px`);
  set('lines', now.lines);
  set('font', `${now.font}px`);
  set('solid', now.solid / 100);
  set('scan', now.scan / 100);
  set('stripes', now.stripes / 100);
  set('glow', now.glow);
  set('fringe', `${now.fringe}px`);
  set('corners', now.corners / 100);
  set('band', now.band / 100);
  set('flicker', now.flicker / 100);

  const at = (name, x, y, onclick) => {
    const b = el('button', { type: 'button', onclick, ariaLabel: name, tabIndex: onclick ? 0 : -1 }, el('img', { src: `./art/${name}.png`, alt: '' }));
    b.style.left = `calc(50% + ${x * 96}px)`;
    b.style.top = `calc(50% + ${y * 96}px)`;
    return b;
  };
  const map = el('div', { className: `map${landing ? ' down' : ''}` },
    at('command-module', 0, 0, () => {
      open = now.opens;
      draw();
    }),
    at('mine', -2, -1), at('solar-panel', 2, -2), at('water-generator', 3, 1), at('bio-generator', -3, 2), at('research-lab', 1, 3), at('solar-panel', -1, -3));
  landing = false;

  if (room) {
    const back = button(words.back, () => {
      room = '';
      landing = true;
      draw();
    });
    view.replaceChildren(map, el('div', { className: 'room' }, el('h1', { textContent: room }), el('img', { src: './art/orbiter.png', alt: '' }), back));
    return;
  }
  if (open === 'none') return view.replaceChildren(map);
  const last = LOG.at(-1);
  const spinNow = `${words.spin} ${last[0]} · ${last[1].toFixed(1).replace('.', words.point)}`;
  if (open === 'card') {
    view.replaceChildren(map, el('div', { className: 'small-card' }, el('b', { textContent: words.name }), el('div', { textContent: words.hp }), el('div', { className: 'dim', textContent: spinNow }), button(words.open, () => {
      open = 'window';
      draw();
    })));
    return;
  }
  const { box, lines, newest } = consoleOf();
  const head = el('div', { className: 'head' }, el('img', { src: './art/command-module.png', alt: '' }), el('div', {}, el('b', { textContent: words.name }), el('div', { className: 'dim', textContent: `${words.hp} · ${spinNow}` })), button(words.close, () => {
    open = 'none';
    draw();
  }));
  const frame = el('div', { className: 'window' }, head, el('div', { className: 'inside' }, box, partsOf()));
  frame.dataset.place = now.place;
  view.replaceChildren(map, frame);
  cutHole(frame, box.querySelector('.screen'));
  lines.scrollTop = scrolled ?? (now.newest === 'top' ? 0 : lines.scrollHeight);
  if (fresh && scrolled === null && now.types === 'types' && shown[LOG.at(-1)[2]]) typeOut(newest(), lines);
  fresh = false;
}

/** The window is opaque, but not behind the console: there the planet shows through as much as the console lets it. */
function cutHole(frame, screen) {
  const f = frame.getBoundingClientRect();
  const s = screen.getBoundingClientRect();
  const [l, t, r, b] = [s.left - f.left - 1, s.top - f.top - 1, s.right - f.left - 1, s.bottom - f.top - 1].map(Math.round);
  // (Four plain strips around it.)
  const strip = (x, y, w, h) => `linear-gradient(#10141c, #10141c) ${x}px ${y}px / ${Math.max(0, w)}px ${Math.max(0, h)}px no-repeat`;
  frame.style.background = [strip(0, 0, f.width, t), strip(0, b, f.width, f.height - b), strip(0, t, l, b - t), strip(r, t, f.width - r, b - t)].join(', ');
}

/** The newest message types itself out. */
let fresh = false;
function typeOut(line, lines) {
  const words = line.querySelector('span');
  const text = words.textContent;
  let n = 0;
  const cursor = el('i', { className: 'cursor' });
  words.replaceChildren('', cursor);
  typing = setInterval(() => {
    n += 2;
    words.replaceChildren(text.slice(0, n), ...(n < text.length ? [cursor] : []));
    if (now.newest !== 'top' && scrolled === null) lines.scrollTop = lines.scrollHeight;
    if (n >= text.length) clearInterval(typing);
  }, 25);
}

document.querySelector('#message').onclick = () => {
  const [spin, time] = LOG.at(-1);
  const t = Math.round((time + 6.4) * 10) / 10;
  LOG.push([t >= 100 ? spin + 1 : spin, Math.round((t % 100) * 10) / 10, ...MORE[sent++ % MORE.length]]);
  if (scrolled !== null) unread++;
  fresh = true;
  open = 'window';
  room = '';
  draw();
};
document.querySelector('#again').onclick = () => {
  open = 'none';
  room = '';
  draw();
};
new ResizeObserver(() => {
  const frame = view.querySelector('.window');
  if (frame) cutHole(frame, frame.querySelector('.screen'));
}).observe(view);

/** Every order the four parts can be in: { 'laser,orbiter,next,tips': 'Laser, Orbiter buttons, ...' }. */
const orders = (left, first = []) => (left.length ? left.flatMap((p) => orders(left.filter((q) => q !== p), [...first, p])) : [first]);
const ORDERS = Object.fromEntries(orders(Object.keys(PARTS)).map((o) => [o.join(), o.map((p) => PARTS[p]).join(', ')]));

function drawOrder(choices) {
  const order = choices.order.split(',');
  const move = (i, by) => {
    const next = [...order];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    made.set('order', next.join());
    // (Keeps the keyboard on the part just moved.)
    document.querySelectorAll('#order li')[i + by].querySelector('button:not(:disabled)').focus();
  };
  document.querySelector('#order').replaceChildren(...order.map((p, i) => {
    const arrow = (sign, by, name) => el('button', { type: 'button', textContent: sign, ariaLabel: `${PARTS[p]}: ${name}`, disabled: !order[i + by], onclick: () => move(i, by) });
    return el('li', {}, el('span', { textContent: PARTS[p] }), arrow('▴', -1, 'up'), arrow('▾', 1, 'down'));
  }));
}

let opens;
const made = makeChoices({
  title: 'Command Center window',
  folder: 'previews/command-center',
  changed: (choices) => {
    now = choices;
    // (Another way to open it: shows what a click on the building does.)
    if (opens && opens !== now.opens) open = now.opens;
    opens = now.opens;
    drawOrder(choices);
    draw();
  },
  choices: {
    order: { group: 'The window', title: 'Order', first: 'tips,next,laser,orbiter', options: ORDERS, own: true },
    place: { title: 'Console (computer)', first: 'top', options: { top: 'Above the rest', bottom: 'Below the rest', side: 'Beside the rest' } },
    opens: { title: 'Clicking the Command Center', first: 'window', options: { window: 'Opens the window', card: 'Shows a small card first' } },
    width: { title: 'Width (computer)', first: 680, min: 480, max: 900, step: 20, unit: ' px' },
    lines: { group: 'The console', title: 'Lines in view', first: 16, min: 5, max: 20, step: 1 },
    font: { title: 'Text size', first: 11, min: 10, max: 16, step: 1, unit: ' px' },
    letters: { title: 'Letters', first: 'capitals', options: { capitals: 'Capitals, like the startup console', normal: 'Normal' } },
    newest: { title: 'Newest message', first: 'bottom', options: { bottom: 'At the bottom', top: 'At the top' } },
    types: { title: 'New messages', first: 'whole', options: { types: 'Type themselves out', whole: 'Appear whole' } },
    colours: { title: 'Colours', first: 'cyan', options: { cyan: 'Cyan, warnings orange', kinds: 'One for each kind' } },
    solid: { title: 'How solid its background is', first: 70, min: 50, max: 100, step: 1, unit: '%' },
    filters: { group: 'The filter squares', title: 'Place', first: 'above', options: { above: 'Above the console', below: 'Below the console' } },
    labels: { title: 'Labels', first: 'names', options: { names: 'Names beside them', none: 'Only when pointed at' } },
    crt: { group: 'CRT screen (the switch in Options)', title: 'CRT screen', first: 'on', options: { on: 'On', off: 'Off' } },
    scan: { title: 'Scanlines', first: 14, min: 0, max: 70, step: 2, unit: '%' },
    stripes: { title: 'Colour stripes', first: 20, min: 0, max: 60, step: 2, unit: '%' },
    glow: { title: 'Glow', first: 5, min: 0, max: 16, step: 1, unit: ' px' },
    fringe: { title: 'Colour fringes', first: 0.4, min: 0, max: 2, step: 0.1, unit: ' px' },
    corners: { title: 'Dark corners', first: 65, min: 0, max: 90, step: 5, unit: '%' },
    band: { title: 'Rolling band', first: 8, min: 0, max: 25, step: 1, unit: '%' },
    flicker: { title: 'Flicker', first: 0, min: 0, max: 20, step: 1, unit: '%' },
    screen: { group: 'Only for this preview', title: 'Screen', first: 'computer', options: { computer: 'Computer', phone: 'iPhone 13' } },
    station: { title: 'The station is', first: 'well', options: { well: 'Doing well', stalemate: 'In a stalemate' } },
    language: { title: 'Language', first: 'en', options: { en: 'English', fr: 'French' } },
  },
});
