// The Research Laboratory's upgrade cards, in every state, with choices for how they look. The words, prices and pictures are
// copies of the game's (2026-12-29); chips at their first price.
import { el, makeChoices } from './choices.js';

const CHIPS = [
  { id: 'cluster', time: 60, cost: { energy: 800, metal: 600 }, en: ['Cluster Chip', '+8% output for each building of the same type touching it (up to 4)'], fr: ['Puce de réseau', "+8 % de production par bâtiment du même type qui le touche (jusqu'à 4)"] },
  { id: 'learning', time: 60, cost: { energy: 800, water: 600 }, en: ['Learning Chip', 'Learns +1% output a minute while fitted, up to 40%. Moving it starts it again'], fr: ["Puce d'apprentissage", "Apprend +1 % de production par minute une fois installée, jusqu'à 40 %. La déplacer remet tout à zéro"] },
  { id: 'armoured', time: 60, cost: { metal: 800, food: 600 }, en: ['Armoured Chip', '+100% hit points, -20% output'], fr: ['Puce blindée', '+100 % de points de vie, -20 % de production'] },
  { id: 'efficient', time: 60, cost: { metal: 800, water: 600 }, en: ['Efficient Chip', '-30% upkeep (chips save 75% at most), -10% output'], fr: ['Puce économe', "-30 % d'entretien (au plus 75 % avec toutes les puces), -10 % de production"] },
  { id: 'insulated', time: 60, cost: { metal: 700, food: 500 }, en: ['Cryophile Chip', "+60% output in the cold (below 0°). Doesn't protect against it"], fr: ['Puce cryophile', "+60 % de production dans le froid (sous 0°). N'en protège pas"] },
  { id: 'heatshield', time: 60, cost: { metal: 700, water: 500 }, en: ['Thermophile Chip', "+30% output in the heat (over 50°). Doesn't protect against it"], fr: ['Puce thermophile', "+30 % de production dans la chaleur (au-dessus de 50°). N'en protège pas"] },
  { id: 'capacitor', time: 60, cost: { energy: 900, metal: 800 }, en: ['Capacitor Chip', 'Salvagers only: drones fly 15% faster, and get +1 shot a flight when defending'], fr: ['Puce condensateur', 'Récupérateurs seulement : drones 15 % plus rapides, et +1 tir par vol en défense'] },
  { id: 'sentinel', time: 120, cost: { energy: 2500, metal: 2000 }, needs: { burned: [140, 300], expeditions: [1, 3] }, en: ['Sentinel Chip', 'Salvagers only: their drones can defend against the slime'], fr: ['Puce sentinelle', 'Récupérateurs seulement : leurs drones peuvent défendre contre le blob'] },
];
const TECHS = [
  { id: 'metal-depot', time: 60, cost: { metal: 700, energy: 600 }, en: ['Compressed Storage', '+50% storage for every resource'], fr: ['Stockage comprimé', '+50 % de stockage pour toutes les ressources'] },
  { id: 'geothermal-generator', time: 90, cost: { metal: 1200, energy: 800 }, en: ['Geothermal Power', 'Unlocks the Geothermal Generator'], fr: ['Énergie géothermique', 'Débloque la Centrale géothermique'] },
  { id: 'climate-regulator', time: 150, cost: { metal: 2500, energy: 2500, water: 800 }, en: ['Climate Engineering', 'Unlocks the Climate Regulator, which shelters buildings from heat and cold'], fr: ['Ingénierie climatique', 'Débloque le Régulateur climatique, qui protège les bâtiments de la chaleur et du froid'] },
  { id: 'air-scrubber', time: 150, cost: { metal: 2500, energy: 2500, water: 1000 }, en: ['Air Chemistry', "Unlocks the Air Scrubber, which cleans the planet's air"], fr: ["Chimie de l'air", "Débloque l'Épurateur d'air, qui assainit l'air de la planète"] },
  { id: 'salvager', time: 300, cost: { metal: 9000, energy: 7000, water: 2000, food: 1500 }, en: ['Drone Range III', 'Salvage drones reach further still'], fr: ['Portée des drones III', 'Les drones de récupération vont toujours plus loin'] },
  { id: 'lake-restorer', time: 480, cost: { metal: 30000, energy: 30000, water: 15000, food: 10000 }, en: ['Circulation', "Lake Restorers use a sea's own currents: large waters clear far faster, an ocean almost like a lake"], fr: ['Circulation', "Les Assainisseurs de lac exploitent les courants : les grandes étendues d'eau se nettoient bien plus vite, un océan presque comme un lac"] },
];
const WORDS = {
  en: { title: 'Research Laboratory', close: 'Close (L)', chips: 'Chip Fabrication', pick: 'Pick a chip to make. The lab makes one at a time.', busy: 'Making: Cluster Chip (0:24 left)', techs: 'Technologies', once: 'Researched once, to unlock something new.', burned: 'Slime burned', expeditions: 'Expeditions', storage: 'Needs more storage', needs: ([b, ofB], [e, ofE]) => `Needs ${ofB} slime sectors burned (${b}) and ${ofE} expeditions of at least a spin (${e})` },
  fr: { title: 'Laboratoire de recherche', close: 'Fermer (L)', chips: 'Fabrication de puces', pick: 'Choisir une puce à fabriquer. Le laboratoire en fabrique une à la fois.', busy: 'En fabrication : Puce de réseau (encore 0:24)', techs: 'Technologies', once: 'Une seule recherche suffit pour débloquer une nouveauté.', burned: 'Blob brûlé', expeditions: 'Expéditions', storage: 'Stockage insuffisant', needs: ([b, ofB], [e, ofE]) => `Requiert ${ofB} secteurs de blob brûlés (${b}) et ${ofE} expéditions d'au moins une rotation (${e})` },
};
// What the pretend station has, and the most it can hold.
const STORES = {
  little: { have: { energy: 500, metal: 650, water: 300, food: 200 }, cap: 2400 },
  middle: { have: { energy: 1800, metal: 2500, water: 1400, food: 1400 }, cap: 4200 },
  plenty: { have: { energy: 60000, metal: 60000, water: 60000, food: 60000 }, cap: 60000 },
};

const picture = (name, className) => el('img', { src: `./pictures/${name}.png`, alt: '', className });
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const short = (n) => (n < 1000 ? String(n) : `${Math.round(n / 100) / 10}K`);

/** One card. `station`: { have, cap }; `busy`: the lab is making something else; `met`: its requirements count as met. */
function card(item, now, { have, cap }, busy, met = false) {
  const words = WORDS[now.language];
  const [name, effect] = item[now.language];
  const needs = !met && item.needs;
  const lines = Object.entries(item.cost);
  const tooBig = lines.some(([, n]) => n > cap);
  const ready = !busy && !needs && lines.every(([r, n]) => n <= have[r]);

  const price = el('span', { className: 'price' }, ...lines.map(([r, n]) => el('span', { className: n > cap ? 'short over-cap' : n > have[r] ? 'short' : '' }, picture(r, 'res'), short(n))));
  const time = el('span', { className: 'time', textContent: clock(item.time) });
  const cost = el('div', { className: 'cost' }, price, ...(now.time === 'cost' ? [time] : []));
  const title = el('div', { className: 'name' }, el('b', { textContent: name }), ...(now.time === 'title' ? [time] : []));
  const about = el('div', { className: 'about', textContent: effect });
  const extra = [];
  if (now.time === 'own') extra.push(time);
  if (tooBig && now.storage === 'words') extra.push(el('div', { className: 'needs', textContent: words.storage }));
  if (needs) {
    if (now.needs === 'words') extra.push(el('div', { className: 'needs', textContent: words.needs(needs.burned, needs.expeditions) }));
    else for (const k of ['burned', 'expeditions']) {
      const [n, of] = needs[k];
      const bar = el('span', { className: 'bar' }, el('i'));
      bar.firstChild.style.width = `${(100 * n) / of}%`;
      extra.push(el('div', { className: 'needs need-line' }, el('span', { textContent: words[k] }), bar, el('span', { textContent: `${n} / ${of}` })));
    }
  }
  const body = el('div', { className: 'body' }, title, ...(now.order === 'title' ? [cost, about, ...extra] : [about, ...extra, cost]));
  return el('div', { className: `card ${ready ? 'ready' : 'not-ready'}` }, picture(item.id, 'icon'), body);
}

function show(now) {
  const root = document.querySelector('#view');
  Object.assign(root.dataset, { dim: now.dim, order: now.order, edge: now.edge, screen: now.screen });
  const set = (name, value) => root.style.setProperty(`--${name}`, value);
  set('columns', now.screen === 'phone' ? 1 : now.columns);
  set('icon', `${now.icon}px`);
  set('title-size', `${now.titleSize}px`);
  set('text-size', `${now.textSize}px`);
  set('cost-size', `${now.costSize}px`);
  set('pad', `${now.pad}px`);
  set('gap', `${now.gap}px`);
  set('dimmed', 1 - now.dimmed / 100);
  set('short', now.shortColour);
  set('needs', now.needsColour);

  const words = WORDS[now.language];
  const [cluster, , , , , , , sentinel] = CHIPS;
  const [storage, , , , range] = TECHS;
  const { little, middle, plenty } = STORES;
  const states = [
    ['Ready to research', card(cluster, now, plenty, false)],
    ["Can't afford it yet", card(storage, now, { ...little, cap: 4200 }, false)],
    ['Costs more than storage holds', card(range, now, middle, false)],
    ['Requirements not met', card(sentinel, now, plenty, false)],
    ['Both: not met, and too expensive', card(sentinel, now, middle, false)],
    ['The lab is busy', card(cluster, now, plenty, true)],
  ];
  document.querySelector('#states').replaceChildren(...states.map(([name, c]) => el('figure', {}, el('figcaption', { textContent: name }), c)));

  const busy = now.busy === 'busy';
  const list = (items) => el('div', { className: 'cards' }, ...items.map((i) => card(i, now, STORES[now.store], busy)));
  document.querySelector('#window').replaceChildren(
    el('div', { className: 'head' }, el('b', { textContent: words.title }), el('span', { className: 'close', textContent: words.close })),
    el('h3', { textContent: words.chips }),
    el('div', { className: 'about', textContent: busy ? words.busy : words.pick }),
    list(CHIPS),
    el('h3', { textContent: words.techs }),
    el('div', { className: 'about', textContent: words.once }),
    list(TECHS),
  );
}

const LOOKS = 'The cards';
const TRY = 'Only for this preview';
makeChoices({
  title: 'Upgrade cards',
  folder: 'previews/upgrade-cards',
  changed: show,
  choices: {
    columns: { group: LOOKS, title: 'Cards in a row (computer)', first: '2', options: { 1: '1', 2: '2', 3: '3' } },
    order: { title: 'Cost', first: 'title', options: { title: 'Under the title', bottom: 'Along the bottom edge' } },
    time: { title: 'Research time', first: 'cost', options: { cost: 'After the cost', title: 'Right of the title', own: 'On its own line' } },
    dim: { title: "Dimmed when you can't start it", first: 'some', options: { all: 'The whole card (today)', some: 'Picture, title and description', none: 'Nothing' } },
    dimmed: { title: 'How much it dims', first: 50, min: 0, max: 80, step: 5, unit: '%' },
    edge: { title: 'Edge of a card you can start', first: 'cyan', options: { none: 'Like the others (today)', cyan: 'Cyan, like the build bar', green: 'Green' } },
    needs: { title: 'Requirements', first: 'bars', options: { words: 'A sentence (today)', bars: 'Progress bars' } },
    needsColour: { title: 'Colour of the requirements', first: '#ffb050', options: { '#ffb050': 'Orange (today)', '#ffd24a': 'Yellow', '#c0cad6': 'Grey' } },
    shortColour: { title: "Colour of a cost you can't pay", first: '#ff8080', options: { '#ff8080': 'Red (today)', '#ffb050': 'Orange', '#ff5a5a': 'Stronger red' } },
    storage: { title: 'Costs more than storage holds', first: 'words', options: { line: 'Dotted underline (today)', words: 'Underline and words' } },
    icon: { title: 'Picture', first: 40, min: 24, max: 64, step: 8, unit: ' px' },
    titleSize: { title: 'Title', first: 14, min: 11, max: 18, step: 1, unit: ' px' },
    costSize: { title: 'Cost', first: 13, min: 10, max: 18, step: 1, unit: ' px' },
    textSize: { title: 'Description', first: 13, min: 10, max: 16, step: 1, unit: ' px' },
    pad: { title: 'Space inside a card', first: 8, min: 4, max: 16, step: 1, unit: ' px' },
    gap: { title: 'Space between cards', first: 8, min: 2, max: 16, step: 1, unit: ' px' },
    screen: { group: TRY, title: 'Screen', first: 'computer', options: { computer: 'Computer', phone: 'iPhone 13' } },
    store: { title: 'The station has', first: 'middle', options: { little: 'Little', middle: 'Some', plenty: 'Plenty' } },
    busy: { title: 'The lab is', first: 'free', options: { free: 'Free', busy: 'Making a chip' } },
    language: { title: 'Language', first: 'en', options: { en: 'English', fr: 'French' } },
  },
});
