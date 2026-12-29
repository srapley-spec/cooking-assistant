/** What the plan screen says: the timeline in words, with what stands in its way. */
import type {
  Clash,
  Mark,
  Marks,
  Plan,
  PlannedStep,
  PlanTimeline,
  PrepStep,
  RecipeMap,
  StepStatus,
  TimelineStep,
} from '@cooking-assistant/core';
import type { StepDetailsView } from '../components/step-details.tsx';
import type { StepRowView } from '../components/step-row.tsx';
import { STEP_FLAGS } from '../cook/step-flags.ts';
import { formatMinutes, formatSetting, formatTemperature } from '../format/measures.ts';
import { certaintyFlag } from '../format/certainty.ts';
import { formatClock, formatServing } from '../format/time.ts';
import { count, readable } from '../format/words.ts';
import type { StepNeeds } from '../meal/step-needs.ts';

export interface PlanRow {
  row: StepRowView;
  details: StepDetailsView;
  /** Null for a timed step, which is marked in the cook. */
  marked: { finished: boolean } | null;
}

export interface PlanGroup {
  label: string;
  rows: PlanRow[];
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
}

export interface PlanParts extends PlanTimeline {
  plan: Plan;
  name: string;
  recipes: RecipeMap;
  neededFor: StepNeeds;
  /** The needs this meal breaks or might, ready to read. */
  needLines: string[];
}

type Context = Pick<PlanParts, 'equipmentLabels' | 'recipes' | 'neededFor'>;

/** "Example veg · Example carrots" for a part, or only the dish. */
function dishName({ dishId, recipeId }: PlannedStep, recipes: RecipeMap): string | null {
  const names = [dishId, recipeId].flatMap((id) => (id === null ? [] : (recipes[id]?.name ?? id)));
  return names.length === 0 ? null : [...new Set(names)].join(' · ');
}

function factsOf(step: PlannedStep): string[] {
  const { min, max, planned } = step.minutes;
  const lasts = min === max ? planned : { min, max };
  return [
    planned > 0 && formatMinutes(lasts),
    step.setting && formatSetting(step.setting),
    ...step.probes.flatMap(({ place, target }) =>
      target === undefined ? [] : [`${formatTemperature(target)} in the ${place}`],
    ),
  ].filter((fact): fact is string => Boolean(fact));
}

function tagsOf(step: PlannedStep, { equipmentLabels }: Context): string[] {
  const { equipment, options, batch } = step;
  return [
    equipment && (equipmentLabels[equipment] ?? readable(equipment)),
    batch && `${batch.label} ${batch.number} of ${batch.of}`,
    ...options.map(({ label, headCount }) => `${label}, for ${headCount}`),
  ].filter((tag): tag is string => Boolean(tag));
}

function toRow(
  step: PlannedStep,
  clock: string,
  context: Context,
  status: StepStatus = 'not-started',
): PlanRow {
  const certainty = certaintyFlag(step.certainty);
  return {
    row: {
      id: step.id,
      clock,
      text: step.text,
      tags: tagsOf(step, context),
      flag: STEP_FLAGS[status],
      quiet: status !== 'not-started',
      changed: step.changed,
      ...(certainty && { certainty }),
    },
    details: {
      dish: dishName(step, context.recipes),
      facts: factsOf(step),
      needs: context.neededFor(step),
      method: step.detail,
      ...(step.endText !== undefined && { then: step.endText }),
    },
    marked: null,
  };
}

const PREP_LABELS: Record<PrepStep['when'], string> = {
  'day-before': 'The day before',
  morning: 'In the morning',
};

/** Prep has a length and an order but no time, so its length stands where the time would. */
function prepRow(step: PrepStep, context: Context, mark: Mark | undefined): PlanRow {
  const row = toRow(step, formatMinutes(step.minutes.planned), context, mark);
  return { ...row, marked: { finished: mark !== undefined } };
}

function prepGroups(prep: PrepStep[], context: Context, marks: Marks): PlanGroup[] {
  return (Object.keys(PREP_LABELS) as PrepStep['when'][]).map((when) => ({
    label: PREP_LABELS[when],
    rows: prep
      .filter((step) => step.when === when)
      .map((step) => prepRow(step, context, marks[step.id]?.mark)),
  }));
}

const timedRow = (step: TimelineStep, context: Context): PlanRow =>
  toRow(step, `${step.estimated ? '~' : ''}${formatClock(step.start)}`, context);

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
    warnings: [...messages('warning'), ...timeline.notices.map(({ message }) => message)],
    groups: [
      ...prepGroups(timeline.prep, parts, parts.marks),
      { label: 'On the day', rows: timeline.steps.map((step) => timedRow(step, parts)) },
    ].filter(({ rows }) => rows.length > 0),
  };
}
