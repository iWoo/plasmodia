import { SIPHONS, SIZE, pixels } from './siphons.js';

const $ = (id) => document.getElementById(id);
const load = async (name) => {
  const img = new Image();
  img.src = new URL(`./art/${name}.png`, import.meta.url).href;
  await img.decode();
  return img;
};
const canvasOf = (size) => Object.assign(document.createElement('canvas'), { width: size, height: size });

const now = canvasOf(SIZE);
now.getContext('2d').drawImage(await load('thermal-siphon'), 0, 0);
const choices = [
  ...SIPHONS.map((siphon) => {
    const canvas = canvasOf(SIZE);
    canvas.getContext('2d').putImageData(new ImageData(pixels(siphon), SIZE, SIZE), 0, 0);
    return { ...siphon, canvas };
  }),
  { id: 'now', name: 'The first one', about: 'The stand-in made with the building, to compare: four legs, and not quite even.', canvas: now },
];
let picked = choices[0];

// The station: S is the chosen Siphon.
const NAMES = { a: 'air-scrubber', l: 'lake-restorer', c: 'climate-regulator', r: 'research-lab', m: 'salvager-metal', g: 'geothermal-generator' };
const STATION = ['a.S.g..', '.r.cS.m', 'S.l.a.S'];
const art = Object.fromEntries(await Promise.all(Object.entries(NAMES).map(async ([key, name]) => [key, await load(name)])));
const soil = await load('soil');

function draw() {
  for (const button of $('cards').children) {
    button.classList.toggle('picked', button.dataset.id === picked.id);
    button.setAttribute('aria-pressed', String(button.dataset.id === picked.id));
  }
  const view = $('view');
  view.width = STATION[0].length * SIZE;
  view.height = STATION.length * SIZE;
  const g = view.getContext('2d');
  STATION.forEach((row, y) =>
    [...row].forEach((key, x) => {
      g.drawImage(soil, 0, 0, SIZE, SIZE, x * SIZE, y * SIZE, SIZE, SIZE);
      const picture = key === 'S' ? picked.canvas : art[key];
      if (picture) g.drawImage(picture, x * SIZE, y * SIZE);
    }),
  );
  const tile = Number($('zoom').value);
  view.style.width = `${STATION[0].length * tile}px`;
  $('size').textContent = `${tile} px`;
  $('text').textContent = `Thermal Siphon (previews/thermal-siphon), my choice:\n- Picture: ${picked.name} (${picked.id})`;
}

for (const choice of choices) {
  const button = document.createElement('button');
  button.dataset.id = choice.id;
  const name = Object.assign(document.createElement('strong'), { textContent: choice.name });
  const about = Object.assign(document.createElement('span'), { textContent: choice.about });
  button.append(choice.canvas, name, about);
  button.onclick = () => {
    picked = choice;
    draw();
  };
  $('cards').append(button);
}
$('zoom').oninput = draw;
$('save').onclick = () => {
  const link = document.createElement('a');
  link.href = picked.canvas.toDataURL('image/png');
  link.download = `thermal-siphon-${picked.id}.png`;
  link.click();
};
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('text').textContent);
    $('copy').textContent = 'Copied';
  } catch {
    $('copy').textContent = 'Select the text below to copy it';
  }
  setTimeout(() => ($('copy').textContent = 'Copy my choice'), 1800);
};
draw();
