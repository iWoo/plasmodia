// How settings from a game's config.ts are shown for editing: slider ranges and steps, labels,
// colours. Shared by the tuning page (tuningPage.ts) and the in-game Look window (LookPanel.tsx).
// Nothing here knows about any one game: what can't be guessed from a value comes in as SliderHints.

/**
 * What kind of number a setting is, where its value alone can't tell (for its slider). Each
 * entry is a setting's name (the last word of its path, list numbers skipped: "brightness"
 * also covers "sky.layers.3.brightness.1"), or a whole path, where * stands for any one word.
 */
export interface SliderHints {
  /** Shares, strengths and brightnesses: only between 0 and 1. */
  fractions: string[];
  /** Exceptions to `fractions` that can go above 1. */
  aboveOne: string[];
  /** Take decimals even when they're whole numbers now (otherwise a whole number is taken to be a count, in whole steps). */
  decimals: string[];
  /** Can go below 0. */
  signed: string[];
  /** Hand-picked slider ranges, where the usual guess is too wide or too coarse (whole paths, * for any one word). */
  ranges: Record<string, { min: number; max: number; step: number }>;
}

/**
 * Changed settings as a message to paste into the chat with Claude. Test switches (`previewOnly`, by path) are left out, and named at the end.
 * '': nothing else was changed.
 */
export function changesMessage(heading: string, changes: { path: string; from: number | string; to: number | string }[], previewOnly: string[] = []): string {
  const kept = changes.filter((c) => !previewOnly.includes(c.path));
  const left = changes.filter((c) => previewOnly.includes(c.path));
  if (!kept.length) return '';
  return [heading, ...kept.map((c) => `- ${c.path}: ${fmt(c.to)} (was ${fmt(c.from)})`), ...(left.length ? [`Preview only, not included: ${left.map((c) => c.path).join(', ')}`] : [])].join('\n');
}

/** A colour written as #rrggbb (the colour picker only takes those). */
export function isColor(v: unknown): v is string {
  return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
}

export function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** "startVents" -> "Start vents". Labels that are already readable are kept. */
export function humanize(key: string): string {
  if (/[ #:]/.test(key)) return key;
  const words = key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** A set of names and paths (for SliderHints), from lines of them separated by spaces. */
export function list(...lines: string[]): string[] {
  return lines.join(' ').split(/\s+/).filter(Boolean);
}

/** Whether a setting is in one of those lists. */
export function inList(entries: string[], path: string): boolean {
  const parts = path.split('.');
  // Its name: the last word that isn't a list number.
  const name = [...parts].reverse().find((w) => !/^\d+$/.test(w)) ?? '';
  return entries.some((e) => {
    if (!e.includes('.')) return e === name;
    const want = e.split('.');
    // A path matches from its start, as far as the entry goes (so list numbers after it still match).
    return want.length <= parts.length && want.every((w, i) => w === '*' || w === parts[i]);
  });
}

/**
 * A slider's range and step, picked from what kind of number it is and its value now:
 * - whole numbers (counts, tiles, art pixels): whole steps (bigger for big numbers);
 * - decimals: steps of about 1-5% of the value now (0.05 -> 0.001, 0.4 -> 0.01, 2.5 -> 0.1),
 *   finer if the value has more decimals than that;
 * - shares and strengths (hints.fractions) go from 0 to 1; anything else up to about 4 times its value;
 * - signed ones (and anything below 0 now) go as far below 0 as above.
 */
export function sliderRange(row: { path: string; prev: number }, hints: SliderHints): { min: number; max: number; step: number } {
  const picked = Object.entries(hints.ranges).find(([pattern]) => {
    const want = pattern.split('.');
    const parts = row.path.split('.');
    return want.length === parts.length && want.every((w, i) => w === '*' || w === parts[i]);
  });
  if (picked) return picked[1];
  const p = Math.abs(row.prev);
  const fraction = inList(hints.fractions, row.path) && !inList(hints.aboveOne, row.path);
  const whole = !fraction && Number.isInteger(row.prev) && !inList(hints.decimals, row.path);
  const signed = row.prev < 0 || inList(hints.signed, row.path);
  let max: number;
  let step: number;
  if (whole) {
    step = p >= 10000 ? 100 : p >= 1000 ? 10 : p >= 200 ? 5 : 1;
    max = p === 0 ? 10 : niceCeil(Math.max(p * 4, p + 10));
  } else {
    step = p === 0 ? 0.01 : Math.max(0.0001, Math.min(10 ** (Math.floor(Math.log10(p / 2)) - 1), 10 ** -decimals(p)));
    max = fraction ? 1 : p === 0 ? 1 : niceCeil(p * 4);
  }
  return { min: signed ? -max : 0, max, step };
}

/** How many digits after the decimal point (0.07 -> 2, 1.6 -> 1, 3 -> 0). */
function decimals(n: number): number {
  const text = fmt(n);
  const dot = text.indexOf('.');
  return dot < 0 ? 0 : text.length - dot - 1;
}

/** Rounds to the slider's step, without leftovers like 0.07999999. */
export function snap(v: number, step: number): number {
  const d = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  return Number((Math.round(v / step) * step).toFixed(d));
}

/** Rounds up to 1, 2 or 5 times a power of ten (e.g. 1020 -> 2000). */
export function niceCeil(n: number): number {
  const pow = 10 ** Math.floor(Math.log10(n));
  for (const m of [1, 2, 5, 10]) if (m * pow >= n) return m * pow;
  return 10 * pow;
}

export function fmt(n: number | string): string {
  return typeof n === 'string' ? n : String(Math.round(n * 1e6) / 1e6);
}

/** A value in a config by its path, e.g. "sky.nebula.gas.2". */
export function getAt(config: object, path: string): unknown {
  let o: unknown = config;
  for (const k of path.split('.')) o = (o as Record<string, unknown>)[k];
  return o;
}

/** Changes a value in a config by its path (the game reads it from there). */
export function setAt(config: object, path: string, value: number | string) {
  const keys = path.split('.');
  const last = keys.pop()!;
  (keys.length ? (getAt(config, keys.join('.')) as Record<string, unknown>) : (config as Record<string, unknown>))[last] = value;
}

/** One setting, as the tuning page and the manual show it. */
export interface Row {
  /** Where the number lives in CONFIG, e.g. "windmill.cost" or "buildings.solar.cost.metal". */
  path: string;
  /** Its value in config.ts right now (a colour is text like "#5a7a8a"). */
  prev: number | string;
  label: string;
  doc: string;
}
