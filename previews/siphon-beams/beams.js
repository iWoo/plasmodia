// The three ways to point a beam. A beam starts at its Siphon (x, y on screen) and goes along (dx, dy); `slope` is how much wider it gets
// (times its width at the ground) for each pixel further along: 0 = the same width all the way, below 0 = it narrows to nothing.

const COLORS = ['#fff0e8', '#ff7a5a', '#d8304a'];
const LAYERS = [{ wide: 3, alpha: 0.14, color: 2 }, { wide: 2, alpha: 0.3, color: 2 }, { wide: 1, alpha: 0.85, color: 1 }, { wide: 0.5, alpha: 1, color: 0 }];
/** How far away you are from the globe, for its perspective (planet radiuses from its middle), as in the game. */
const CAMERA = 1.6;
const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

/** Away from a point on the screen. */
function away(p, x, y) {
  const far = Math.hypot(p.x - x, p.y - y);
  return far < 0.01 ? { dx: 0, dy: -1, far: 0.01 } : { dx: (p.x - x) / far, dy: (p.y - y) / far, far };
}
/** How a beam widens on the globe: toward you if it faces you, narrowing if it goes away. */
const globeSlope = (v, p, far) => p.z / (Math.max(0.02, far / v.globe) * CAMERA * v.globe);

export const OPTIONS = {
  today: {
    name: '1. As it is today',
    about: 'Straight up on the map. No beams while the map curls up. Out from the middle on the globe.',
    aim(v, p) {
      if (!v.g) return { dx: 0, dy: -1, slope: 0 };
      if (v.g < 1) return null;
      const a = away(p, v.cx, v.cy);
      return { ...a, slope: globeSlope(v, p, a.far) };
    },
  },
  true: {
    name: '2. True perspective',
    about: 'Always out from the middle of the screen, widening toward you: what a camera up there would really see.',
    aim(v, p) {
      const a = away(p, v.cx, v.cy);
      return { ...a, slope: mix(1 / Math.max(1, a.far), globeSlope(v, p, a.far), v.g) };
    },
  },
  blend: {
    name: '3. Blend (suggested)',
    about: 'Straight up close to the ground, fanning out as you zoom away, until it matches the globe.',
    aim(v, p, now) {
      const u = smooth((v.zoom - now.from) / Math.max(0.01, now.to - now.from));
      const middle = away(p, v.cx, v.cy);
      const globe = globeSlope(v, p, middle.far);
      if (now.turn === 'evenly') {
        // Each beam turns from straight up to its last direction, the short way round, at the same pace as the zoom.
        const turn = Math.atan2(middle.dx, -middle.dy) * u;
        return { dx: Math.sin(turn), dy: -Math.cos(turn), slope: mix((u * u) / Math.max(1, middle.far), globe, v.g) * (v.g < 1 ? u : 1) };
      }
      // The spot they all point away from: endlessly far below at first, sliding up to the middle.
      const below = u >= 1 ? 0 : Math.min(1e7, (v.h * 0.5) / Math.tan((Math.max(1e-6, u) * Math.PI) / 2));
      const a = away(p, v.cx, v.cy + below);
      return { ...a, slope: mix(1 / Math.max(1, a.far), globe, v.g) };
    },
  },
};

/** Draws one beam. wide: at the ground (pixels). open and bright: 0 to 1. widest: at most this many times as wide as at the ground.
 * round: a beam coming almost straight at you is a round light. */
export function drawBeam(ctx, v, p, aim, { wide, open, bright, widest, round }) {
  if (!aim || !open) return;
  const { dx, dy, slope } = aim;
  const end = Math.hypot(v.w, v.h) * 1.5;
  // Round the back of the planet: only what sticks out past its edge.
  let from = 0;
  if (p.z < 0) {
    const [ox, oy] = [p.x - v.cx, p.y - v.cy];
    const along = ox * dx + oy * dy;
    from = -along + Math.sqrt(Math.max(0, along * along - (ox * ox + oy * oy - v.R * v.R)));
  }
  const width = wide * open;
  const at = (d) => width * Math.min(widest, Math.max(0, 1 + d * slope));
  const to = slope < 0 ? Math.min(end, -1 / slope) : end;
  if (to <= from) return;
  // (It stops widening here.)
  const full = slope > 0 ? Math.min(to, (widest - 1) / slope) : to;
  // Almost straight at you, there's no direction left to see: a round light instead.
  const head = round && slope > 0 && p.z > 0 ? smooth((width * widest * slope - 1) / 3) : 0;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.atan2(dy, dx));
  for (const layer of LAYERS) {
    ctx.fillStyle = COLORS[layer.color];
    const half = (d) => Math.max(0.5, at(d) * layer.wide) / 2;
    ctx.globalAlpha = layer.alpha * bright * (1 - head);
    if (head < 1) {
      ctx.beginPath();
      ctx.moveTo(from, -half(from));
      ctx.lineTo(full, -half(full));
      ctx.lineTo(to, slope < 0 ? 0 : -half(to));
      ctx.lineTo(to, slope < 0 ? 0 : half(to));
      ctx.lineTo(full, half(full));
      ctx.lineTo(from, half(from));
      // (Round at the bottom.)
      if (!from) ctx.arc(0, 0, half(0), Math.PI / 2, (Math.PI * 3) / 2);
      ctx.fill();
    }
    if (head > 0) {
      ctx.globalAlpha = layer.alpha * bright * head;
      ctx.beginPath();
      ctx.arc(0, 0, (width * widest * layer.wide) / 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** The beam's light on the ground. reach: pixels. */
export function drawGlow(ctx, v, p, reach, strength) {
  if (p.z <= 0 || !strength) return;
  ctx.save();
  ctx.translate(p.x, p.y);
  // (Flatter toward the planet's edge, where you see the ground from the side.)
  ctx.rotate(Math.atan2(p.y - v.cy, p.x - v.cx));
  ctx.scale(Math.max(0.15, p.z), 1);
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, reach);
  for (let i = 0; i <= 10; i++) light.addColorStop(i / 10, `rgb(216 48 74 / ${0.75 * strength * (1 - i / 10) ** 2})`);
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = light;
  ctx.fillRect(-reach, -reach, reach * 2, reach * 2);
  ctx.restore();
}
