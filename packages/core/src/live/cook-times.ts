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
import { newProblems, notSeared, type PlannedTimes } from './problems.ts';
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
  /** When each step still waiting for its probes would end if they never said anything. */
  unprompted: Readonly<Record<string, string>>;
  behindMinutes: number;
  problems: Clash[];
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
  now: string,
): CookTimes {
  const plan = withoutSkipped(steps, marks);
  // A time someone set stands whatever else happens. The rest settle as they end.
  const settled: Record<string, true> = Object.fromEntries(
    plan.filter(({ timeSet }) => timeSet).map(({ id }) => [id, true]),
  );
  const ended = endings(plan, marks);
  let rows = plan;
  // The rows are re-timed more than once, so the plan is asked when each step was to end.
  const plannedEnds = new Map(plan.map((step) => [step.id, isoOf(step.end)]));
  const end = (stepId: string, at: string) => {
    const plannedEnd = plannedEnds.get(stepId);
    rows = endStepAt(rows, kitchen, { stepId, at, marks: settled, plannedEnd });
  };
  for (const { id, at } of ended) {
    end(id, at);
    settled[id] = true;
  }
  // That says when each thing that has ended began. What has not ended goes back to its plan and
  // waits only for what really happened, not for what was once expected of a step that is over.
  const happened = new Map(rows.map((row) => [row.id, row]));
  const settle = (expected: ReadonlyMap<string, LiveStep> = new Map()) => {
    rows = plan.map((step) =>
      settled[step.id] ? (happened.get(step.id) ?? step) : (expected.get(step.id) ?? step),
    );
    for (const { id, at } of ended) end(id, at);
  };
  settle();

  const time = toMs(now);
  const unprompted: Record<string, string> = {};
  const { sorted } = inOrder(plan);
  const waiting = sorted.filter((one) => isWaitingForProbe(one) && !marks[one.id]);
  const underWay = new Map<string, LiveStep>();
  for (const { id } of waiting) {
    const step = rows.find((row) => row.id === id);
    if (!step) continue;
    unprompted[id] = isoOf(step.end);
    if (toMs(step.start) > time) continue;
    const expected = isoOf(outlook(step, readings, time));
    underWay.set(id, { ...step, end: expected });
    end(id, expected);
  }
  // Once more, now that it is known when these will end: otherwise what waits for one is held up
  // to its planned end by anything else that has ended, and does not come back.
  if (underWay.size > 0) settle(underWay);
  for (const [id, step] of underWay) end(id, step.end);

  const isSettled = ({ id }: LiveStep) => settled[id] === true;
  const live = new Map(rows.map((row) => [row.id, row]));
  return {
    steps: steps.map((step) => {
      const { start, end: ends } = live.get(step.id) ?? step;
      return { ...step, start: isoOf(start), end: isoOf(ends) };
    }),
    estimated: estimatedSteps(sorted, isSettled),
    unprompted,
    behindMinutes: lateness(rows, marks),
    problems: [...notSeared(steps, marks), ...newProblems(rows, { marks, planned, kitchen })],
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
