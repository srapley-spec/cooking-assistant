/**
 * When everything in a running cook will really happen. Worked out afresh each time from the plan
 * and what has happened since, never saved, so taking back a mark puts everything back.
 */
import { msToMinutes, toMs } from '../time.ts';
import { estimatedSteps } from '../timeline/estimated.ts';
import { inOrder } from '../timeline/node.ts';
import { endStepAt } from '../timeline/retime.ts';
import type { Clash } from '../timeline/clashes.ts';
import type { Kitchen } from '../types.ts';
import { allFollowing, withoutSkipped } from './following.ts';
import { outlook, type ProbeReadings } from './probe-step.ts';
import { newProblems, type PlannedTimes } from './problems.ts';
import { isWaitingForProbe } from './step-status.ts';
import type { LiveStep, Marks } from './types.ts';

export interface RunningCook {
  /** As planned, with anything a person has moved or added. */
  steps: LiveStep[];
  marks: Marks;
  /** When each step was first meant to happen. */
  planned: PlannedTimes;
  kitchen: Kitchen;
}

export interface CookTimes {
  /** Every step, at the time it happened or is now expected to. */
  steps: LiveStep[];
  /** Steps whose times rest on a probe that has not reached its target. */
  estimated: ReadonlySet<string>;
  /** Steps that cannot begin yet, because a probe being heard says something is not finished. */
  held: ReadonlySet<string>;
  /** When a probe that holds something back will count as quiet, if nothing more is heard. */
  quietAt: string | null;
  behindMinutes: number;
  problems: Clash[];
}

export interface Moment {
  now: string;
  /** A probe not heard from for this long no longer holds anything back. */
  quietAfterMinutes: number;
}

interface Ended {
  id: string;
  at: string;
}

const isoOf = (time: string | number) => new Date(time).toISOString();

/** What has ended, in the order it did, so each step moves as it would have at the time. */
function endings(steps: readonly LiveStep[], marks: Marks): Ended[] {
  return steps
    .flatMap(({ id, end, reachedAt, timeSet }) => {
      const at = marks[id]?.at ?? reachedAt ?? (timeSet && end);
      return at ? [{ id, at }] : [];
    })
    .sort((a, b) => toMs(a.at) - toMs(b.at));
}

function lateness(steps: readonly LiveStep[], marks: Marks): number {
  const late = steps
    .filter(({ id }) => !marks[id])
    .map(({ end, dueBy }) => (dueBy === undefined ? 0 : msToMinutes(toMs(end) - toMs(dueBy))));
  return Math.round(Math.max(0, ...late));
}

export function cookTimes(
  { steps, marks, planned, kitchen }: RunningCook,
  readings: ProbeReadings,
  { now, quietAfterMinutes }: Moment,
): CookTimes {
  const plan = withoutSkipped(steps, marks);
  // A time someone set stands whatever else happens. The rest settle as they end.
  const settled: Record<string, true> = Object.fromEntries(
    plan.filter(({ timeSet }) => timeSet).map(({ id }) => [id, true]),
  );
  let rows = plan;
  const end = (stepId: string, at: string) => {
    rows = endStepAt(rows, kitchen, { stepId, at, marks: settled });
  };
  for (const { id, at } of endings(plan, marks)) {
    end(id, at);
    settled[id] = true;
  }

  const time = toMs(now);
  const holding: string[] = [];
  const quiet: number[] = [];
  const { sorted } = inOrder(plan);
  const waiting = sorted.filter((step) => isWaitingForProbe(step) && !marks[step.id]);
  for (const { id } of waiting) {
    const step = rows.find((row) => row.id === id);
    if (!step || toMs(step.start) > time) continue;
    const { end: expected, quietAt } = outlook(step, readings, { now: time, quietAfterMinutes });
    if (expected !== null) end(id, isoOf(expected));
    if (quietAt === null) continue;
    holding.push(id);
    quiet.push(quietAt);
  }

  const isSettled = ({ id }: LiveStep) => settled[id] === true;
  const live = new Map(rows.map((row) => [row.id, row]));
  return {
    steps: steps.map((step) => {
      const { start, end: ends } = live.get(step.id) ?? step;
      return { ...step, start: isoOf(start), end: isoOf(ends) };
    }),
    estimated: estimatedSteps(sorted, isSettled),
    held: allFollowing(holding, plan, isSettled),
    quietAt: quiet.length > 0 ? isoOf(Math.min(...quiet)) : null,
    behindMinutes: lateness(rows, marks),
    problems: newProblems(rows, { marks, planned, kitchen }),
  };
}

/** When a step has to end for the plan to hold: when the first step that waits for it starts. */
export function neededBy(step: LiveStep, steps: readonly LiveStep[]): string {
  const starts = steps.filter(({ after }) => after?.includes(step.id)).map(({ start }) => start);
  const [first] = starts.sort((a, b) => toMs(a) - toMs(b));
  return first ?? step.dueBy ?? step.end;
}

/**
 * Whether what a step cooked is now being kept: a hold after it, or the step itself, has begun
 * and nobody has said it is over.
 */
export function isBeingHeld(
  stepId: string,
  { steps, marks }: Pick<RunningCook, 'steps' | 'marks'>,
  now: string,
): boolean {
  const later = allFollowing([stepId], withoutSkipped(steps, marks));
  return steps
    .filter(({ id }) => id === stepId || later.has(id))
    .some(({ id, kind, start }) => kind === 'hold' && !marks[id] && toMs(start) <= toMs(now));
}
