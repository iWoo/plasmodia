// The stars behind the welcome screen: how they arrive, what they do afterwards, and what happens when you connect.
// A star's place at any moment is worked out from the time alone, so a streak is simply where it was up to where it is.
// The stars themselves are the game's (src/game/sky.ts: the two nearest balls of its sky). Nothing is shared with the game.
import { APPEAR, HOLD, PLANET, smooth } from './rings.js';

export const ARRIVE = {
  fade: ['Fade in', 'As now: they fade in over a second.'],
  warp: ['Out of warp', 'Streaks rush outward, slow down hard, and stop as stars.'],
  spin: ['Long exposure', 'They turn round the planet, smeared into long arcs. The turning winds down and each arc shrinks to one star.'],
};
export const AFTER = {
  still: ['Still', 'They stay in place, and don’t twinkle.'],
  twinkle: ['Twinkle', 'As now: they stay in place.'],
  drift: ['Slow drift', 'Sideways, the nearer ones faster, as if the orbiter glides along.'],
  turn: ['Slow turn', 'They go on circling the planet, as they do round the pole of a turning world.'],
  approach: ['Slow approach', 'Outward from the planet, as if still closing in.'],
  ripple: ['Signal ripples', 'Rings of light spread from the middle and light up each star they pass.'],
  pointer: ['Follow the pointer', 'They shift a little with the mouse or finger, the nearer ones more.'],
};
export const CONNECT = { none: ['Nothing', ''], jump: ['Jump to warp', ''], spin: ['Spin into arcs', ''] };

const TINTS = ['#ffffff', '#cfe0ff', '#ffe9c8'];
const LAYERS = [
  { stars: 800, brightness: [0.45, 0.85], maxSize: 2, speed: 0.7 },
  { stars: 300, brightness: [0.6, 1], maxSize: 3, speed: 1 },
];
const randomFrom = (seed) => {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296;
};
const clamp = (v) => Math.min(1, Math.max(0, v));
const wrap = (v, n) => ((v % n) + n) % n;

/** Each star: which way it is from the middle, how far (in half screens), and its looks. */
const STARS = LAYERS.flatMap((l, i) => {
  const rand = randomFrom(12345 + (i + 2) * 7919);
  return Array.from({ length: l.stars }, () => {
    const y = rand() * 2 - 1;
    const a = rand() * Math.PI * 2;
    const b = rand() ** 3;
    return {
      // (Seen looking at the sky's pole, through a lens 90° wide.)
      a,
      far: y > 0.05 ? Math.sqrt(1 - y * y) / y : Infinity,
      light: l.brightness[0] + (l.brightness[1] - l.brightness[0]) * b,
      size: Math.min(l.maxSize, 1 + Math.floor(b * b * l.maxSize * 1.3)),
      pace: 0.8 + rand() * 2.5,
      offset: rand() * Math.PI * 2,
      tint: TINTS[Math.floor(rand() * 3)],
      speed: l.speed,
      own: rand(),
    };
  });
}).filter((s) => s.far < 1.6);
/** Only for the warp: stars that fly past and are gone before it stops. */
const PASSING = (() => {
  const rand = randomFrom(777);
  return Array.from({ length: 260 }, () => ({ a: rand() * Math.PI * 2, far: 0.15 + rand() * 1.5, light: 0.4 + rand() * 0.6, size: 1, tint: TINTS[Math.floor(rand() * 3)], speed: 1, behind: rand() ** 1.5, own: rand(), pace: 1, offset: 0 }));
})();

/**
 * Stars on a canvas. `set`: the choices, read at every drawing. Returns { draw(t, since, more) }, where t is seconds since they
 * began to arrive, and since: seconds since connecting (-1: not yet).
 */
export function createStars(canvas) {
  const g = canvas.getContext('2d');
  let drawnAt = -1;
  const pointer = { x: 0, y: 0 };
  return {
    pointer,
    /** Milliseconds the last drawing took (0: nothing was due). */
    draw(set, t, since, now, pixel = 2) {
      const twinkle = set.after === 'still' ? 0 : set.twinkle;
      const [cw, ch] = [canvas.clientWidth, canvas.clientHeight];
      if (!cw || !ch) return 0;
      const arriving = t < arrivalSeconds(set) + 2 || since >= 0;
      // (Once they've arrived, a few times a second is enough.)
      if (!arriving && now - drawnAt < 1000 / set.fps - 4) return 0;
      drawnAt = now;
      const began = performance.now();
      const [w, h] = [Math.ceil(cw / pixel), Math.ceil(ch / pixel)];
      if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
      const half = Math.max(w, h) / 2;
      const clear = Math.min(w, h) * PLANET + 3;
      const [cx, cy] = [w / 2, h / 2];
      g.clearRect(0, 0, w, h);
      const seen = since < 0 ? 1 : 1 - clamp((since - HOLD) / APPEAR);
      const gone = since < 0 ? 0 : (since / (HOLD + APPEAR)) ** 3;
      const here = smooth(clamp(t / (set.arrive === 'fade' ? 1 : 0.35)));

      /** Where a star is at time `at` (x, y from the middle). `out`: how far the connecting has got then. */
      const place = (s, at, out) => {
        let r = s.far * half;
        let a = s.a;
        let fade = 1;
        const calm = Math.max(0, at) * set.speed;
        if (s.behind === undefined) {
          if (set.after === 'turn') a += calm * ((Math.PI * 2) / 300) * s.speed;
          else if (set.after === 'drift') {
            const [bw, bh] = [w + 12, h + 12];
            const x = wrap(s.own * bw - calm * 4 * s.speed ** 3, bw) - bw / 2;
            const y = wrap(s.a * 97.3, 1) * bh - bh / 2;
            [r, a] = [Math.hypot(x, y), Math.atan2(y, x)];
          } else if (set.after === 'approach') {
            const z = 1 - wrap(s.own + calm * 0.012 * s.speed, 1);
            r = (clear * 0.6 + s.far * half * 0.35) / Math.max(0.12, z);
            fade = clamp((1 - z) * 8);
          }
        }
        if (set.arrive === 'warp') {
          const left = (1 - Math.min(1, at / set.warpSeconds)) ** 3 * set.warpFar;
          if (s.behind !== undefined) {
            const z = left - s.behind * set.warpFar;
            if (z < 0.04) return null;
            r /= z;
          } else r /= 1 + left;
        } else if (s.behind !== undefined) return null;
        else if (set.arrive === 'spin') a -= (1 - Math.min(1, at / set.spinSeconds)) ** 2.5 * ((set.spinAngle * Math.PI) / 180);
        if (out > 0 && set.connect === 'jump') r *= 1 + out * 14;
        if (out > 0 && set.connect === 'spin') a += out * 2.4;
        let [x, y] = [Math.cos(a) * r, Math.sin(a) * r];
        if (set.after === 'pointer' && s.behind === undefined) [x, y] = [x - pointer.x * 14 * s.speed ** 3 * set.speed, y - pointer.y * 14 * s.speed ** 3 * set.speed];
        return { x, y, r, a, fade };
      };
      // How long the shutter stays open: while they arrive, then as set for afterwards.
      const shutter = set.arrive === 'warp' ? set.warpTrail : set.arrive === 'spin' ? set.spinTrail : 0;
      const ends = arrivalSeconds(set) + shutter;
      const open = Math.max(t < ends ? shutter : 0, set.trail);
      const openOut = since >= 0 && set.connect !== 'none' ? 0.25 : 0;
      const outAt = (back) => (since < 0 ? 0 : (Math.max(0, since - back) / (HOLD + APPEAR)) ** 3);
      const front = set.after === 'ripple' ? wrap(t * set.speed, 6) * half * 0.35 : 0;

      const one = (s) => {
        const p = place(s, t, gone);
        if (!p) return;
        let light = s.light * here * seen * p.fade * (1 - twinkle + twinkle * (0.5 + 0.5 * Math.sin(t * s.pace + s.offset)));
        if (set.after === 'ripple') light *= 0.45 + 1.1 * Math.exp(-(((Math.hypot(p.x, p.y) - front) / (half * 0.06)) ** 2));
        const long = open || openOut;
        // The streak: a few steps along the way it came, fainter toward its tail.
        let length = 0;
        if (long) {
          const steps = 16;
          const back = Math.max(open, openOut);
          const way = [p];
          for (let n = 1; n <= steps; n++) {
            const q = place(s, t - (back * n) / steps, outAt((back * n) / steps));
            if (!q) break;
            length += Math.hypot(q.x - way[n - 1].x, q.y - way[n - 1].y);
            way.push(q);
          }
          if (length > 1.5) {
            g.strokeStyle = s.tint;
            g.lineWidth = s.size > 1 ? 1.5 : 1;
            const spread = 0.35 + 0.65 / (1 + length / 30);
            const part = Math.max(1, Math.ceil((way.length - 1) / 4));
            for (let from = 0; from < way.length - 1; from += part) {
              g.globalAlpha = Math.min(1, light * spread * (1 - from / way.length));
              g.beginPath();
              g.moveTo(cx + way[from].x, cy + way[from].y);
              for (let n = from + 1; n <= Math.min(way.length - 1, from + part); n++) g.lineTo(cx + way[n].x, cy + way[n].y);
              g.stroke();
            }
          }
        }
        // (None in the planet's place, where the rings go, except streaks passing through.)
        const from = Math.hypot(p.x, p.y);
        if (from < clear + 8) light *= clamp((from - clear) / 8);
        if (light <= 0.01) return;
        let [x, y] = [cx + p.x - 0.5, cy + p.y - 0.5];
        if (x < -3 || y < -3 || x > w + 3 || y > h + 3) return;
        if (set.moves === 'steps' || !(long || ['turn', 'drift', 'approach', 'pointer'].includes(set.after))) [x, y] = [Math.round(x), Math.round(y)];
        g.globalAlpha = Math.min(1, light);
        g.fillStyle = s.tint;
        if (s.size < 3) g.fillRect(x, y, s.size, s.size);
        else {
          g.fillRect(x - 1, y, 3, 1);
          g.fillRect(x, y - 1, 1, 3);
        }
      };
      for (const s of STARS) one(s);
      if (set.arrive === 'warp' && t < ends) for (const s of PASSING) one(s);
      // A shooting star, now and then: half a second, somewhere else each time.
      if (set.shooting > 0 && t > arrivalSeconds(set)) {
        const n = Math.floor(t / set.shooting);
        const rand = randomFrom(n * 7919 + 5);
        rand();
        const into = (t - n * set.shooting - rand() * Math.max(0, set.shooting - 0.7)) / 0.6;
        if (into > 0 && into < 1) {
          const a = 0.35 + rand() * 0.5 + (rand() < 0.5 ? 0 : Math.PI - 1.2);
          const [x, y] = [rand() * w, rand() * h * 0.7];
          for (let k = 0; k < 26; k++) {
            const at = into * 90 - k;
            if (at < 0) break;
            g.globalAlpha = (1 - k / 26) * Math.sin(Math.PI * into) * seen;
            g.fillStyle = '#ffffff';
            g.fillRect(Math.round(x + Math.cos(a) * at), Math.round(y + Math.sin(a) * at), 1, 1);
          }
        }
      }
      g.globalAlpha = 1;
      return performance.now() - began;
    },
  };
}
export const arrivalSeconds = (set) => (set.arrive === 'warp' ? set.warpSeconds : set.arrive === 'spin' ? set.spinSeconds : 1);
