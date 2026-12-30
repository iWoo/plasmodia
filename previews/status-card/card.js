// The card: 1080 x 1350, a picture on top and the station's numbers below it.

import { globe } from './planet.js';
import { drawStation, fit, makeStation } from './station.js';
import { look, palette } from './nebula.js';

export const W = 1080;
export const H = 1350;
const EDGE = 56;
const FONT = 'ui-monospace, Menlo, Consolas, "Liberation Mono", monospace';
const SKY = palette({ gas: '#6136a3', dust: '#5a2814', glow: '#9a4a1c', gold: '#d48636', brightness: 100 });
const COLOURS = { text: '#e8eef5', dim: '#8a96a2', accent: '#4ad0e0', back: '#0b0f16', line: '#2c3a4c' };

const WORDS = {
  en: { commander: 'Commander', ecologue: 'Ecologue', index: 'Recovery Index', air: 'Atmosphere', soil: 'Soil', heat: 'Temperature', water: 'Water', biomass: 'Biomass', spin: 'Spin', expeditions: 'Expeditions', time: 'Time', built: 'Built', tier: 'Top tier', gathered: 'Gathered, all expeditions', d: 'd', percent: '%' },
  fr: { commander: 'Commandant', ecologue: 'Écologue', index: 'Indice de rétablissement', air: 'Atmosphère', soil: 'Sol', heat: 'Température', water: 'Eau', biomass: 'Biomasse', spin: 'Rotation', expeditions: 'Expéditions', time: 'Temps', built: 'Construits', tier: 'Niv. max', gathered: 'Récolté, toutes les expéditions', d: 'j', percent: '\u00a0%' },
};
export const SIZES = { new: 6, small: 22, large: 75, huge: 190 };

/** How recovered each part is, from the whole (0 to 1). Their average is always the whole. */
export function partsOf(r) {
  const lead = { air: 0.6, soil: -0.35, heat: 0.1, water: 0.35, biomass: -0.7 };
  return Object.fromEntries(Object.entries(lead).map(([k, v]) => [k, r + v * r * (1 - r)]));
}

/** Made-up totals that suit the station's size. */
function totals(size) {
  const n = SIZES[size];
  const f = n / 75;
  return { spin: Math.round(46 * f ** 0.8) + 2, expeditions: Math.max(1, Math.round(9 * f)), minutes: Math.round(2470 * f) + 35, built: Math.round(n * 5.3), tier: Math.min(9, 2 + Math.round(f * 3)), energy: 4.82e6 * f, metal: 2.71e6 * f, water: 1.34e6 * f, food: 6.18e5 * f };
}

// Pictures worked out before: only made again when something they show has changed.
const kept = new Map();
function keep(key, make) {
  if (!kept.has(key)) kept.set(key, make());
  const out = kept.get(key);
  kept.delete(key);
  kept.set(key, out);
  while (kept.size > 14) kept.delete(kept.keys().next().value);
  return out;
}

/** The nebula, in pixels of 2 like the game's. */
function sky(w, h) {
  return keep(`sky ${w} ${h}`, () => {
    const [cw, ch] = [Math.ceil(w / 2), Math.ceil(h / 2)];
    const canvas = Object.assign(document.createElement('canvas'), { width: cw, height: ch });
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(cw, ch);
    const out = new Uint32Array(image.data.buffer);
    look(cw, ch, 0.76).forEach((c, i) => (out[i] = SKY[c]));
    ctx.putImageData(image, 0, 0);
    return canvas;
  });
}

function drawPlanet(ctx, planet, now, x, y, r) {
  const g = keep(`globe ${r} ${now.recovered}`, () => globe(planet, Math.round(r / 2), partsOf(now.recovered / 100)));
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(g, x - g.width, y - g.height, g.width * 2, g.height * 2);
}

/** Draws the card. design: 'station', 'planet' or 'both'. */
export function drawCard(ctx, planet, icons, design, now) {
  const t = WORDS[now.language];
  const locale = now.language === 'fr' ? 'fr-CA' : 'en-CA';
  const parts = partsOf(now.recovered / 100);
  const sum = totals(now.size);
  const text = (words, x, y, size, colour, { align = 'left', bold = false, most = W } = {}) => {
    ctx.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
    // (Too long for its place: smaller letters.)
    const wide = ctx.measureText(words).width;
    if (wide > most) ctx.font = `${bold ? 'bold ' : ''}${(size * most) / wide}px ${FONT}`;
    ctx.textAlign = align;
    ctx.fillStyle = colour;
    ctx.fillText(words, x, y);
  };
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = COLOURS.back;
  ctx.fillRect(0, 0, W, H);

  // How high the numbers are decides how much is left for the picture.
  const below = 98 + (now.parts === 'on' ? 98 : 0) + 112 + (now.gathered === 'on' ? 112 : 0) + 74;
  const high = H - below;
  const HEAD = 150;
  const middle = { x: W / 2, y: HEAD + (high - HEAD) / 2 };
  const r = design === 'both' ? Math.round((now.corner / 100) * W * 0.5) : Math.round(Math.min(W / 2, (high - HEAD) / 2) * 0.9);
  const gap = 28;
  const box = design === 'both' ? { w: r * 2 + 48, h: r * 2 + 48 } : null;
  if (box) Object.assign(box, { x: now.where === 'left' ? gap : W - gap - box.w, y: high - gap - box.h });

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, high);
  ctx.clip();
  if (design === 'planet') {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sky(W, high), 0, 0, W, high);
    drawPlanet(ctx, planet, now, middle.x, middle.y, r);
  } else {
    const shot = keep(['station', design, high, now.size, now.shape, now.margin, now.recovered, box && [r, now.where]].join(' '), () => {
      const station = makeStation(planet, SIZES[now.size], now.shape === 'side');
      const px = fit(station, now.margin, { x: W / 2, y: (high - HEAD) / 2 }, middle, box);
      return drawStation(planet, station, parts, W, high, middle, px);
    });
    ctx.drawImage(shot, 0, 0);
  }
  // Darker at the top, so the names can be read on anything.
  const shade = ctx.createLinearGradient(0, 0, 0, HEAD + 50);
  shade.addColorStop(0, 'rgb(5 8 14 / 0.88)');
  shade.addColorStop(0.6, 'rgb(5 8 14 / 0.6)');
  shade.addColorStop(1, 'rgb(5 8 14 / 0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, HEAD + 50);
  if (box) {
    ctx.save();
    ctx.beginPath();
    if (now.frame === 'round') ctx.arc(box.x + box.w / 2, box.y + box.h / 2, box.w / 2, 0, 2 * Math.PI);
    else ctx.rect(box.x, box.y, box.w, box.h);
    ctx.save();
    ctx.clip();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sky(box.w, box.h), box.x, box.y, box.w, box.h);
    drawPlanet(ctx, planet, now, box.x + box.w / 2, box.y + box.h / 2, r);
    ctx.restore();
    ctx.strokeStyle = COLOURS.accent;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // The top: the planet, whose station it is, and the spin.
  const name = now.name.trim();
  const who = name && [now.title === 'none' ? '' : t[now.title], name].filter(Boolean).join(' ');
  text('Plasmodia', EDGE, 88, 60, COLOURS.text, { bold: true, most: 620 });
  if (who) text(who, EDGE, 134, 32, COLOURS.accent, { most: 700 });
  text(`${t.spin} ${sum.spin}`, W - EDGE, 88, 36, COLOURS.text, { align: 'right' });

  // The numbers.
  let y = high;
  ctx.fillStyle = COLOURS.line;
  ctx.fillRect(0, y, W, 2);
  text(t.index, EDGE, y + 66, 34, COLOURS.text, { most: 700 });
  text(`${now.recovered}${t.percent}`, W - EDGE, y + 72, 56, COLOURS.accent, { align: 'right', bold: true });
  y += 98;
  const wide = W - EDGE * 2;
  if (now.parts === 'on') {
    const each = (wide - 4 * 20) / 5;
    ['air', 'soil', 'heat', 'water', 'biomass'].forEach((k, n) => {
      const x = EDGE + n * (each + 20);
      ctx.fillStyle = COLOURS.line;
      ctx.fillRect(x, y, each, 10);
      ctx.fillStyle = COLOURS.accent;
      ctx.fillRect(x, y, each * parts[k], 10);
      text(t[k], x, y + 44, 24, COLOURS.dim, { most: each });
      text(`${Math.round(parts[k] * 100)}${t.percent}`, x, y + 74, 24, COLOURS.text);
    });
    y += 98;
  }
  const row = (cells) => {
    const each = wide / cells.length;
    cells.forEach(([label, value, icon], n) => {
      const x = EDGE + n * each;
      text(label, x, y + 34, 24, COLOURS.dim, { most: each - 16 });
      ctx.imageSmoothingEnabled = false;
      if (icon) ctx.drawImage(icon, x, y + 46, 32, 32);
      text(value, x + (icon ? 42 : 0), y + 76, 36, COLOURS.text, { most: each - (icon ? 58 : 16) });
    });
  };
  const days = Math.floor(sum.minutes / 1440);
  const time = [days && `${days}${t.d}`, `${Math.floor(sum.minutes / 60) % 24}h`, !days && `${sum.minutes % 60}m`].filter(Boolean).join(' ');
  const whole = new Intl.NumberFormat(locale);
  const short = (v) => (v >= 1e6 ? `${new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v / 1e6)}M` : `${whole.format(Math.round(v / 1000))}k`);
  row([[t.expeditions, whole.format(sum.expeditions)], [t.time, time], [t.built, whole.format(sum.built)], [t.tier, String(sum.tier)]]);
  y += 112;
  if (now.gathered === 'on') {
    row(['energy', 'metal', 'water', 'food'].map((k) => ['', short(sum[k]), icons[k]]));
    text(t.gathered, EDGE, y + 34, 24, COLOURS.dim, { most: wide });
    y += 112;
  }
  ctx.fillStyle = COLOURS.line;
  ctx.fillRect(EDGE, y, wide, 2);
  text('PlasmOS v424', EDGE, y + 44, 24, COLOURS.dim);
  text('2026-12-30', W / 2, y + 44, 24, COLOURS.dim, { align: 'center' });
  text('iwoo.github.io/plasmodia', W - EDGE, y + 44, 24, COLOURS.dim, { align: 'right' });
}
