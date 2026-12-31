/** Puts together the steps that a cook does as one job. See "Jobs" in `docs/timeline.md`. */
import { minutesToMs, toMs } from '../time.ts';
import { followersOf, inOrder } from './node.ts';
import type { TimelineStep } from './types.ts';

/** As much of a step as finding its job needs, so that a step in a live cook will do too. */
export type Jobbed = Pick<TimelineStep, 'id' | 'kind' | 'start' | 'end' | 'recipeId'> &
  Partial<Pick<TimelineStep, 'after' | 'topic'>> & {
    /** In a live cook, where a step was just before it was marked. */
    marked?: { was?: { at: string; begun: boolean; until?: string } };
  };

/** Steps to do one after another, without turning to something else between them. */
export interface Job<S extends Jobbed> {
  recipeId: string | null;
  topic?: string;
  /** In the order to do them. */
  steps: S[];
}

export interface JobOptions<S> {
  /** The time each step is listed by, if that is not its start. */
  timeOf?: (step: S) => string;
  /** Which steps to list. The others still count when working out which follow straight on. */
  isListed?: (step: S) => boolean;
}

/** A longer wait than this between two steps is long enough to do something else. */
const STRAIGHT_ON_MINUTES = 5;

type Subject = Pick<Jobbed, 'recipeId' | 'topic'>;

const isSameSubject = (one: Subject, other: Subject) =>
  one.recipeId === other.recipeId && one.topic === other.topic;

/** When a step starts and, if it was marked before it had begun, when it was to start. */
const startsOf = ({ start, marked }: Jobbed) =>
  marked?.was && !marked.was.begun ? [start, marked.was.at] : [start];

/** Something marked early or late still leads on to what it led on to before that. */
function straightAfter(step: Jobbed, next: Jobbed): boolean {
  const ends = [step.end, step.marked?.was?.until ?? step.end];
  const waits = ends.flatMap((end) =>
    startsOf(next).map((start) => Math.abs(toMs(start) - toMs(end))),
  );
  return isSameSubject(step, next) && Math.min(...waits) <= minutesToMs(STRAIGHT_ON_MINUTES);
}

/** The step that each one leads straight on to. A timer leads to none: it leaves the cook free. */
function leadsTo<S extends Jobbed>(steps: readonly S[]): Map<S, S> {
  const followers = followersOf(steps);
  const actions = steps
    .filter(({ kind }) => kind === 'action')
    .sort((a, b) => toMs(b.end) - toMs(a.end));
  const next = new Map<S, S>();
  const taken = new Set<S>();
  for (const step of actions) {
    const [first] = (followers.get(step.id) ?? [])
      .filter((other) => straightAfter(step, other))
      .sort((a, b) => toMs(a.start) - toMs(b.start));
    if (!first || taken.has(first)) continue;
    next.set(step, first);
    taken.add(first);
  }
  return next;
}

/** The steps that go straight on from something done by hand. */
export const followingOn = <S extends Jobbed>(steps: readonly S[]): ReadonlySet<S> =>
  new Set(leadsTo(steps).values());

/** Each run of steps that lead straight on to one another. */
function runsOf<S extends Jobbed>(steps: readonly S[]): S[][] {
  const next = leadsTo(steps);
  const led = new Set(next.values());
  return steps
    .filter((step) => !led.has(step))
    .map((first) => {
      const run = [first];
      for (let step = next.get(first); step; step = next.get(step)) run.push(step);
      return run;
    });
}

/**
 * The steps as jobs, the soonest first. A job is a run of things to do by hand that follow straight
 * on, up to the timer that they set going, so that rinsing the rice and covering it stay together
 * whatever else falls at the same minute. Jobs next to each other about the same thing are one.
 * Nothing is listed before a step it waits for, and no step changes its time.
 */
export function jobsOf<S extends Jobbed>(
  steps: readonly S[],
  { timeOf = ({ start }) => start, isListed = () => true }: JobOptions<S> = {},
): Job<S>[] {
  const soonest = (run: S[]) => Math.min(...run.map((step) => toMs(timeOf(step))));
  const runs = runsOf(steps)
    .map((run) => run.filter(isListed))
    .filter((run) => run.length > 0)
    .sort((a, b) => soonest(a) - soonest(b));
  const { sorted, stuck } = inOrder(runs.flat());

  const jobs: Job<S>[] = [];
  for (const step of [...sorted, ...stuck]) {
    const last = jobs.at(-1);
    const { recipeId, topic } = step;
    if (last && isSameSubject(last, step)) last.steps.push(step);
    else jobs.push({ recipeId, ...(topic !== undefined && { topic }), steps: [step] });
  }
  return jobs;
}

/** The steps by when they start. Of those that start together, the one that is under way first. */
export const inTimeOrder = <S extends Jobbed>(steps: readonly S[]): S[] =>
  jobsOf(steps)
    .flatMap((job) => job.steps)
    .sort((a, b) => toMs(a.start) - toMs(b.start));
