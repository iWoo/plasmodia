// Shows the stories (stories.js): one large picture for each, its steps below, and buttons to play and save them.

import { STORIES } from './stories.js';

function el(tag, props = {}, ...children) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}
const picture = (story, i) => `./art/${story.id}-${i + 1}.webp`;
const SECONDS_PER_STEP = 2.2;
/** Stops whatever is playing (one story at a time). */
let stop = () => {};

function section(story) {
  const n = story.steps.length;
  const big = el('img', { className: 'big', alt: '' });
  const when = el('span', { className: 'when' });
  const title = el('b');
  const what = el('p');
  const wrong = el('p', { className: 'wrong' });
  const buttons = story.steps.map(([name], i) =>
    el('button', { type: 'button', onclick: () => (stop(), show(i)) }, el('img', { src: picture(story, i), alt: '', loading: 'lazy' }), el('span', { textContent: `${i + 1}. ${name}` })),
  );
  const strip = el('div', { className: 'steps' }, ...buttons);
  const clips = (story.clips ?? []).map(([id, name]) => el('button', { type: 'button', textContent: name, onclick: () => (stop(), clip(id, name)) }));
  const play = el('button', { type: 'button', textContent: 'Play the steps' });
  const save = el('button', { type: 'button', textContent: 'Save as one picture' });
  const saveClip = el('a', { className: 'button', textContent: 'Save this clip', hidden: true });
  let at = 0;

  const mark = (button) => [...buttons, ...clips].forEach((b) => (b.classList.toggle('picked', b === button), b.setAttribute('aria-pressed', b === button)));
  function show(i) {
    at = i;
    const [name, version, was, problem] = story.steps[i];
    big.src = picture(story, i);
    big.alt = `${name}: ${was}`;
    title.textContent = `${i + 1}. ${name}`;
    when.textContent = version;
    what.textContent = was;
    wrong.textContent = problem;
    wrong.hidden = !problem;
    saveClip.hidden = true;
    mark(buttons[i]);
    // (Only the row of steps moves, never the page.)
    const b = buttons[i];
    strip.scrollTo({ left: b.offsetLeft - strip.offsetLeft - (strip.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' });
  }
  function clip(id, name) {
    big.src = saveClip.href = `./art/clip-${id}.webp`;
    big.alt = title.textContent = name;
    when.textContent = 'moving picture';
    what.textContent = 'Made from pictures of the game, sped up.';
    wrong.hidden = true;
    saveClip.download = `plasmodia-${id}.webp`;
    saveClip.hidden = false;
    mark(clips[story.clips.findIndex(([c]) => c === id)]);
  }
  play.onclick = () => {
    if (play.classList.contains('picked')) return stop();
    stop();
    const timer = setInterval(() => (at + 1 < n ? show(at + 1) : stop()), SECONDS_PER_STEP * 1000);
    play.textContent = 'Stop';
    play.classList.add('picked');
    stop = () => {
      clearInterval(timer);
      play.textContent = 'Play the steps';
      play.classList.remove('picked');
      stop = () => {};
    };
    show(0);
  };
  save.onclick = async () => {
    save.disabled = true;
    save.textContent = 'Making the picture ...';
    try {
      const url = URL.createObjectURL(await sheet(story));
      el('a', { href: url, download: `plasmodia-${story.id}.png` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      save.textContent = 'Saved';
    } catch {
      save.textContent = "It couldn't be made. Try again";
    }
    save.disabled = false;
    setTimeout(() => (save.textContent = 'Save as one picture'), 2500);
  };

  const s = el('section', { id: story.id }, el('h2', { textContent: story.title }), el('p', { textContent: story.challenge }), el('figure', {}, big, el('figcaption', {}, el('div', {}, title, when), what, wrong)), strip, el('div', { className: 'row' }, play, ...clips, save, saveClip));
  show(0);
  return s;
}

// ---------- All steps in one picture ----------

const CELL = 380;
const GAP = 44;
const PAD = 40;
const FONT = 'ui-monospace, Consolas, monospace';

function wrap(g, text, wide) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const longer = `${lines.at(-1)} ${word}`.trim();
    if (g.measureText(longer).width <= wide) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

async function sheet(story) {
  const images = await Promise.all(story.steps.map(async (_, i) => {
    const image = new Image();
    image.src = picture(story, i);
    await image.decode();
    return image;
  }));
  const n = images.length;
  const across = n <= 5 ? n : Math.ceil(n / 2);
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  // (As tall as the tallest picture of the story, so wide, flat ones don't leave a gap.)
  const tall = Math.min(300, Math.max(...images.map((i) => (i.height * CELL) / i.width)));
  g.font = `15px ${FONT}`;
  const words = story.steps.map(([, , was, wrong]) => [wrap(g, was, CELL), wrong ? wrap(g, wrong, CELL) : []]);
  const cellHeight = tall + 76 + Math.max(...words.map(([a, b]) => a.length + b.length)) * 20 + 40;
  const scale = 1.5;
  c.width = (PAD * 2 + across * CELL + (across - 1) * GAP) * scale;
  c.height = (PAD + 84 + Math.ceil(n / across) * cellHeight + 10) * scale;
  g.scale(scale, scale);
  g.fillStyle = '#191d26';
  g.fillRect(0, 0, c.width, c.height);
  const write = (text, x, y, colour, size, weight = '') => {
    g.fillStyle = colour;
    g.font = `${weight} ${size}px ${FONT}`;
    g.fillText(text, x, y);
  };
  write(`Plasmodia: ${story.title}`, PAD, PAD + 22, '#ffffff', 26, 'bold');
  write(story.challenge, PAD, PAD + 50, '#9aa6b2', 16);
  images.forEach((image, i) => {
    const x = PAD + (i % across) * (CELL + GAP);
    const y = PAD + 84 + Math.floor(i / across) * cellHeight;
    const k = Math.min(CELL / image.width, tall / image.height);
    const [w, h] = [image.width * k, image.height * k];
    g.imageSmoothingQuality = 'high';
    g.drawImage(image, x + (CELL - w) / 2, y + (tall - h) / 2, w, h);
    if (i % across < across - 1 && i < n - 1) {
      g.fillStyle = '#4ad0e0';
      g.beginPath();
      g.moveTo(x + CELL + 15, y + tall / 2 - 10);
      g.lineTo(x + CELL + 28, y + tall / 2);
      g.lineTo(x + CELL + 15, y + tall / 2 + 10);
      g.fill();
    }
    write(`${i + 1}. ${story.steps[i][0]}`, x, y + tall + 30, i === n - 1 ? '#4ad0e0' : '#ffffff', 18, 'bold');
    write(story.steps[i][1], x, y + tall + 52, '#8a96a2', 13);
    let line = y + tall + 76;
    for (const [part, colour] of [[words[i][0], '#c0cad6'], [words[i][1], '#ffb050']]) {
      for (const text of part) {
        write(text, x, line, colour, 15);
        line += 20;
      }
      line += 6;
    }
  });
  return new Promise((done, fail) => c.toBlob((b) => (b ? done(b) : fail(new Error('no picture'))), 'image/png'));
}

document.querySelector('nav').append(...STORIES.map((s) => el('a', { href: `#${s.id}`, className: 'button', textContent: s.title })));
document.querySelector('main').append(...STORIES.map(section));
// (The stories are made after the page opens: go to the one in the address now.)
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
