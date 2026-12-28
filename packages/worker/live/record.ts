import type { CookMode, CookState, LiveStep, Marks, ProbeCurve } from '@cooking-assistant/core';
import type { LoggedAnnouncement } from './alert-log.ts';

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
  /** When each step was first meant to happen, kept for the record of the cook. */
  planned: Record<string, { start: string; end: string }>;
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
    planned: Object.fromEntries(seed.steps.map(({ id, start, end }) => [id, { start, end }])),
    changes: [],
  };
}

/** What happened in a cook, for the lasting record. */
export interface CookHistory extends Pick<
  LiveRecord,
  | 'id'
  | 'mode'
  | 'startedAt'
  | 'finishedAt'
  | 'courses'
  | 'shiftMinutes'
  | 'steps'
  | 'marks'
  | 'planned'
> {
  probes: ProbeCurve[];
  announcements: LoggedAnnouncement[];
}
