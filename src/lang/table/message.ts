// How the table shows a text, and turns what's typed back into the form the language files use (ICU):
// a plural as one whole sentence per form, so nobody has to edit {count, plural, ...} by hand, and
// apostrophes as they're typed (the files need l'{planet} written as l''{planet}).

export interface Shape {
  /** What the plural counts, such as "count" (null: it has no plural). */
  counts: string | null;
  /** The sentences to edit: one, or for a plural one per form ("one", "other"). */
  boxes: { form: string; text: string }[];
}

const FORMS = ['one', 'other'];
/** An inserted value, such as {planet} or {share, number, percent}. */
const VALUE = /\{[^{}]*\}/g;

const plain = (text: string) => text.replace(/''/g, "'");
const quoted = (text: string) => text.replace(/'(?=[{}<#'])/g, "''");

/** Where the bracket that opens at `at` closes (-1: nowhere). */
function closing(text: string, at: number) {
  let depth = 0;
  for (let i = at; i < text.length; i++) {
    if (text[i] === '{') depth++;
    if (text[i] === '}' && --depth === 0) return i;
  }
  return -1;
}

/** A text from a file, as the boxes to edit. */
export function read(message: string): Shape {
  // (What this can't take apart safely is shown exactly as it is in the file.)
  const asItIs = { counts: null, boxes: [{ form: '', text: plain(message) }] };
  const starts = [...message.matchAll(/\{(\w+),\s*plural,\s*/g)];
  if (starts.length !== 1) return asItIs;
  const [start] = starts;
  const end = closing(message, start.index);
  const before = message.slice(0, start.index);
  const after = message.slice(end + 1);
  if (end < 0 || /#/.test(before + after)) return asItIs;
  const boxes: Shape['boxes'] = [];
  let at = start.index + start[0].length;
  while (at < end) {
    const form = /^\s*(\w+)\s*\{/.exec(message.slice(at, end));
    if (!form) break;
    const open = at + form[0].length - 1;
    const close = closing(message, open);
    boxes.push({ form: form[1], text: plain(before + message.slice(open + 1, close) + after) });
    at = close + 1;
  }
  if (message.slice(at, end).trim() || boxes.map((b) => b.form).join() !== FORMS.join()) return asItIs;
  return { counts: start[1], boxes };
}

/** The boxes as a text for the file. Nothing typed: ''. */
export function write({ counts, boxes }: Shape): string {
  if (boxes.every((b) => !b.text.trim())) return '';
  if (!counts) return quoted(boxes[0].text);
  return `{${counts}, plural, ${boxes.map((b) => `${b.form} {${quoted(b.text)}}`).join(' ')}}`;
}

/** The same boxes, empty: to translate into. */
export const emptied = (shape: Shape): Shape => ({ ...shape, boxes: shape.boxes.map((b) => ({ ...b, text: '' })) });

export const same = (a: Shape, b: Shape) => a.counts === b.counts && a.boxes.length === b.boxes.length && a.boxes.every((x, i) => x.text === b.boxes[i].text);

const values = (text: string) => [...new Set(text.match(VALUE) ?? [])].sort();
const lines = (text: string) => text.split('\n').length;

/** What's wrong with a text, compared with the English it goes with (null: nothing). */
export function problem(shape: Shape, english: Shape): string | null {
  if (shape.boxes.every((b) => !b.text.trim())) return null;
  if (shape.boxes.length !== english.boxes.length) return 'The English has another number of forms: ask Claude.';
  for (const [i, { text }] of shape.boxes.entries()) {
    if (!text.trim()) return 'Fill in both forms.';
    if (/[{}]/.test(text.replace(VALUE, ''))) return 'A bracket { } is missing.';
    const model = english.boxes[i].text;
    const wanted = values(model);
    const got = values(text);
    const lost = wanted.filter((v) => !got.includes(v));
    const extra = got.filter((v) => !wanted.includes(v));
    if (lost.length) return `Must also have ${lost.join(' and ')}, exactly like that.`;
    if (extra.length) return `The game has nothing to put in ${extra.join(' and ')}.`;
    if (lines(text) !== lines(model)) return `Must have ${lines(model)} line${lines(model) === 1 ? '' : 's'}.`;
  }
  return null;
}

/** How much longer it is than the English: 0.25 = a quarter longer (its worst box; inserted values don't count). */
export function longer(shape: Shape, english: Shape): number {
  const length = (text: string) => Math.max(1, text.replace(VALUE, '').trim().length);
  return Math.max(...shape.boxes.map((b, i) => length(b.text) / length((english.boxes[i] ?? english.boxes[0]).text))) - 1;
}
