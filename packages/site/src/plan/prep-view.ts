/** What is done before the day: the steps in the blocks they are started in. */
import {
  prepBlocks,
  type Mark,
  type PlanTimeline,
  type PrepBlock,
  type PrepStep,
} from '@cooking-assistant/core';
import { formatMinutes } from '../format/measures.ts';
import { dishName, toRow, type PlanRow, type RowContext } from './plan-rows.ts';

/** Steps shown together. */
export interface PlanBlock {
  id: string;
  rows: PlanRow[];
  /** What can be done about its timers. Null when there is nothing to start. */
  timers: { kind: 'ready'; dish: string } | { kind: 'running' } | null;
}

type Early = RowContext & Pick<PlanTimeline, 'marks' | 'started'>;

const PREP_LABELS: Record<PrepStep['when'], string> = {
  'day-before': 'The day before',
  morning: 'In the morning',
};

/** Prep has a length and an order but no time, so its length stands where the time would. */
function prepRow(step: PrepStep, context: RowContext, mark: Mark | undefined): PlanRow {
  const row = toRow(step, formatMinutes(step.minutes.planned), context, mark);
  return { ...row, marked: { finished: mark !== undefined } };
}

/** A started block stays listed while its cook runs, so its marks say whether any is left. */
function timersOf({ id, steps }: PrepBlock, early: Early): PlanBlock['timers'] {
  const next = steps.find((step) => !early.marks[step.id]);
  if (!next) return null;
  if (early.started[id]) return { kind: 'running' };
  return { kind: 'ready', dish: dishName(next, early.recipes) ?? next.text };
}

export function prepGroups(prep: PrepStep[], early: Early) {
  const blocks = prepBlocks(prep);
  return (Object.keys(PREP_LABELS) as PrepStep['when'][]).map((when) => ({
    label: PREP_LABELS[when],
    blocks: blocks
      .filter((block) => block.when === when)
      .map((block): PlanBlock => ({
        id: block.id,
        rows: block.steps.map((step) => prepRow(step, early, early.marks[step.id]?.mark)),
        timers: timersOf(block, early),
      })),
  }));
}
