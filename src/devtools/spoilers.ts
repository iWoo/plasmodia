// Spoilers on the tuning page and in the manual: covered with a solid bar until clicked, with one switch for all of them, remembered
// in this browser and shared by both pages. It only keeps people from reading something by accident: the words are still in the page,
// so real secrets never go in these pages at all.

import './spoilers.css';

export interface SpoilerRules {
  /** Settings that are spoilers, each with everything in it, such as "buildings.siphon". */
  settings: string[];
  /** Words that give one away. A setting named after one is covered, and so is any text around the word. */
  words: RegExp;
}

let rules: SpoilerRules | undefined;
let key = '';
/** Everything that covers something: called when the switch changes, to be as it says. */
const covers: ((shown: boolean) => void)[] = [];
const box = Object.assign(document.createElement('input'), { type: 'checkbox' });

const remembered = () => {
  try {
    return localStorage.getItem(key) === 'shown';
  } catch {
    return false;
  }
};
function showAll(shown: boolean) {
  box.checked = shown;
  document.body.classList.toggle('spoilers-shown', shown);
  for (const cover of covers) cover(shown);
}

/** Call first. `name`: the game's, for remembering the switch. */
export function setSpoilers(name: string, r: SpoilerRules | undefined) {
  rules = r;
  key = `${name}.spoilers`;
  showAll(remembered());
  box.onchange = () => {
    try {
      localStorage.setItem(key, box.checked ? 'shown' : 'covered');
    } catch {
      // (Not remembered, then.)
    }
    showAll(box.checked);
  };
  window.addEventListener('storage', (e) => e.key === key && showAll(remembered()));
  window.addEventListener('pageshow', (e) => e.persisted && showAll(remembered()));
}

/** The switch, for the top of the page ('' if the game has no spoilers). */
export function spoilerSwitch(): HTMLElement | string {
  if (!rules) return '';
  const label = document.createElement('label');
  label.append(box, ' Show spoilers');
  return label;
}

export const givesAway = (text: string) => !!rules?.words.test(text);

/** Whether a setting is a spoiler: listed, inside one that is, or named after one. */
export const isSpoiler = (path: string) => !!rules && (rules.settings.some((s) => path === s || path.startsWith(`${s}.`)) || givesAway(path));

/** Something covered. `set` shows or covers it; the switch does so too. */
function cover(set: (shown: boolean) => void) {
  covers.push(set);
  set(box.checked);
}

/** Words covered with a solid bar, in the middle of a text. */
export function coveredText(...kids: (Node | string)[]): HTMLElement {
  const inside = document.createElement('span');
  inside.append(...kids);
  // (Not a button element: those can't run on over several lines.)
  const bar = Object.assign(document.createElement('span'), { className: 'spoiler', role: 'button', tabIndex: 0 });
  bar.append(inside);
  let shown = false;
  const set = (now: boolean) => {
    shown = now;
    bar.classList.toggle('shown', now);
    inside.ariaHidden = String(!now);
    if (now) bar.removeAttribute('aria-label');
    else bar.setAttribute('aria-label', 'Spoiler: show it');
    bar.title = now ? 'Cover it again' : 'Spoiler: click to show it';
  };
  bar.addEventListener('click', () => set(!shown));
  bar.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    set(!shown);
  });
  cover(set);
  return bar;
}

/** A text as it is, or covered if it gives something away. */
export const safely = (text: string): HTMLElement | string => (givesAway(text) ? coveredText(text) : text);

/** A bar in place of whole parts of the page: what it covers is gone until it's clicked. `what`: such as "8 settings". */
export function coverBar(what: string, parts: HTMLElement[]): HTMLButtonElement {
  const bar = Object.assign(document.createElement('button'), { type: 'button', className: 'spoiler-bar' });
  let shown = false;
  const set = (now: boolean) => {
    shown = now;
    bar.textContent = now ? 'Cover this spoiler again' : `Spoiler · ${what} · click to show`;
    bar.classList.toggle('shown', now);
    bar.setAttribute('aria-expanded', String(now));
    for (const p of parts) p.classList.toggle('covered', !now);
  };
  bar.addEventListener('click', () => set(!shown));
  cover(set);
  return bar;
}
