// Plays a long track (music, ambience) a little at a time from its file, so it's never unpacked into
// memory as a whole: a 3-minute song would take about 70 MB that way. It loops by fading its end
// into its start, which also hides the short gap MP3 files have there. It pauses while the game is hidden.

export interface StreamOptions {
  /** 0–1. */
  volume?: number;
  /** Seconds its end and start overlap (at most a third of the track). */
  crossfade?: number;
}

/** An even fade in, as steps from 0 to 1 (out: backwards). Two at once stay as loud as one. */
const FADE_IN = Float32Array.from({ length: 33 }, (_, i) => Math.sin((i / 32) * (Math.PI / 2)));

export class StreamLoop {
  /** Two players of the same file, taking turns. */
  private players: { el: HTMLAudioElement; gain: GainNode; unlocked: boolean }[];
  private now = 0;
  private out: GainNode;
  private volume: number;
  private crossfade: number;
  private stopping = 0;
  /** It should be heard (it may still be waiting for the first click, or for the game to be shown). */
  playing = false;
  private ctx: AudioContext;

  constructor(ctx: AudioContext, to: AudioNode, url: string, { volume = 1, crossfade = 4 }: StreamOptions = {}) {
    this.ctx = ctx;
    this.volume = volume;
    this.crossfade = crossfade;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(to);
    this.players = [0, 1].map((n) => {
      const el = new Audio();
      // (Nothing is downloaded until it's first needed.)
      el.preload = 'none';
      el.src = url;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      // (Through Web Audio, as iPhones ignore a player's own volume.)
      ctx.createMediaElementSource(el).connect(gain).connect(this.out);
      el.addEventListener('timeupdate', () => n === this.now && this.playing && this.left() <= this.overlap() && this.turn());
      // (In case the browser was too busy to notice in time.)
      el.addEventListener('ended', () => n === this.now && this.playing && this.turn());
      return { el, gain, unlocked: false };
    });
    document.addEventListener('visibilitychange', this.shown);
  }

  /** Call from clicks, key presses and lifted fingers: phones only let a player start by itself later if one of those has started it once. */
  unlock() {
    for (const p of this.players) {
      if (p.unlocked) continue;
      p.el.play().then(
        () => {
          p.unlocked = true;
          if (!this.playing || p !== this.players[this.now]) p.el.pause();
        },
        () => {},
      );
    }
  }

  /** Fades in (going on from where it stopped). */
  start(seconds = 2) {
    clearTimeout(this.stopping);
    this.playing = true;
    const p = this.players[this.now];
    const t = this.ctx.currentTime;
    p.gain.gain.cancelScheduledValues(t);
    p.gain.gain.setValueAtTime(1, t);
    this.out.gain.setTargetAtTime(this.volume, t, Math.max(0.01, seconds / 4));
    // (Refused before the first click: `unlock` starts it.)
    if (!document.hidden) void p.el.play().catch(() => {});
  }

  /** Fades out, then pauses. */
  stop(seconds = 2) {
    if (!this.playing) return;
    this.playing = false;
    this.out.gain.setTargetAtTime(0, this.ctx.currentTime, Math.max(0.01, seconds / 4));
    this.stopping = window.setTimeout(() => this.pause(), seconds * 1500);
  }

  setVolume(volume: number) {
    this.volume = volume;
    if (this.playing) this.out.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.05);
  }

  setCrossfade(seconds: number) {
    this.crossfade = seconds;
  }

  /** Seconds in, and how long it is (0 until its start has arrived). */
  get position() {
    return this.players[this.now].el.currentTime;
  }
  get duration() {
    const d = this.players[this.now].el.duration;
    return Number.isFinite(d) ? d : 0;
  }
  seek(seconds: number) {
    this.players[this.now].el.currentTime = Math.max(0, Math.min(this.duration, seconds));
  }

  /** Stops for good and lets go of the file. */
  destroy() {
    clearTimeout(this.stopping);
    this.playing = false;
    document.removeEventListener('visibilitychange', this.shown);
    for (const { el } of this.players) {
      el.pause();
      el.removeAttribute('src');
      el.load();
    }
    this.out.disconnect();
  }

  private left() {
    return this.duration ? this.duration - this.position : Infinity;
  }
  private overlap() {
    return Math.min(this.crossfade, this.duration / 3);
  }

  /** The other player starts from the beginning while this one fades out. */
  private turn() {
    const old = this.players[this.now];
    const seconds = Math.max(0.05, Math.min(this.overlap(), this.left()));
    this.now = 1 - this.now;
    const next = this.players[this.now];
    const t = this.ctx.currentTime;
    next.el.currentTime = 0;
    void next.el.play().catch(() => {});
    for (const [p, curve] of [[next, FADE_IN], [old, FADE_IN.slice().reverse()]] as const) {
      p.gain.gain.cancelScheduledValues(t);
      p.gain.gain.setValueCurveAtTime(curve, t, seconds);
    }
  }

  private pause() {
    for (const { el } of this.players) el.pause();
  }

  private shown = () => {
    if (document.hidden) this.pause();
    else if (this.playing) void this.players[this.now].el.play().catch(() => {});
  };
}
