// The manual: how a game's mechanics work, a tab for each group of them, and under each subject the settings behind it. The
// settings are the tuning page's (tuningPage.ts), with the same edits. Each game has a small page that calls manualPage with its own text.

import { settingsParts, type TuningOptions } from './tuningPage';
import { coverBar, coveredText, givesAway, spoilerSwitch } from './spoilers';
import './manual.css';

/** A paragraph, a list, or a table (its first row is the heading). **Two stars** make words bold, ||two bars|| cover a spoiler. */
export type ManualBlock = string | { list: string[] } | { table: string[][] };

export interface ManualTopic {
  id: string;
  title: string;
  /** All of it is a spoiler, its title too. */
  spoiler?: boolean;
  text: ManualBlock[];
  /** The settings behind it: paths in the config ("weather" is everything in it). The longest path that fits decides the subject. */
  settings: string[];
}

export interface ManualTab {
  id: string;
  title: string;
  about: string;
  /** Its text is still to be written: only the settings so far. */
  unwritten?: boolean;
  topics: ManualTopic[];
}

const within = (path: string, setting: string) => path === setting || path.startsWith(`${setting}.`);

/** The subject a setting belongs to in these tabs, if there is one. */
export function topicOf(tabs: ManualTab[], path: string): { tab: ManualTab; topic: ManualTopic } | undefined {
  let best: { tab: ManualTab; topic: ManualTopic } | undefined;
  let length = 0;
  for (const tab of tabs)
    for (const topic of tab.topics)
      for (const s of topic.settings) if (s.length > length && within(path, s)) [best, length] = [{ tab, topic }, s.length];
  return best;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}
const bold = (text: string) => text.split('**').map((part, i) => (i % 2 ? el('b', { textContent: part }) : part));
/** (Something that gives a spoiler away without being marked is covered as well, all of it, so a forgotten mark does no harm.) */
const rich = (text: string) => text.split('||').flatMap((part, i) => (!open && (i % 2 || givesAway(part)) ? [coveredText(...bold(part))] : bold(part)));
/** In a subject that's covered as a whole: its words aren't covered a second time. */
let open = false;

function block(b: ManualBlock): HTMLElement {
  if (typeof b === 'string') return el('p', {}, ...rich(b));
  if ('list' in b) return el('ul', {}, ...b.list.map((line) => el('li', {}, ...rich(line))));
  const [head, ...lines] = b.table;
  return el(
    'div',
    { className: head.length > 3 ? 'facts wide' : 'facts' },
    el('table', {}, el('thead', {}, el('tr', {}, ...head.map((h) => el('th', { textContent: h })))), el('tbody', {}, ...lines.map((line) => el('tr', {}, ...line.map((cell, i) => el(i ? 'td' : 'th', {}, ...rich(cell))))))),
  );
}

export interface ManualOptions {
  tuning: TuningOptions;
  /** The pages above it, for the line at the top. */
  above: { name: string; href: string }[];
  intro: string;
  tabs: ManualTab[];
}

/** Builds the page inside the element with id "manual". The address says what's open: #tab, or #tab/subject. */
export function manualPage({ tuning, above, intro, tabs }: ManualOptions) {
  // (No links to the manual from inside it.)
  const settings = settingsParts({ ...tuning, manual: undefined });
  const views = new Map<string, HTMLElement>();
  const main = el('main');
  const nav = el('nav', { ariaLabel: 'Mechanics' }, ...tabs.map((tab) => el('a', { href: `#${tab.id}`, textContent: tab.title, className: tab.unwritten ? 'unwritten' : '' })));
  document.getElementById('manual')!.append(
    el(
      'header',
      {},
      el('h1', {}, ...above.flatMap((a) => [el('a', { href: a.href, textContent: a.name }), ' / ']), `Manual  ·  build v${tuning.build}`),
      el('p', { textContent: intro }),
      el('div', { className: 'bar' }, spoilerSwitch(), settings.count, settings.copy),
      nav,
    ),
    main,
  );

  // (Made when it's first opened: some have hundreds of settings.)
  const viewOf = (tab: ManualTab) => {
    const have = views.get(tab.id);
    if (have) return have;
    const view = el(
      'article',
      {},
      el('h2', { textContent: tab.title }),
      el('p', { className: 'about' }, ...rich(tab.about)),
      ...(tab.unwritten ? [el('p', { className: 'to-write', textContent: 'The description isn’t written yet. Its settings are already here.' })] : []),
      ...tab.topics.map((topic) => {
        open = !!topic.spoiler;
        const section = el('section', { id: `${tab.id}/${topic.id}` }, el('h3', {}, ...rich(topic.title)), ...topic.text.map(block));
        if (topic.settings.length) {
          const { table, size } = settings.table((path) => topicOf([tab], path)?.topic === topic, open);
          // (None: they're all under other subjects.)
          if (size) section.append(el('details', {}, el('summary', { textContent: `Settings (${size})` }), el('div', { className: 'scroll' }, table)));
        }
        open = false;
        if (topic.spoiler) section.prepend(coverBar('a whole subject', [...section.children] as HTMLElement[]));
        return section;
      }),
    );
    views.set(tab.id, view);
    main.append(view);
    return view;
  };

  const show = () => {
    const [id, topic] = decodeURIComponent(location.hash.slice(1)).split('/');
    const tab = tabs.find((t) => t.id === id) ?? tabs[0];
    const view = viewOf(tab);
    for (const v of views.values()) v.hidden = v !== view;
    tabs.forEach((t, i) => {
      if (t === tab) nav.children[i].setAttribute('aria-current', 'page');
      else nav.children[i].removeAttribute('aria-current');
    });
    nav.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const section = topic && document.getElementById(`${tab.id}/${topic}`);
    if (!section) return void scrollTo(0, 0);
    // (Sent here from a setting: its table is what they came from.)
    section.querySelector('details')?.setAttribute('open', '');
    section.scrollIntoView();
  };
  addEventListener('hashchange', show);
  show();
}
