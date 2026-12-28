// The designs: each makes an element, and moves its parts to a zoom. page.js decides what a press or a drag does.
//
// make({ levels, word, gap, buttons, picture, step }) gives { element, move(z, chosen), drag, reach }:
// drag: 'place' (the zoom goes where you press along it) or 'turn' (it moves by as much as you drag).
// reach: the element whose height is the whole range (for 'place').

import { el } from './choices.js';

/** Buttons at the two ends: further out at the top, closer at the bottom. */
const ends = ({ buttons, step }, ...middle) =>
  buttons
    ? [el('button', { type: 'button', className: 'end', ariaLabel: 'Zoom out', textContent: '−', onclick: () => step(-1) }), ...middle, el('button', { type: 'button', className: 'end', ariaLabel: 'Zoom in', textContent: '+', onclick: () => step(1) })]
    : middle;
const words = (o) => o.levels.map((level, i) => el('span', { className: 'word', textContent: o.word(level), style: `top:${(i + 0.5) * o.gap}px` }));
const pick = (all, chosen) => all.forEach((e, i) => e.classList.toggle('now', i === chosen));
/** The part you hold, with its two small arrows. */
const holder = (...inside) => el('div', { className: 'holder' }, el('i', { className: 'up', textContent: '▴' }), ...inside, el('i', { className: 'down', textContent: '▾' }));

export const DESIGNS = {
  list: {
    name: 'Before: a list',
    about: 'Plain words. They can be clicked and dragged, but nothing says so.',
    make(o) {
      const all = words(o);
      const reach = el('div', { className: 'reach', style: `height:${o.levels.length * o.gap}px` }, ...all);
      return { element: el('div', { className: 'zoom list' }, ...ends(o, reach)), reach, drag: 'place', move: (z, chosen) => pick(all, chosen) };
    },
  },
  tether: {
    name: 'Tether',
    about: 'In the game. A line from the orbiter down to the Command Center. Slide the pod along it.',
    make(o) {
      const all = words(o);
      // (The orbiter and the Command Center are the first and last stops, beside those levels' names.)
      const ship = (i) => (i === 0 ? el('img', { src: './art/orbiter.png', alt: '', draggable: false, className: 'ship' }) : null);
      const base = (i) => (i === o.levels.length - 1 ? el('img', { src: './art/command.png', alt: '', draggable: false, className: 'station' }) : null);
      const dots = o.levels.map((_, i) => {
        const stop = ship(i) ?? base(i) ?? el('b', { className: 'dot' });
        stop.style.top = `${(i + 0.5) * o.gap}px`;
        return stop;
      });
      const pod = el('span', { className: 'pod' });
      const hold = holder(pod);
      const reach = el('div', { className: 'reach', style: `height:${o.levels.length * o.gap}px` }, el('div', { className: 'line', style: `inset-block:${o.gap / 2}px` }), ...dots, ...all, hold);
      return {
        element: el('div', { className: 'zoom tether' }, ...ends(o, reach)),
        reach,
        drag: 'place',
        move: (z, chosen) => {
          hold.style.top = `${(z + 0.5) * o.gap}px`;
          pod.classList.toggle('at-end', chosen === 0 || chosen === o.levels.length - 1);
          pick(all, chosen);
          pick(dots, chosen);
        },
      };
    },
  },
  tape: {
    name: 'Altimeter',
    about: 'A scale that slides past a fixed pointer, like in a cockpit. Drag the scale.',
    make(o) {
      const all = words(o);
      const ticks = o.levels.slice(1).flatMap((_, i) => [1, 2, 3, 4].map((n) => el('b', { className: `tick${n === 4 ? ' long' : ''}`, style: `top:${(i + 0.5 + n / 4) * o.gap}px` })));
      const scale = el('div', { className: 'scale' }, el('b', { className: 'tick long', style: `top:${0.5 * o.gap}px` }), ...ticks, ...all);
      const reach = el('div', { className: 'reach window', style: `height:${5 * o.gap}px` }, scale);
      const hold = holder();
      const middle = el('div', { className: 'middle' }, reach, el('div', { className: 'pointer' }), hold);
      return {
        element: el('div', { className: 'zoom tape' }, ...ends(o, middle)),
        reach,
        drag: 'turn',
        move: (z, chosen) => {
          scale.style.transform = `translateY(${(2.5 - z - 0.5) * o.gap}px)`;
          pick(all, chosen);
        },
      };
    },
  },
  wheel: {
    name: 'Focus wheel',
    about: "The orbiter's telescope: a ridged wheel at the edge of the screen. Turn it.",
    make(o) {
      const word = el('span', { className: 'word now' });
      const ridges = el('div', { className: 'ridges' });
      const reach = el('div', { className: 'reach drum', style: `height:${5 * o.gap}px` }, ridges);
      const hold = holder();
      return {
        element: el('div', { className: 'zoom wheel' }, ...ends(o, el('div', { className: 'middle' }, reach, hold, word))),
        reach,
        drag: 'turn',
        move: (z, chosen) => {
          ridges.style.backgroundPositionY = `0, ${-z * o.gap}px`;
          word.textContent = o.word(o.levels[chosen]);
        },
      };
    },
  },
  pictures: {
    name: 'Little pictures',
    about: 'A small picture of each view, from far orbit down to the base. Slide the frame.',
    make(o) {
      const all = words(o);
      const hold = holder(el('span', { className: 'frame' }));
      const reach = el('div', { className: 'reach', style: `height:${o.levels.length * o.gap}px` }, ...o.levels.map((_, i) => {
        const c = o.picture(i);
        c.style.top = `${i * o.gap}px`;
        c.style.height = `${o.gap}px`;
        return c;
      }), ...all, hold);
      return {
        element: el('div', { className: 'zoom pictures' }, ...ends(o, reach)),
        reach,
        drag: 'place',
        move: (z, chosen) => {
          hold.style.top = `${(z + 0.5) * o.gap}px`;
          pick(all, chosen);
        },
      };
    },
  },
  dots: {
    name: 'Plus and minus',
    about: 'What maps on the web use, with a dot for each level. The smallest.',
    make(o) {
      const small = { ...o, buttons: true, gap: o.gap * 0.55 };
      const all = words(small);
      const dots = o.levels.map((_, i) => el('b', { className: 'dot', style: `top:${(i + 0.5) * small.gap}px` }));
      const reach = el('div', { className: 'reach', style: `height:${o.levels.length * small.gap}px` }, ...dots, ...all);
      return {
        element: el('div', { className: 'zoom dots' }, ...ends(small, reach)),
        reach,
        drag: 'place',
        move: (z, chosen) => {
          pick(all, chosen);
          pick(dots, chosen);
        },
      };
    },
  },
};
