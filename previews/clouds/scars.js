// Scars: a Thermal Siphon's beam burns a hole through the clouds and the haze. The beam stays over its building while they drift past, so
// the hole is drawn out into a line, which closes again from its oldest end. Nothing is painted or stored: where and when each beam fired
// is enough to know how old every part of its line is. And the beams themselves, as in the game (src/game/siphonRender.ts).

import { GLOBE_H, MAP_W } from './today.js';
import { smooth } from './planet.js';

/** Seconds a beam lasts: it opens, stays on and closes. */
const [OPEN, ON, CLOSE] = [0.2, 4.3, 0.5];
export const BEAM = OPEN + ON + CLOSE;
/** How far open a beam is, `age` seconds after it was fired (0 to 1). */
export const openness = (age) => Math.round(Math.max(0, Math.min(1, age / OPEN, (BEAM - age) / CLOSE)) * 6) / 6;

/** What cutAt found: how much of the cloud is gone (0 to 1), and how strongly its edge glows. */
export const cut = { hole: 0, warm: 0 };

/**
 * Looks up the scars in one layer, for cutAt. shots: { lon, row, age }. seconds: how long the layer takes to drift once round the planet.
 * look: wide (sectors across), heal (seconds), ragged (0 to 1), glow (0 to 1). On a globe a sector gets narrower toward the poles.
 */
export function scarsIn(shots, seconds, look, globe) {
  const speed = MAP_W / seconds; // sectors a second
  return shots.filter((s) => s.age < BEAM + look.heal).map((s) => {
    const squeeze = globe ? Math.sin(s.row * Math.PI) : 1;
    return {
      ...look, lon: s.lon, row: s.row, squeeze, speed: speed * squeeze, half: (look.wide / 2) * smooth(s.age / 0.5),
      // How long ago the beam was on the newest and the oldest part of the line.
      newest: Math.max(0, s.age - BEAM), oldest: s.age,
      long: s.age * speed * squeeze,
    };
  });
}
/** What the scars do at a place: longitude and row (0 to 1). wild: the place's own number, -0.5 to 0.5, for a ragged edge. */
export function cutAt(scars, lon, row, wild) {
  cut.hole = cut.warm = 0;
  for (const s of scars) {
    const room = s.half * 1.8 + 1;
    const dy = (row - s.row) * GLOBE_H;
    if (dy > room || dy < -room) continue;
    // (The layer drifts toward the left: what was over the building is there now.)
    const left = -((((lon - s.lon) % 1) + 1.5) % 1 - 0.5) * MAP_W * s.squeeze;
    if (left < -room || left > s.long + room) continue;
    const ago = Math.max(s.newest, Math.min(s.oldest, left / s.speed));
    const half = s.half * (1 - smooth(ago / s.heal));
    if (half <= 0.05) continue;
    const far = Math.hypot(left - ago * s.speed, dy) / half + wild * s.ragged * 1.6;
    const hole = smooth((1.15 - far) / 0.4);
    if (hole > cut.hole) cut.hole = hole;
    const warm = s.glow * Math.exp(-ago / 2.5) * smooth(1 - Math.abs(far - 1.15) / 0.55);
    if (warm > cut.warm) cut.warm = warm;
  }
  return cut;
}

// ---------- The beams ----------

const COLORS = ['#fff0e8', '#ff7a5a', '#d8304a'];
const LAYERS = [{ wide: 3, alpha: 0.14, color: 2 }, { wide: 2, alpha: 0.3, color: 2 }, { wide: 1, alpha: 0.85, color: 1 }, { wide: 0.5, alpha: 1, color: 0 }];
const [WIDEST, CAMERA] = [14, 1.6];
/**
 * One beam in perspective, from (x, y). middle: the middle of the view. globe: the planet's radius (0: the flat map, straight from above).
 * z: how much the spot faces you. wide: at the ground.
 */
export function drawBeam(g, x, y, z, middle, globe, wide, open) {
  let [dx, dy] = [x - middle[0], y - middle[1]];
  const out = Math.hypot(dx, dy);
  if (out < 0.01) [dx, dy] = [0, -1];
  const slope = globe ? z / (Math.max(0.02, out / globe) * CAMERA * globe) : 1 / Math.max(1, out);
  const from = z < 0 ? Math.max(0, globe - out) : 0;
  const far = Math.hypot(g.canvas.width, g.canvas.height) * 1.5;
  const to = slope < 0 ? Math.min(far, -1 / slope) : far;
  if (to <= from || open <= 0) return;
  const width = wide * open;
  const at = (d) => width * Math.min(WIDEST, Math.max(0, 1 + d * slope));
  const full = slope > 0 ? Math.min(to, (WIDEST - 1) / slope) : to;
  const head = slope > 0 && z > 0 ? smooth((width * WIDEST * slope - 1) / 3) : 0;
  g.save();
  g.translate(x, y);
  g.rotate(Math.atan2(dy, dx));
  for (const layer of LAYERS) {
    g.fillStyle = COLORS[layer.color];
    const half = (d) => Math.max(1, at(d) * layer.wide) / 2;
    if (head < 1) {
      g.globalAlpha = layer.alpha * 0.75 * (1 - head);
      const end = slope < 0 ? 0 : half(to);
      g.beginPath();
      g.moveTo(from, -half(from));
      g.lineTo(full, -half(full));
      g.lineTo(to, -end);
      g.lineTo(to, end);
      g.lineTo(full, half(full));
      g.lineTo(from, half(from));
      if (!from) g.arc(0, 0, half(0), Math.PI / 2, (Math.PI * 3) / 2);
      g.fill();
    }
    if (head > 0) {
      g.globalAlpha = layer.alpha * 0.75 * head;
      g.beginPath();
      g.arc(0, 0, (width * WIDEST * layer.wide) / 4, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.restore();
}
