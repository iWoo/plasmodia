// What the Command Center's console remembers: every brief message, with the spin and time it came. Kept with the save, as ids and
// numbers only (its words are made when it's shown: messageText.ts), so an old message reads right in either language.

import { CHIP_KINDS, CONFIG, RESOURCES, TECH_KINDS, type BuildingType, type ChipKind, type RecoveryPart, type Resource, type TechKind } from './config';
import { GOALS, type Goal } from './protocol';
import { cleanLakes, RECOVERY_PARTS } from './recovery';
import type { Notice, World } from './world';

/** About the game's own version, told as the connection to the station: too old to go on with, a newer build is out, or this one has just been loaded. */
export type UpdateMessage = { kind: 'desync' } | { kind: 'newBuild'; build: number } | { kind: 'resync'; from: number; to: number };

export type Message =
  | UpdateMessage
  | { kind: 'deployed' }
  | { kind: 'slime'; tiles: number; paused: boolean }
  /** seconds: until it comes (0: it's harming buildings now). */
  | { kind: 'heat' | 'cold'; count: number; seconds: number }
  | { kind: 'rain' }
  /** The sun is about to burst (auroraRender.ts). */
  | { kind: 'solar' }
  /** Buildings that switched off (type: the first of them), and what ran out. */
  | { kind: 'off'; type: BuildingType; count: number; resources: Resource[] }
  | { kind: 'runsOut'; type: BuildingType; resource: Resource; seconds: number }
  | { kind: 'recovered'; part: RecoveryPart; percent: number }
  | { kind: 'goal'; goal: Goal }
  | { kind: 'tier'; tier: number }
  | { kind: 'lakes'; clean: number; all: number }
  | { kind: 'chip'; chip: ChipKind }
  | { kind: 'tech'; tech: TechKind }
  | { kind: 'slot'; type: BuildingType }
  /** laser: the laser's upgrades then, which make its shots take more energy (older saves: none). */
  | { kind: 'resonance'; level: number; laser?: number }
  | { kind: 'sealed' | 'wither' | 'hungry' }
  | { kind: 'rescued'; type: BuildingType; count: number }
  /** Buildings with no route to the Command Center any more (type: the first of them). seconds: of reserve power. */
  | { kind: 'cutOff'; type: BuildingType; count: number; seconds: number }
  | { kind: 'stalemate'; step: number; share: number };

/** A message, and when it came: the expedition's spin, and the time in hundredths of a spin. */
export interface LogEntry {
  spin: number;
  time: number;
  what: Message;
}

/** The console's filters, in order. */
export const MESSAGE_GROUPS = ['defence', 'research', 'recovery', 'weather', 'station'] as const;
export type MessageGroup = (typeof MESSAGE_GROUPS)[number];

const GROUP_OF: Record<Message['kind'], MessageGroup> = {
  slime: 'defence', resonance: 'defence', sealed: 'defence', wither: 'defence', hungry: 'defence', stalemate: 'defence',
  chip: 'research', tech: 'research', slot: 'research',
  recovered: 'recovery', lakes: 'recovery', tier: 'recovery',
  heat: 'weather', cold: 'weather', rain: 'weather', solar: 'weather',
  deployed: 'station', goal: 'station', off: 'station', runsOut: 'station', rescued: 'station', cutOff: 'station',
  desync: 'station', newBuild: 'station', resync: 'station',
};
const WARNINGS: Message['kind'][] = ['slime', 'hungry', 'heat', 'cold', 'off', 'runsOut', 'cutOff', 'stalemate', 'desync'];

export const groupOf = (m: Message) => GROUP_OF[m.kind];
export const isWarning = (m: Message) => WARNINGS.includes(m.kind);

/** An announcement as the console keeps it. */
export function messageOf(w: World, n: Notice | UpdateMessage): Message {
  switch (n.kind) {
    case 'lake': {
      const { clean, all } = cleanLakes(w);
      return { kind: 'lakes', clean, all };
    }
    case 'tier': return { kind: 'tier', tier: n.tier };
    case 'chip': return { kind: 'chip', chip: n.chip };
    case 'tech': return { kind: 'tech', tech: n.tech };
    case 'slot': return { kind: 'slot', type: n.type };
    case 'resonance': return { kind: 'resonance', level: n.level, laser: w.orbiter.levels.laser };
    case 'rescued': return { kind: 'rescued', type: n.type, count: n.count };
    case 'cutOff': return { kind: 'cutOff', type: n.type, count: n.count, seconds: n.seconds };
    case 'stalemate': return { kind: 'stalemate', step: n.step, share: Math.round(n.share * 100) / 100 };
    case 'newBuild': case 'resync': return n;
    default: return { kind: n.kind };
  }
}

/** Adds a message. The same one again right after itself only gets the new time. (A new list each time, so the screen can tell it changed.) */
export function remember(w: World, entry: LogEntry) {
  const last = w.log.at(-1);
  const again = last && JSON.stringify(last.what) === JSON.stringify(entry.what);
  w.log = [...(again ? w.log.slice(0, -1) : w.log), entry].slice(-CONFIG.console.keep);
}

/** The messages in a save, without any this game can't show (older saves: none). */
export function readLog(saved: unknown): LogEntry[] {
  if (!Array.isArray(saved)) return [];
  return saved.filter((e): e is LogEntry => !!e && isNumber(e.spin) && isNumber(e.time) && isMessage(e.what)).slice(-CONFIG.console.keep);
}

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function isMessage(what: unknown): what is Message {
  if (!what || typeof what !== 'object') return false;
  const m = what as Record<string, unknown>;
  if (!Object.keys(GROUP_OF).includes(String(m.kind))) return false;
  const building = () => Object.keys(CONFIG.buildings).includes(String(m.type));
  const resource = (r: unknown) => RESOURCES.includes(r as Resource);
  switch (m.kind as Message['kind']) {
    case 'slime': return isNumber(m.tiles);
    case 'heat': case 'cold': return isNumber(m.count) && isNumber(m.seconds);
    case 'off': return building() && isNumber(m.count) && Array.isArray(m.resources) && m.resources.every(resource);
    case 'runsOut': return building() && resource(m.resource) && isNumber(m.seconds);
    case 'recovered': return RECOVERY_PARTS.includes(m.part as RecoveryPart) && isNumber(m.percent);
    case 'goal': return GOALS.includes(m.goal as Goal);
    case 'lakes': return isNumber(m.clean) && isNumber(m.all);
    case 'chip': return CHIP_KINDS.includes(m.chip as ChipKind);
    case 'tech': return TECH_KINDS.includes(m.tech as TechKind);
    case 'slot': return building();
    case 'resonance': return isNumber(m.level) && !!CONFIG.resonance.levels[m.level] && (m.laser === undefined || isNumber(m.laser));
    case 'rescued': return building() && isNumber(m.count);
    case 'cutOff': return building() && isNumber(m.count) && isNumber(m.seconds);
    case 'stalemate': return isNumber(m.step) && isNumber(m.share);
    case 'newBuild': return isNumber(m.build);
    case 'resync': return isNumber(m.from) && isNumber(m.to);
    default: return true;
  }
}
