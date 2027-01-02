// The stars behind the welcome screen (tried out in previews/welcome-rings/): they come out of warp, as streaks rushing outward that
// slow down and stop as stars, which twinkle in place (or turn slowly round the planet's place: starTurn). They're the sky's own nearest stars (sky.ts), looking toward
// its pole, so it's another region of space than the one behind the planet.

import { CONFIG } from './config';
import { drawStar, focalLength, randomFrom, starsOfBall, STAR_FIELDS, TINTS } from './sky';

interface Star {
  /** Which way it is from the middle, and how far (1: as far as the lens sees in one direction's 45 degrees). */
  angle: number;
  far: number;
  light: number;
  size: number;
  /** How fast it twinkles, and where in that it begins. */
  pace: number;
  offset: number;
  tint: string;
  /** How much it twinkles (0 to 1), and how fast it turns (the nearest ball: 1). */
  twinkle: number;
  turn: number;
  /** Only for the warp: how far behind the others it comes (0 to 1). It flies past and is gone before they stop. */
  behind?: number;
}

/** How many stars fly past during the warp, and how far apart in depth two drawn places of a streak are. */
const PASSING = 260;
const PARTS = 4;
/** Farther from the middle than this, a star can never come on screen. */
const FARTHEST = 1.6;
/** Seconds the stars take to appear, and sky pixels over which they fade near the planet's place. */
const APPEAR = 0.35;
const EDGE = 8;
/** Once round, at a turn speed of 1 (seconds). */
const ROUND = 300;

const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** Call when the welcome screen opens. Returns what draws them on a see-through picture of w x h sky pixels, `t` seconds after they began to arrive. */
export function welcomeStars() {
  const look = CONFIG.ui.welcome;
  const { layers, layerSlowdown } = CONFIG.sky;
  const all: Star[] = [];
  for (let i = Math.max(0, layers.length - look.starBalls); i < layers.length; i++) {
    const s = starsOfBall(i);
    for (let j = 0; j < s.length; j += STAR_FIELDS) {
      const up = s[j + 1];
      const far = up > 0.05 ? Math.hypot(s[j], s[j + 2]) / up : Infinity;
      if (far > FARTHEST) continue;
      all.push({
        angle: Math.atan2(s[j + 2], s[j]), far, light: s[j + 3], size: s[j + 4], pace: s[j + 5], offset: s[j + 6], tint: TINTS[s[j + 7]],
        twinkle: Math.min(1, layers[i].twinkle * look.starTwinkle), turn: layerSlowdown ** (layers.length - 1 - i),
      });
    }
  }
  if (look.starBalls > 0 && look.warpSeconds > 0) {
    const rand = randomFrom(777);
    for (let n = 0; n < PASSING; n++) {
      all.push({
        angle: rand() * Math.PI * 2, far: 0.15 + rand() * 1.5, light: 0.4 + rand() * 0.6, size: 1, pace: 1, offset: 0,
        tint: TINTS[Math.floor(rand() * TINTS.length)], twinkle: 0, turn: 1, behind: rand() ** 1.5,
      });
    }
  }

  /** How far there's still to go at time t: warpSpeed at first, slowing down hard, 0 once they've stopped. */
  const left = (t: number) => (look.warpSeconds > 0 ? (1 - Math.min(1, t / look.warpSeconds)) ** 3 * look.warpSpeed : 0);
  /** A star's share of its own distance from the middle, with `toGo` left (null: it has flown past). */
  const reach = (s: Star, toGo: number) => {
    if (s.behind === undefined) return 1 / (1 + toGo);
    const depth = toGo - s.behind * look.warpSpeed;
    return depth < 0.04 ? null : 1 / depth;
  };

  return {
    /** Whether they're still arriving at time t: then each frame counts. Afterwards starFps drawings a second do. */
    arriving: (t: number) => look.starBalls > 0 && t < look.warpSeconds + look.warpStreak,
    moving: look.starBalls > 0 && (look.starTwinkle > 0 || look.starTurn > 0),
    /** clear: no star nearer to the middle than this (the planet's place), except streaks passing through. */
    draw(g: CanvasRenderingContext2D, w: number, h: number, clear: number, t: number) {
      const f = focalLength(w, h);
      const [cx, cy] = [w / 2, h / 2];
      const shown = clamp(t / APPEAR);
      const streaks = this.arriving(t) && look.warpStreak > 0;
      // (What's left to go at each place along a streak, from the star back to its tail.)
      const ways = Array.from({ length: streaks ? PARTS + 1 : 1 }, (_, n) => left(t - (look.warpStreak * n) / PARTS));
      const turned = (t * look.starTurn * Math.PI * 2) / ROUND;
      const on = (x: number, y: number) => x > -3 && y > -3 && x < w + 3 && y < h + 3;
      g.clearRect(0, 0, w, h);
      for (const s of all) {
        const at = reach(s, ways[0]);
        if (at === null || (s.behind !== undefined && !streaks)) continue;
        const a = s.angle + turned * s.turn;
        const [dx, dy] = [Math.cos(a) * s.far * f, Math.sin(a) * s.far * f];
        let light = s.light * shown * (1 - s.twinkle + s.twinkle * (0.5 + 0.5 * Math.sin(t * s.pace + s.offset)));
        g.fillStyle = s.tint;
        if (streaks) {
          // (They rush straight outward: the tail is always the end nearest the middle.)
          const tail = reach(s, ways[PARTS])!;
          const length = (at - tail) * s.far * f;
          if (length > 1.5 && on(cx + dx * tail, cy + dy * tail)) {
            const spread = light * (0.35 + 0.65 / (1 + length / 30));
            g.strokeStyle = s.tint;
            g.lineWidth = s.size > 1 ? 1.5 : 1;
            for (let n = 0; n < PARTS; n++) {
              const [from, to] = [reach(s, ways[n])!, reach(s, ways[n + 1])!];
              g.globalAlpha = spread * (1 - n / PARTS);
              g.beginPath();
              g.moveTo(cx + dx * from, cy + dy * from);
              g.lineTo(cx + dx * to, cy + dy * to);
              g.stroke();
            }
          }
        }
        light *= clamp((at * s.far * f - clear) / EDGE);
        // (Held to whole pixels, like the rest of the pixel art.)
        const [x, y] = [Math.round(cx + dx * at - 0.5), Math.round(cy + dy * at - 0.5)];
        if (light <= 0.01 || !on(x, y)) continue;
        g.globalAlpha = light;
        drawStar(g, x, y, s.size, 1);
      }
      g.globalAlpha = 1;
    },
  };
}
