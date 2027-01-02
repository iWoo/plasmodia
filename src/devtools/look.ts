// The Look window's settings (LookPanel.tsx): found in the game's config, with where each lives,
// what it does, and its value when the game started. Each game says which parts go in which tab.

import { readDocs } from './docs';
import { changesMessage, getAt, humanize, isColor, isObject, type SliderHints } from './settings';

export interface LookOptions {
  /** The game's CONFIG (changed as the sliders move, so the game must read its values from there). */
  config: object;
  /** The text of the file it's in, for the comments (import it with ?raw), and the file's path, for the message to Claude. */
  source: string;
  file: string;
  /** The game's build number. */
  build: string;
  hints: SliderHints;
  /** What each part of the config is, by path, and what a setting does where its comment doesn't say. */
  sections: Record<string, string>;
  describe: (path: string) => string | undefined;
  /** Test switches, by path: labelled, and left out of the copied changes. */
  previewOnly?: string[];
  /** `parts`: which parts of the config each tab shows, by path. */
  tabs: { title: string; note: string; parts: string[] }[];
}

export interface Setting {
  /** Where it lives in the config, e.g. "sky.nebula.gas.2". */
  path: string;
  /** Its value in the file (when the game started). */
  prev: number | string;
  label: string;
}
export interface Group {
  title: string;
  doc: string;
  settings: Setting[];
}
export interface Tab {
  title: string;
  note: string;
  groups: Group[];
}
export interface Look {
  config: object;
  hints: SliderHints;
  tabs: Tab[];
  /** A setting's full description, for its tooltip (a list's settings share the list's). */
  descriptionOf: (path: string) => string;
  /** Whether a setting is only a test switch. */
  isPreviewOnly: (path: string) => boolean;
  /** A tab's changed settings as a message to paste into the chat with Claude ('': only test switches were changed). */
  promptText: (tab: Tab) => string;
}

/** Call this once, as the game starts (before anything changes the config: "was" is what it holds then). */
export function lookSettings(o: LookOptions): Look {
  const docs = readDocs(o.source);
  const docOf = (path: string) => docs.get(path) ?? '';

  /** The settings under one part of the config, in groups: one per object inside it (its loose settings first). */
  const groupsUnder = (root: string): Group[] => {
    const top: Group = { title: humanize(root.split('.').pop()!), doc: o.sections[root] ?? '', settings: [] };
    const groups: Group[] = [top];
    const walk = (key: string, path: string, value: unknown, into: Group) => {
      if (typeof value === 'number' || isColor(value)) {
        into.settings.push({ path, prev: typeof value === 'string' ? value.toLowerCase() : value, label: humanize(key) });
      } else if (Array.isArray(value)) {
        // A list of numbers or colours: one setting each.
        value.forEach((v, i) => walk(`${humanize(key)} #${i + 1}`, `${path}.${i}`, v, into));
      } else if (isObject(value)) {
        const group: Group = { title: humanize(key), doc: o.sections[path] ?? '', settings: [] };
        groups.push(group);
        for (const [k, v] of Object.entries(value)) walk(k, `${path}.${k}`, v, group);
      }
      // (On/off switches and names aren't tuned here.)
    };
    for (const [k, v] of Object.entries(getAt(o.config, root) as Record<string, unknown>)) walk(k, `${root}.${k}`, v, top);
    return groups.filter((g) => g.settings.length);
  };

  return {
    config: o.config,
    hints: o.hints,
    tabs: o.tabs.map((t) => ({ title: t.title, note: t.note, groups: t.parts.flatMap(groupsUnder) })),
    descriptionOf: (path) => o.describe(path) ?? (docOf(path) || docOf(path.replace(/\.\d+$/, ''))),
    isPreviewOnly: (path) => !!o.previewOnly?.includes(path),
    promptText: (tab) =>
      changesMessage(
        `Apply these tuning changes to ${o.file} (from the in-game Look window, ${tab.title} tab, build v${o.build}; "was" is what config.ts had):`,
        tab.groups
          .flatMap((g) => g.settings)
          .map((s) => ({ path: s.path, from: s.prev, to: getAt(o.config, s.path) as number | string }))
          .filter((c) => c.from !== c.to),
        o.previewOnly,
      ),
  };
}
