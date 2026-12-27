// A test game: one opened partway through (Options -> Jump to stage, only on the dev server), at
// an address like /?stage=late&with=heat,slime. It never touches the player's own game: its saves,
// backups and expedition log stay in the page's memory (engine/storage.ts), which this switches
// on as soon as the address asks for a stage, before anything is loaded. stages.ts makes the game.

import { keepInMemory } from '../engine/storage';

export const STAGE_NAMES = { early: 'Early', middle: 'Middle', late: 'Late' } as const;
export type StageName = keyof typeof STAGE_NAMES;

/** Things to add to any stage. */
export const CONDITIONS = {
  heat: 'Heatwave',
  cold: 'Cold snap',
  rain: 'Rainstorm',
  slime: 'Slime at the edge',
  night: 'Night',
  full: 'Full stores',
  empty: 'Empty stores',
  frozen: 'Frozen planet',
  warm: 'Warmed planet',
  between: 'Between expeditions',
} as const;
export type Condition = keyof typeof CONDITIONS;

export interface TestGame {
  stage: StageName;
  conditions: Condition[];
}

/** The test game the address asks for (null: the player's own game). Any "stage" counts, even a misspelled one, so that it can never open the player's own game by mistake. */
function fromAddress(): TestGame | null {
  const asked = new URLSearchParams(window.location.search);
  const stage = asked.get('stage');
  if (stage === null) return null;
  const conditions = (asked.get('with') ?? '').split(',').filter((c): c is Condition => c in CONDITIONS);
  return { stage: stage in STAGE_NAMES ? (stage as StageName) : 'early', conditions };
}

/** The test game this page has open (null: the player's own game; always so in the published game). */
export const TEST_GAME: TestGame | null = import.meta.env.DEV ? fromAddress() : null;
if (TEST_GAME) keepInMemory();

/** The address that opens a test game (null: back to the player's own). */
export function addressOf(test: TestGame | null): string {
  const { pathname } = window.location;
  return test ? `${pathname}?stage=${test.stage}${test.conditions.length ? `&with=${test.conditions.join(',')}` : ''}` : pathname;
}
