// The page: the three designs side by side, the picked one large, its choices, and buttons to save or share it.

import { el, makeChoices } from './choices.js';
import { H, W, drawCard } from './card.js';
import { loadNebula } from './nebula.js';
import { loadPlanet, picture } from './planet.js';
import { loadArt } from './station.js';

const DESIGNS = { station: 'Station', planet: 'Planet', both: 'Station, planet in the corner' };
const ICONS = ['energy', 'metal', 'water', 'food'];
const [planet, , , ...images] = await Promise.all([loadPlanet(), loadNebula(), loadArt(), ...ICONS.map((n) => picture(`./art/i-${n}.png`))]);
const icons = Object.fromEntries(ICONS.map((n, i) => [n, images[i]]));

const view = document.querySelector('#view').getContext('2d');
const small = Object.fromEntries(
  Object.entries(DESIGNS).map(([id, name]) => {
    const canvas = el('canvas', { width: W / 2, height: H / 2 });
    const button = el('button', { type: 'button', onclick: () => set('design', id) }, canvas, name);
    document.querySelector('#designs').append(button);
    return [id, { canvas, button }];
  }),
);

let waiting = 0;
let later = 0;
function changed(now) {
  for (const [id, s] of Object.entries(small)) {
    s.button.classList.toggle('picked', id === now.design);
    s.button.setAttribute('aria-pressed', id === now.design);
  }
  // (The large one at once, the small ones when you pause.)
  cancelAnimationFrame(waiting);
  waiting = requestAnimationFrame(() => drawCard(view, planet, icons, now.design, now));
  clearTimeout(later);
  later = setTimeout(() => {
    const whole = el('canvas', { width: W, height: H }).getContext('2d');
    for (const [id, s] of Object.entries(small)) {
      drawCard(whole, planet, icons, id, now);
      const ctx = s.canvas.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(whole.canvas, 0, 0, W / 2, H / 2);
    }
  }, 250);
}

const { set } = makeChoices({
  title: 'Status card',
  folder: 'previews/status-card',
  changed,
  choices: {
    design: { title: 'Design', first: 'both', options: DESIGNS, own: true },
    name: { title: 'Your name (empty: nothing is shown; not in the copied text)', first: 'Robin', text: 'Your name', max: 24 },
    title: { title: 'Title before the name', first: 'ecologue', options: { ecologue: 'Ecologue', commander: 'Commander', none: 'Name only' } },
    margin: { title: 'Station: free space round the buildings', first: 2, min: 0, max: 8, step: 1, unit: ' sectors' },
    corner: { title: 'Planet in the corner: size', first: 24, min: 14, max: 40, step: 1, unit: '% of the width' },
    where: { title: 'Planet in the corner: which corner', first: 'right', options: { left: 'Bottom left', right: 'Bottom right' } },
    frame: { title: 'Planet in the corner: frame', first: 'round', options: { round: 'Round', square: 'Square' } },
    parts: { title: 'The five parts of the Recovery Index', first: 'on', options: { on: 'Shown', off: 'Left out' } },
    gathered: { title: 'Resources gathered', first: 'on', options: { on: 'Shown', off: 'Left out' } },
    size: { title: 'Only for this preview: the station', first: 'large', options: { new: 'Just landed', small: 'Small', large: 'Large', huge: 'Huge' } },
    shape: { title: 'Only for this preview: it grew', first: 'even', options: { even: 'All round', side: 'To one side' } },
    recovered: { title: 'Only for this preview: Recovery Index', first: 45, min: 0, max: 100, step: 1, unit: '%' },
    language: { title: 'Only for this preview: language', first: 'en', options: { en: 'English', fr: 'Français' } },
  },
});

const FILE = 'plasmodia_status_v424_2026-12-30.png';
const asFile = () => new Promise((done) => view.canvas.toBlob((blob) => done(new File([blob], FILE, { type: 'image/png' })), 'image/png'));
const save = el('button', { type: 'button', textContent: 'Save the picture' });
save.onclick = async () => {
  const url = URL.createObjectURL(await asFile());
  el('a', { href: url, download: FILE }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
};
document.querySelector('#save').append(save);
// Phones: their own share menu, which can also put it with the photos.
if (navigator.canShare?.({ files: [new File([''], FILE, { type: 'image/png' })] })) {
  const share = el('button', { type: 'button', textContent: 'Share…' });
  share.onclick = async () => {
    try {
      await navigator.share({ files: [await asFile()] });
    } catch {
      // (Closed without sharing.)
    }
  };
  document.querySelector('#save').append(share);
}
