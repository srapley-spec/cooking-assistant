import type {
  CookMode,
  CookState,
  LiveStep,
  MarkRecord,
  Marks,
  PendingChange,
  ProbeCurve,
} from '@cooking-assistant/core';
import type { LoggedAnnouncement } from './alert-log.ts';

/** A change the assistant made, with what is needed to put it back. */
export interface Change extends PendingChange {
  before: Before;
}

/** What undoing puts back. Anything left out was not touched. */
export interface Before {
  /** The step as it was, or null if the change created it. */
  step?: LiveStep | null;
  /** The step's mark as it was, or null if it had none. */
  mark?: MarkRecord | null;
  /** How far the schedule was moved. */
  movedMinutes?: number;
}

/** What a cook starts from. Later built from a plan's timeline; today from an example. */
export interface CookSeed {
  id: string;
  /** The plan it was started from. Null for an invented example. */
  plan: string | null;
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
export interface CookHistory extends ReturnType<typeof lastingPart> {
  probes: ProbeCurve[];
  announcements: LoggedAnnouncement[];
}

/** The part of a record worth keeping once nobody is watching the cook. */
export function lastingPart(record: LiveRecord) {
  const { id, plan, mode, startedAt, finishedAt } = record;
  const { courses, shiftMinutes, steps, marks, planned } = record;
  return {
    ...{ id, plan, mode, startedAt, finishedAt },
    ...{ courses, shiftMinutes, steps, marks, planned },
  };
}
