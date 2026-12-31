// Small helpers for the manual's text: numbers, names and prices, always as the game has them.

import { CONFIG, RESOURCES, type Amounts, type BuildingDef, type BuildingType } from '../../game/config';
import texts from '../../lang/en.json';
import { SPOILERS } from '../spoilers';

/** (Without its notes: vite.config.ts.) */
const words = texts as unknown as Record<string, string>;
/** A name players see, such as name('building.solar'). */
export const name = (what: string) => words[`${what}.name`] ?? what;
/** Resources in the middle of a sentence. */
export const inText = (r: string) => words[`resource.${r}.inText`] ?? r;

/** At most one decimal, as "2.5" or "1,500". */
export const n = (x: number) => (Math.round(x * 10) / 10).toLocaleString('en');
/** Two decimals, for small numbers. */
export const fine = (x: number) => (Math.round(x * 100) / 100).toLocaleString('en');
export const range = ([a, b]: readonly [number, number]) => (a === b ? n(a) : `${n(a)} to ${n(b)}`);
export const minutes = ([a, b]: readonly [number, number]) => range([a / 60, b / 60]);
export const percent = (x: number) => `${n(x * 100)}%`;
/** "90 seconds", or "5 minutes". */
export const time = (seconds: number) => (seconds < 120 ? `${n(seconds)} seconds` : `${n(seconds / 60)} minutes`);
/** "200 metal, 100 energy". */
export const amounts = (a: Amounts) => RESOURCES.filter((r) => a[r]).map((r) => `${n(a[r]!)} ${inText(r)}`).join(', ') || '-';

export const BUILDINGS = Object.entries(CONFIG.buildings) as [BuildingType, BuildingDef][];

/** A line of a table: covered, if what it's about is a spoiler (its path is in ../spoilers.ts). */
export const line = (path: string, cells: string[]) => (SPOILERS.settings.includes(path) ? cells.map((c) => `||${c}||`) : cells);
