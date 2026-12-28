// Loads the "sounds" section of public/assets/manifest.json and plays them.
// Long tracks go in its "streams" section instead: they're streamed, not loaded whole (stream.ts).
// Sounds made by code (synth.ts) are added with `make`.
// The rest of the game asks for sounds by name (e.g. "sfx.explosion"), never by file.

import { GAME_ID } from './settings';
import { StreamLoop } from './stream';
import { type Recipe, render, seamless } from './synth';

/** One entry in the manifest's "sounds" section. Only `file` is required. */
interface SoundEntry {
  file: string;
  /** 0–1 (can go above 1 to boost a quiet file). */
  volume?: number;
  /** Random pitch change per play, e.g. 0.05 = up to 5% higher or lower. */
  pitchVariation?: number;
  /** How many copies of this sound may play at the same time. */
  maxVoices?: number;
  /** Shortest time (seconds) between two starts of this sound. */
  minGap?: number;
  /**
   * When a bigger tier has no file of its own, this sound plays at this pitch
   * per tier up (above 1 = higher/brighter, below 1 = deeper). Default: CONFIG.audio.pitchPerTier.
   */
  pitchPerTier?: number;
}

/** One entry in the manifest's "streams" section: a long, looping track. Only `file` is required. */
interface StreamEntry {
  file: string;
  volume?: number;
  /** Seconds its end fades into its start as it loops (default 4). */
  crossfade?: number;
}

interface LoadedSound {
  buffer: AudioBuffer;
  /** The manifest's own file, while a replacement is used (see replace). */
  original?: AudioBuffer;
  volume: number;
  pitchVariation: number;
  maxVoices: number;
  minGap: number;
  pitchPerTier?: number;
  playing: number;
  lastStart: number;
}

export interface PlayOptions {
  /** Extra volume factor, 0–1. */
  volume?: number;
  /** Playback speed: below 1 is lower and slower. */
  pitch?: number;
  /** Left (-1) to right (1). */
  pan?: number;
  /** Play it even if it's playing too often (ShipArt's play buttons). */
  always?: boolean;
}

const ASSET_ROOT = `${import.meta.env.BASE_URL}assets/`;
const CACHE_BUST = import.meta.env.DEV ? `?t=${Date.now()}` : '';
/** The two kinds of sound the player sets apart: short ones (effects), and long tracks (music). */
export type SoundKind = 'effects' | 'music';
export interface SoundLevel {
  on: boolean;
  /** 0 to 1, as on a slider (1 = as loud as the game was made). */
  volume: number;
}

/** A wall between the listener and the music: the highest tones that get through (hertz), how loud it is, and how much a large room echoes with it (0 to 1). */
export interface Muffle {
  high: number;
  level: number;
  echo: number;
}
/** A filter at this many hertz lets everything through. */
const OPEN = 20000;

/** A kind's level as remembered from the last visit. */
function savedLevel(kind: SoundKind): SoundLevel {
  try {
    const volume = parseFloat(localStorage.getItem(`${GAME_ID}.${kind}Volume`) ?? '1');
    // (soundOn: one switch for everything, before there were two.)
    const on = localStorage.getItem(`${GAME_ID}.${kind}On`) ?? localStorage.getItem(`${GAME_ID}.soundOn`);
    return { on: on !== 'off', volume: volume >= 0 && volume <= 1 ? volume : 1 };
  } catch {
    return { on: true, volume: 1 };
  }
}

export class Sounds {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sounds = new Map<string, LoadedSound>();
  /** Looping sounds playing now (engine hum...), by name: see setLoop. */
  private loops = new Map<string, { source: AudioBufferSourceNode; gain: GainNode; level: number; pitch: number }>();
  private masterVolume = 1;
  /** Long tracks, by name, and the one that should play now. */
  private streams = new Map<string, StreamLoop>();
  private stream: string | null = null;
  /** How loud each kind is, and whether it's muted. Remembered between visits: see setLevel. */
  readonly levels: Record<SoundKind, SoundLevel> = { effects: savedLevel('effects'), music: savedLevel('music') };
  /** Each kind's own volume, on its way to `master`. */
  private outputs: Record<SoundKind, GainNode> | null = null;
  /** What the music goes through once it has been muffled (see muffleMusic), and the wall it's behind now. */
  private muffler: { filters: BiquadFilterNode[]; direct: GainNode; wet: GainNode; echo: ConvolverNode } | null = null;
  private wall: Muffle | null = null;
  /** Human-readable list of anything that failed to load. Shown on screen. */
  problems: string[] = [];

  /** Load every sound in the manifest. Never throws: problems are listed instead. */
  static async load(masterVolume: number): Promise<Sounds> {
    const sounds = new Sounds();
    sounds.masterVolume = masterVolume;
    try {
      // On phones: play along with the player's own music instead of stopping it (Safari 16.4 and later).
      // (The phone's silent switch then mutes the game, as with other games.)
      const session = (navigator as { audioSession?: { type: string } }).audioSession;
      if (session) session.type = 'ambient';
      sounds.ctx = new AudioContext();
      sounds.master = sounds.ctx.createGain();
      sounds.master.connect(sounds.ctx.destination);
      const output = (kind: SoundKind) => {
        const gain = sounds.ctx!.createGain();
        gain.gain.value = sounds.gainOf(kind);
        gain.connect(sounds.master!);
        return gain;
      };
      const outputs = (sounds.outputs = { effects: output('effects'), music: output('music') });
      sounds.ctx.addEventListener('statechange', () => sounds.playStream());
      sounds.applyVolume();
      sounds.listen();
      const res = await fetch(ASSET_ROOT + 'manifest.json', { cache: 'no-store' });
      const manifest = (await res.json()) as { sounds?: Record<string, SoundEntry>; streams?: Record<string, StreamEntry> };
      for (const [name, e] of Object.entries(manifest.streams ?? {})) sounds.streams.set(name, new StreamLoop(sounds.ctx, outputs.music, ASSET_ROOT + e.file, e));
      await Promise.all(Object.entries(manifest.sounds ?? {}).map(([name, e]) => sounds.loadSound(name, e)));
    } catch (e) {
      sounds.problems.push(`sound: ${(e as Error).message}`);
    }
    return sounds;
  }

  private async loadSound(name: string, entry: SoundEntry) {
    if (!entry.file) {
      this.problems.push(`${name}: no "file" in manifest`);
      return;
    }
    try {
      const res = await fetch(ASSET_ROOT + entry.file + CACHE_BUST);
      if (!res.ok) throw new Error();
      const buffer = await this.ctx!.decodeAudioData(await res.arrayBuffer());
      this.sounds.set(name, {
        buffer,
        volume: entry.volume ?? 1,
        pitchVariation: entry.pitchVariation ?? 0.05,
        maxVoices: entry.maxVoices ?? 4,
        minGap: entry.minGap ?? 0.03,
        pitchPerTier: entry.pitchPerTier,
        playing: 0,
        lastStart: -Infinity,
      });
    } catch {
      this.problems.push(`${name}: could not load or play ${entry.file}`);
    }
  }

  /**
   * Adds sounds made from recipes, by name. They're worked out in the background, so nothing waits for
   * them. A sound file in the manifest with the same name is used instead.
   */
  async make(recipes: Record<string, Recipe>) {
    if (!this.ctx) return;
    for (const [name, recipe] of Object.entries(recipes)) {
      if (this.sounds.has(name)) continue;
      try {
        const raw = await render(recipe);
        const buffer = recipe.loop ? seamless(raw, recipe.loop) : raw;
        // (No random pitch: they're tuned to each other.)
        this.sounds.set(name, { buffer, volume: 1, pitchVariation: 0, maxVoices: 3, minGap: 0.08, playing: 0, lastStart: -Infinity });
      } catch (e) {
        this.problems.push(`${name}: could not be made (${(e as Error).message})`);
      }
    }
  }

  /**
   * Browsers only let sound start while the player clicks, presses a key, or lifts a finger (not yet
   * as it touches down). It keeps listening: a phone call or another app can stop the sound later.
   */
  private listen() {
    for (const type of ['pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(type, this.wake, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void this.ctx?.suspend();
      else this.wake();
    });
  }

  /** Starts the sound output if it's off and may be on. */
  private wake = () => {
    if (!this.ctx || !this.enabled || document.hidden) return;
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
    if (this.heard('music')) for (const s of this.streams.values()) s.unlock();
  };

  /** Whether a kind can be heard: not muted, and its slider not at 0. */
  private heard(kind: SoundKind) {
    return this.levels[kind].on && this.levels[kind].volume > 0;
  }
  /** Whether anything can be heard. */
  get enabled() {
    return this.heard('effects') || this.heard('music');
  }
  /** (Squared: ears hear loudness that way, so the slider feels even.) */
  private gainOf(kind: SoundKind) {
    return this.heard(kind) ? this.levels[kind].volume ** 2 : 0;
  }

  private applyVolume() {
    if (!this.ctx || !this.master || !this.outputs) return;
    const now = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.masterVolume, now, 0.02);
    for (const kind of ['effects', 'music'] as const) this.outputs[kind].gain.setTargetAtTime(this.gainOf(kind), now, 0.02);
    this.playStream();
  }

  /** Which long track plays (null: none): the one before fades out as it fades in, over about this many seconds. */
  setStream(name: string | null, seconds = 3) {
    if (name === this.stream) return;
    this.stream = name;
    this.playStream(seconds);
  }

  /**
   * (Switched off, they stop, to save battery. And they never play while the sound output is asleep:
   * nothing would be heard, but a phone would stop the player's own music for it.)
   */
  private playStream(seconds = 0.5) {
    const awake = this.ctx?.state === 'running';
    for (const [name, s] of this.streams) {
      const on = awake && this.heard('music') && name === this.stream;
      if (on && !s.playing) s.start(seconds);
      else if (!on) s.stop(awake ? seconds : 0);
    }
  }

  /** Mutes everything, or unmutes it again. */
  toggle() {
    const on = !(this.levels.effects.on || this.levels.music.on);
    this.setLevel('effects', { on });
    this.setLevel('music', { on });
  }

  /** Mutes or unmutes a kind of sound, or sets how loud it is (and remembers it). */
  setLevel(kind: SoundKind, change: Partial<SoundLevel>) {
    const level = Object.assign(this.levels[kind], change);
    try {
      localStorage.setItem(`${GAME_ID}.${kind}On`, level.on ? 'on' : 'off');
      localStorage.setItem(`${GAME_ID}.${kind}Volume`, String(level.volume));
    } catch {
      // Storage blocked (private window): it just isn't remembered.
    }
    this.applyVolume();
    if (this.enabled) this.wake();
    // Nothing to hear: once it has faded out, let go of the phone's audio altogether.
    else setTimeout(() => !this.enabled && void this.ctx?.suspend(), 900);
  }

  /**
   * Use other audio for a sound (a file's contents), or its own file again (null). Returns false
   * if the browser can't decode it. Copies are kept, since decoding takes the data over.
   */
  async replace(name: string, data: ArrayBuffer | null): Promise<boolean> {
    const s = this.sounds.get(name);
    if (!s || !this.ctx) return false;
    if (!data) {
      if (s.original) s.buffer = s.original;
      s.original = undefined;
      return true;
    }
    try {
      const buffer = await this.ctx.decodeAudioData(data.slice(0));
      s.original ??= s.buffer;
      s.buffer = buffer;
      return true;
    } catch {
      return false;
    }
  }

  /** The replacement playing for a sound became its own file (written into the game): keep playing it, as its own. */
  adopt(name: string) {
    const s = this.sounds.get(name);
    if (s) s.original = undefined;
  }

  /** Whether a sound plays a replacement now (see replace). */
  isReplaced(name: string) {
    return !!this.sounds.get(name)?.original;
  }

  /** A sound's length in seconds (0 if it's missing). */
  duration(name: string) {
    return this.sounds.get(name)?.buffer.duration ?? 0;
  }

  /** True if the manifest has a sound with this name (and it loaded). */
  has(name: string) {
    return this.sounds.has(name);
  }

  /** The sound's own pitch change per tier from the manifest, if it has one. */
  pitchPerTier(name: string) {
    return this.sounds.get(name)?.pitchPerTier;
  }

  /**
   * A looping sound (an engine hum...): call it every step with how loud it
   * should be now (0–1, times its manifest volume) and its pitch. It fades
   * smoothly to the new level; at 0 it fades out and stops. Muting (M) silences it too.
   * `fade`: about how slowly (seconds).
   */
  setLoop(name: string, level: number, pitch = 1, fade = 0.07) {
    const ctx = this.ctx;
    const s = this.sounds.get(name);
    if (!ctx || !this.master || !s) return;
    const now = ctx.currentTime;
    let loop = this.loops.get(name);
    if (level <= 0.001) {
      if (!loop) return;
      // Fade out, then stop.
      loop.gain.gain.setTargetAtTime(0, now, fade);
      loop.source.stop(now + fade * 6);
      this.loops.delete(name);
      return;
    }
    if (!loop) {
      if (ctx.state !== 'running') return;
      const source = ctx.createBufferSource();
      source.buffer = s.buffer;
      source.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(gain).connect(this.outputs!.effects);
      // Start somewhere in the loop, so it doesn't always begin the same way.
      source.start(now, Math.random() * s.buffer.duration);
      loop = { source, gain, level: 0, pitch: 1 };
      this.loops.set(name, loop);
    }
    // (Only when something changed: every request is kept by the browser.)
    if (level !== loop.level) loop.gain.gain.setTargetAtTime(s.volume * level, now, fade);
    if (pitch !== loop.pitch) loop.source.playbackRate.setTargetAtTime(pitch, now, 0.15);
    loop.level = level;
    loop.pitch = pitch;
  }

  /** Waiting to stop feeding the echo, once it has faded. */
  private echoOff = 0;

  /** The music as if it came through a wall (null: as it is). Call it every step, like setLoop: it only does something when that changes. */
  muffleMusic(wall: Muffle | null) {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.outputs || wall === this.wall) return;
    this.wall = wall;
    if (!this.muffler) {
      // Two filters one after the other (one alone lets too much through), and beside them the echo of a large room.
      const filters = [0, 1].map(() => new BiquadFilterNode(ctx, { type: 'lowpass', frequency: OPEN, Q: 0.5 }));
      const direct = new GainNode(ctx);
      const wet = new GainNode(ctx, { gain: 0 });
      const answer = ctx.createBuffer(2, ctx.sampleRate * 2.5, ctx.sampleRate);
      for (const c of [0, 1]) {
        const data = answer.getChannelData(c);
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp((-6.9 * i) / data.length);
      }
      const echo = new ConvolverNode(ctx, { buffer: answer });
      this.outputs.music.disconnect();
      this.outputs.music.connect(filters[0]).connect(filters[1]).connect(direct).connect(this.master);
      echo.connect(wet).connect(this.master);
      this.muffler = { filters, direct, wet, echo };
    }
    const { filters, direct, wet, echo } = this.muffler;
    const to = (param: AudioParam, v: number) => param.setTargetAtTime(v, ctx.currentTime, 0.25);
    for (const f of filters) to(f.frequency, wall?.high ?? OPEN);
    to(direct.gain, wall ? wall.level * (1 - wall.echo * 0.5) : 1);
    to(wet.gain, wall?.echo ?? 0);
    // (The echo is the heavy part: it's only fed while it's heard.)
    // (One wait at a time: going in and out quickly would cut it off twice.)
    clearTimeout(this.echoOff);
    if (wall) filters[1].connect(echo);
    else this.echoOff = window.setTimeout(() => filters[1].disconnect(echo), 2000);
  }

  /** Whether sound can play now (or is switched off, so there's nothing to wait for). */
  get awake() {
    return !this.ctx || !this.enabled || this.ctx.state === 'running';
  }

  /** For sound made live (not from a file or a recipe): where to send it. Null while nothing would be heard. */
  get live(): { ctx: AudioContext; out: AudioNode } | null {
    return this.ctx?.state === 'running' && this.outputs && this.heard('effects') ? { ctx: this.ctx, out: this.outputs.effects } : null;
  }

  /** Plays a sound that may be what wakes the sound output (the first tap): it waits a moment for that, and is left out if it'd come too late. */
  playSoon(name: string, opts: PlayOptions = {}) {
    if (!this.ctx || !this.enabled) return;
    if (this.ctx.state === 'running') return this.play(name, opts);
    // (Not yet as a finger touches down: asking too early can leave a phone's sound stuck asleep.)
    if (navigator.userActivation && !navigator.userActivation.isActive) return;
    const asked = performance.now();
    void this.ctx.resume().then(() => performance.now() - asked < 400 && this.play(name, opts)).catch(() => {});
  }

  /** Play a sound by name. Quietly does nothing if it's missing, muted or playing too often. */
  play(name: string, opts: PlayOptions = {}) {
    const ctx = this.ctx;
    const s = this.sounds.get(name);
    if (!ctx || !this.master || !s || !this.heard('effects') || ctx.state !== 'running') return;
    const volume = s.volume * (opts.volume ?? 1);
    if (volume <= 0.001) return;
    const now = ctx.currentTime;
    if (!opts.always && (s.playing >= s.maxVoices || now - s.lastStart < s.minGap)) return;

    const source = ctx.createBufferSource();
    source.buffer = s.buffer;
    source.playbackRate.value = (opts.pitch ?? 1) * (1 + (Math.random() * 2 - 1) * s.pitchVariation);
    const gain = ctx.createGain();
    gain.gain.value = volume;
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, opts.pan ?? 0));
    source.connect(gain).connect(panner).connect(this.outputs!.effects);
    s.playing++;
    s.lastStart = now;
    source.onended = () => s.playing--;
    source.start();
  }
}
