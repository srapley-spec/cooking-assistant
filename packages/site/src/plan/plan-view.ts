/** What the plan screen says: the timeline in words, with what stands in its way. */
import type { Clash, Plan, PlanTimeline, RecipeMap, TimelineStep } from '@cooking-assistant/core';
import { isAboutAmounts } from '../amounts/how-much-view.ts';
import type { StepStatuses } from '../cook/use-step-statuses.ts';
import { formatClock, formatServing } from '../format/time.ts';
import { count } from '../format/words.ts';
import { inJobs } from '../meal/in-jobs.ts';
import { aheadChoice, type AheadChoice } from './ahead-choice.ts';
import { dishName, NO_DISH, toRow, type PlanRow, type RowContext } from './plan-rows.ts';
import { prepGroups, type PlanBlock } from './prep-view.ts';

export interface PlanGroup {
  label: string;
  blocks: PlanBlock[];
}

export interface PlanView {
  title: string;
  label: string;
  courses: string | null;
  changed: string | null;
  /** Allergies and diets this meal touches. */
  needs: string[];
  /** Things that do not work, and need a decision. */
  clashes: string[];
  /** Things worth knowing. */
  warnings: string[];
  groups: PlanGroup[];
  /** Whether to do some of it beforehand. Null when nothing can be, or the day has gone. */
  ahead: AheadChoice | null;
}

export interface PlanParts extends PlanTimeline {
  plan: Plan;
  name: string;
  recipes: RecipeMap;
  /** The screen asks how much to make, and says there what to know about the amounts. */
  asksHowMuch?: boolean;
  /** The needs this meal breaks or might, ready to read. */
  needLines: string[];
  /** Whose needs were not counted, if anybody's. */
  leftOut: string | null;
  today: string;
  /** How far its cook has got, by step id. Empty until there is one. */
  statuses: StepStatuses;
}

type TimedContext = RowContext & Pick<PlanParts, 'statuses'>;

const timedRow = (step: TimelineStep, context: TimedContext): PlanRow =>
  toRow(
    step,
    `${step.estimated ? '~' : ''}${formatClock(step.start)}`,
    context,
    context.statuses[step.id],
  );

function timedRows(steps: TimelineStep[], context: TimedContext): PlanRow[] {
  const nameOf = (step: TimelineStep) => dishName(step, context.recipes) ?? NO_DISH;
  return inJobs(steps, { nameOf }).map(({ step, heading }) => {
    const { row, ...rest } = timedRow(step, context);
    return { ...rest, row: { ...row, ...heading } };
  });
}

/** Timed steps start by the clock, so there is nothing to start by hand. */
const timedBlocks = (steps: TimelineStep[], context: TimedContext): PlanBlock[] =>
  steps.length === 0 ? [] : [{ id: 'timed', rows: timedRows(steps, context), timers: null }];

function changesIn({ adaptations = [] }: Plan): string | null {
  return adaptations.length === 0
    ? null
    : `Adjusted for this meal: ${count(adaptations.length, 'change')}`;
}

export function toPlanView(parts: PlanParts): PlanView {
  const { plan, name, timeline, clashes } = parts;
  const messages = (severity: Clash['severity']) =>
    clashes.filter((clash) => clash.severity === severity).map(({ message }) => message);
  const last = plan.courses.at(-1);
  return {
    title: last ? `Eat at ${formatServing(last.serveAt, plan.date)}` : name,
    label: `${name} · the plan`,
    courses:
      plan.courses.length < 2
        ? null
        : plan.courses
            .map((course) => `${course.name} at ${formatServing(course.serveAt, plan.date)}`)
            .join(' · '),
    changed: changesIn(plan),
    needs: parts.needLines,
    clashes: messages('clash'),
    warnings: [
      ...(parts.leftOut ? [parts.leftOut] : []),
      ...messages('warning'),
      ...timeline.notices
        .filter((notice) => !(parts.asksHowMuch && isAboutAmounts(notice)))
        .map(({ message }) => message),
    ],
    groups: [
      ...prepGroups(timeline, parts),
      { label: 'On the day', blocks: timedBlocks(timeline.steps, parts) },
    ].filter(({ blocks }) => blocks.length > 0),
    ahead: aheadChoice(plan, timeline, parts.today),
  };
}
