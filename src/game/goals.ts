// The restoration protocol's goals, in stages: what to find out or achieve next, never which button to press. Nothing is
// required and nothing is paid for: a goal is ticked off whenever it's reached, also ahead of its stage. Only the current
// stage shows (Protocol.tsx). Each is reached once and for all (Orbiter.goals). Words: protocol.goal.* and protocol.hint.*.

import { CONFIG, type RecoveryPart } from './config';
import { PROTOCOL_STEPS, SCANS, scanShare, type Goal, type ProtocolStep } from './protocol';
import { cleanLakes, recoveryOf } from './recovery';
import { resonanceLevel } from './resonance';
import type { World } from './world';

export const GOAL_STAGES = {
  establish: [...PROTOCOL_STEPS, 'assess'],
  understand: ['lab', 'learn', 'allocate', 'slime'],
  restore: ['begin', 'lake', 'quarter', 'half', 'most'],
} satisfies Record<string, Goal[]>;
export type GoalStage = keyof typeof GOAL_STAGES;

/** What the player may come across by themselves. Never a goal: it's only listed once it has happened. */
export const DISCOVERIES = ['resonance', 'wither', 'seal'] as const;
export type Discovery = (typeof DISCOVERIES)[number];

/** The parts of the planet's recovery that can be worked on so far. */
const PARTS: RecoveryPart[] = ['air', 'soil', 'water'];
/** How far the one furthest behind is (0 to 1). */
export const lowestPart = (w: World) => Math.min(...PARTS.map((p) => recoveryOf(w, p)));

const isStep = (g: Goal): g is ProtocolStep => (PROTOCOL_STEPS as Goal[]).includes(g);

export function goalDone(w: World, goal: Goal): boolean {
  const o = w.orbiter;
  if (o.goals.includes(goal)) return true;
  if (isStep(goal)) return o.protocol.includes(goal);
  const spent = () => [o.levels, o.paid].some((x) => Object.values(x).some((n) => n > 0));
  switch (goal) {
    case 'assess': return SCANS.every((s) => scanShare(w, s) >= 1);
    // (Older saves: whatever was made in a lab says there was one.)
    case 'lab': return w.techs.length > 0 || Object.values(w.researched).some((n) => !!n) || w.buildings.some((b) => b.type === 'lab' && b.buildLeft === 0);
    case 'learn': return o.expeditions > 0 || o.telemetry > 0 || spent();
    case 'allocate': return spent();
    // (Only the first Resonance unlock: seeing slime wither isn't enough.)
    case 'slime': return resonanceLevel(o, 'slime') > 0;
    case 'begin': return lowestPart(w) >= CONFIG.protocol.begun;
    case 'lake': return cleanLakes(w).clean > 0;
    case 'quarter': case 'half': case 'most': return lowestPart(w) >= CONFIG.protocol.marks[goal];
    case 'seal': return w.vents.some((v) => v.sealed);
  }
}

/** The first stage with something left to do (after the last: still the last). */
export function goalStage(w: World): GoalStage {
  const stages = Object.keys(GOAL_STAGES) as GoalStage[];
  return stages.find((s) => GOAL_STAGES[s].some((g) => !goalDone(w, g))) ?? stages[stages.length - 1];
}

/** Marks every goal reached since the last time, for good, and says which. */
export function markGoals(w: World): Goal[] {
  const all: Goal[] = [...Object.values(GOAL_STAGES).flat(), 'seal'];
  const reached = all.filter((g) => !w.orbiter.goals.includes(g) && goalDone(w, g));
  w.orbiter.goals.push(...reached);
  return reached;
}

export function discovered(w: World, d: Discovery): boolean {
  if (d === 'seal') return goalDone(w, 'seal');
  return d === 'wither' ? w.orbiter.sawWither : resonanceLevel(w.orbiter, 'slime') > 0;
}
