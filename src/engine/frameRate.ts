// How often a game draws, to save battery: a limit the player picks, which goes up for a moment
// while the view moves or they do something, so a low limit still feels smooth to play.
// Pick limits that divide evenly into 60 (60, 30, 15): others show some frames longer than others.

import { loadSetting, saveSetting } from './settings';

/** What the player's own choice is saved as. */
const SETTING = 'frameLimit';

/** The limit to start with: the player's own choice, or else `touch` on phones and tablets and the first of `caps` on computers. `older`: a choice saved some other way by an older version, if there's none here. */
export function startingFrameCap(caps: number[], touch: number, older = 0): number {
  const saved = Number(loadSetting(SETTING) ?? older);
  if (caps.includes(saved)) return saved;
  return matchMedia('(pointer: coarse)').matches ? touch : caps[0];
}

/** Remembers the player's own choice. (Not the default: a better one can then still reach everyone else.) */
export function saveFrameCap(fps: number) {
  saveSetting(SETTING, String(fps));
}

/** Signs that the player is doing something. */
const SIGNS = ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'keydown'];

export class FrameRate {
  /** The chosen limit (frames per second). */
  cap: number;
  /** When the player last touched, clicked, scrolled, typed or moved the mouse (performance.now). */
  private activeAt = -Infinity;
  private boost: () => { fps: number; seconds: number };
  private moving: () => boolean;

  /**
   * `boost`: at least this many frames per second while something moves or the player is active, and
   * this many seconds after. `moving`: whether the view is moving by itself now (an animation).
   */
  constructor(cap: number, boost: () => { fps: number; seconds: number }, moving: () => boolean) {
    this.cap = cap;
    this.boost = boost;
    this.moving = moving;
    // (Heard before anything else, wherever it happens.)
    for (const s of SIGNS) window.addEventListener(s, this.active, { capture: true, passive: true });
  }

  private active = () => {
    this.activeAt = performance.now();
  };

  /** The most frames per second right now. */
  get now(): number {
    const { fps, seconds } = this.boost();
    if (this.cap >= fps) return this.cap;
    return this.moving() || performance.now() - this.activeAt < seconds * 1000 ? fps : this.cap;
  }

  destroy() {
    for (const s of SIGNS) window.removeEventListener(s, this.active, { capture: true });
  }
}
