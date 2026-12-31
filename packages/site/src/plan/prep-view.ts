/** What is done before the day: the steps in the blocks they are started in. */
import {
  prepBlocks,
  type Mark,
  type PlannedStep,
  type PlanTimeline,
  type PrepBlock,
  type PrepStep,
  type Timeline,
} from '@cooking-assistant/core';
import { headingsFor } from '../meal/in-jobs.ts';
import { formatMinutes } from '../format/measures.ts';
import { dishName, NO_DISH, toRow, type PlanRow, type RowContext } from './plan-rows.ts';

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

/**
 * A started block stays listed while its cook runs, so its marks say whether any is left. One that
 * is all done by hand has nothing to time.
 */
function timersOf({ id, steps }: PrepBlock, early: Early): PlanBlock['timers'] {
  const left = steps.filter((step) => !early.marks[step.id]);
  const [next] = left;
  if (!next) return null;
  if (early.started[id]) return { kind: 'running' };
  if (left.every(({ kind }) => kind === 'action')) return null;
  return { kind: 'ready', dish: dishName(next, early.recipes) ?? next.text };
}

const subjectOf = ({ steps: [first] }: PrepBlock) =>
  `${first?.recipeId ?? ''}/${first?.topic ?? ''}`;

/** The blocks about one thing together, in the order each thing is first listed. */
const byJob = (blocks: PrepBlock[]): PrepBlock[][] => [...Map.groupBy(blocks, subjectOf).values()];

/** One job's blocks. Those with nothing to time are one list, because nothing starts them. */
function jobBlocks(job: PrepBlock[], early: Early, heading: string | null): PlanBlock[] {
  const blocks = job.map((block): PlanBlock => ({
    id: block.id,
    rows: block.steps.map((step) => prepRow(step, early, early.marks[step.id]?.mark)),
    timers: timersOf(block, early),
  }));
  const [byHand, timed] = [blocks.filter((one) => !one.timers), blocks.filter((one) => one.timers)];
  const [first, ...rest] = byHand;
  const all = first
    ? [{ ...first, rows: [first, ...rest].flatMap(({ rows }) => rows) }, ...timed]
    : timed;
  return all.map((block, index) => (index === 0 && heading ? headed(block, heading) : block));
}

const headed = ({ rows, ...block }: PlanBlock, heading: string): PlanBlock => ({
  ...block,
  rows: rows.map((one, index) => (index > 0 ? one : { ...one, row: { ...one.row, heading } })),
});

/** `steps` are the timed ones: a meal all about one thing needs no headings here either. */
export function prepGroups({ prep, steps }: Pick<Timeline, 'prep' | 'steps'>, early: Early) {
  const blocks = prepBlocks(prep);
  const headingOf = headingsFor<PlannedStep>(
    [...prep, ...steps],
    (step) => dishName(step, early.recipes) ?? NO_DISH,
  );
  return (Object.keys(PREP_LABELS) as PrepStep['when'][]).map((when) => ({
    label: PREP_LABELS[when],
    blocks: byJob(blocks.filter((block) => block.when === when)).flatMap((job) => {
      const first = job[0]?.steps[0];
      return jobBlocks(job, early, first ? headingOf(first) : null);
    }),
  }));
}
