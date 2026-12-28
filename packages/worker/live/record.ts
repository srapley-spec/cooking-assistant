import type { CookMode, CookState, LiveStep, Marks } from '@cooking-assistant/core';

/** A change the assistant made, with what is needed to put it back. */
export interface Change {
  id: string;
  stepId: string;
  text: string;
  at: string;
  /** The step as it was, or null if the change created it. */
  before: LiveStep | null;
}

/** What a cook starts from. Later built from a plan's timeline; today from an example. */
export interface CookSeed {
  id: string;
  mode: CookMode;
  courses: CookState['courses'];
  steps: LiveStep[];
}

/** Everything stored about a running cook, except its readings and its alert log. */
export interface LiveRecord extends CookSeed {
  startedAt: string;
  finishedAt: string | null;
  /** When the house was last heard from. */
  heardAt: string;
  shiftMinutes: number;
  speakerOn: boolean;
  marks: Marks;
  changes: Change[];
}

export function newRecord(seed: CookSeed, now: string): LiveRecord {
  return {
    ...seed,
    startedAt: now,
    finishedAt: null,
    heardAt: now,
    shiftMinutes: 0,
    speakerOn: true,
    marks: {},
    changes: [],
  };
}
