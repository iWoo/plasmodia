// The game loop. Game logic runs at a fixed 60 steps per second, so it behaves
// the same on fast and slow computers. Drawing happens once per screen refresh
// (or less often, if minFrameTime asks for it). Screens faster than 60 Hz
// refresh between steps, so render gets `alpha`: how far it is (0–1) from the
// last step to the next, to draw moving things smoothly in between.

export const STEP = 1 / 60;

/**
 * Time spent so far (milliseconds) in game steps and in drawing, and how many of each (see LoopMeter).
 */
export const loopStats = { updateMs: 0, steps: 0, renderMs: 0, frames: 0 };

/**
 * How many screen refreshes to show each frame for: a whole number, so they all show equally long.
 * It's the nearest to the frame time asked for, so on a 144 Hz screen "60 a second" is every 2nd refresh
 * (72). Halfway between two (90 Hz), it's the slower one (45), which saves battery.
 */
export function refreshesPerFrame(frameMs: number, refreshMs: number): number {
  return Math.max(1, Math.ceil(frameMs / refreshMs - 0.45));
}

/** Works out how long the screen's refreshes are (milliseconds), from when they come. Call it at each one. */
function refreshMeter(): (now: number) => number {
  const SAMPLES = 32;
  const gaps: number[] = [];
  let last = 0;
  // (Until it's known: the most common.)
  let each = 1000 / 60;
  return (now) => {
    const gap = now - last;
    last = now;
    // (Not across a pause, like another browser tab.)
    if (gap <= 0 || gap > 100) return each;
    gaps.push(gap);
    if (gaps.length === SAMPLES) {
      // A busy moment makes some gaps longer, never shorter: so one from the shorter end.
      gaps.sort((a, b) => a - b);
      each = gaps[SAMPLES >> 2];
      gaps.length = 0;
    }
    return each;
  };
}

/** Measures the loop between one reading and the next. */
export class LoopMeter {
  private last = { at: performance.now(), frames: 0, ms: 0 };

  /**
   * Frames per second since the last reading, and how busy the game's own code kept the
   * computer's processor (CPU) meanwhile, as a percentage of the time.
   */
  read(): { fps: number; cpu: number } {
    const now = performance.now();
    const ms = loopStats.updateMs + loopStats.renderMs;
    const last = this.last;
    const elapsed = Math.max(1, now - last.at);
    this.last = { at: now, frames: loopStats.frames, ms };
    return { fps: ((loopStats.frames - last.frames) * 1000) / elapsed, cpu: ((ms - last.ms) / elapsed) * 100 };
  }
}

export function startLoop(
  update: (dt: number) => void,
  render: (frameDt: number, alpha: number) => void,
  /** Shortest time between frames in seconds (0 = every screen refresh). */
  minFrameTime: () => number = () => 0,
): () => void {
  let last = performance.now();
  let pending = 0;
  let handle = 0;
  const refresh = refreshMeter();

  const tick = (now: number) => {
    handle = requestAnimationFrame(tick);
    // Skip this refresh if the frame before should still be showing (half a refresh's margin allows for timer jitter).
    const each = refresh(now);
    if (now - last < (refreshesPerFrame(minFrameTime() * 1000, each) - 0.5) * each) return;
    // Cap the gap, e.g. after switching back from another browser tab.
    const frameDt = Math.min((now - last) / 1000, 0.1);
    last = now;
    pending += frameDt;
    const t0 = performance.now();
    while (pending >= STEP) {
      update(STEP);
      pending -= STEP;
      loopStats.steps++;
    }
    const t1 = performance.now();
    render(frameDt, pending / STEP);
    loopStats.updateMs += t1 - t0;
    loopStats.renderMs += performance.now() - t1;
    loopStats.frames++;
  };
  handle = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(handle);
}
