/** The whole meal as a list, and the one step of it that is open. */
import { currentAndNext, type CookState, type CookStep } from '@cooking-assistant/core';
import type { StepRowView } from '../components/step-row.tsx';
import cookConfig from '../config/cook.json';
import { formatHeat } from '../format/measures.ts';
import { formatClock } from '../format/time.ts';
import { STEP_FLAGS } from './step-flags.ts';
import {
  formatStepClock,
  isFinishedWith,
  stepTags,
  stepTime,
  toStepView,
  type StepView,
} from './step-view.ts';
import type { InJob } from '../meal/in-jobs.ts';
import { dishOf, everyStep, stepsAhead, toChoices, type StepChoices } from './timer-view.ts';

export interface MealView {
  rows: StepRowView[];
  /** Finished steps left out of the rows, so that what is next is in sight. */
  earlier: number;
  /** How many steps have been dealt with. */
  finished: number;
  progress: string;
  selected: { heading: string; step: StepView; choices: StepChoices } | null;
}

export interface MealWishes {
  selected: string | null;
  showEarlier: boolean;
  /** Finished steps stay in the list, small, instead of being folded away. */
  finishedInPlace: boolean;
}

function toRow(step: CookStep, current: CookStep | null, inPlace: boolean): StepRowView {
  const finished = isFinishedWith(step);
  return {
    id: step.id,
    clock: finished && !inPlace ? formatClock(step.start) : formatStepClock(stepTime(step)),
    text: step.text,
    tags: finished && inPlace ? [] : stepTags(step, formatHeat),
    flag: STEP_FLAGS[step.status],
    changed: step.changed || step.changedBy !== undefined,
    now: step.id === current?.id,
    quiet: finished,
    small: finished && inPlace,
  };
}

/** Finished steps as they were planned, without the earlier ones, then the rest job by job. */
const folded = (steps: CookStep[], earlier: number): InJob<CookStep>[] => [
  ...steps
    .filter(isFinishedWith)
    .slice(earlier)
    .map((step) => ({ step, heading: {} })),
  ...stepsAhead(steps),
];

function selectedStep(cook: CookState, wanted: string | null) {
  const { current, next } = currentAndNext(cook.steps);
  const chosen = cook.steps.find(({ id }) => id === wanted);
  const step = chosen ?? current ?? next ?? cook.steps.at(-1);
  if (!step) return null;
  const now = Date.parse(cook.now);
  return {
    heading: step.id === current?.id ? `Now · ${dishOf(step)}` : dishOf(step),
    step: toStepView(step, now),
    choices: toChoices(step, now),
  };
}

export function toMealView(cook: CookState, wishes: MealWishes): MealView {
  const { steps } = cook;
  const { selected, showEarlier, finishedInPlace } = wishes;
  const { current } = currentAndNext(steps);
  const finished = steps.filter(isFinishedWith).length;
  const earlier = finishedInPlace ? 0 : Math.max(0, finished - cookConfig.finishedStepsShown);
  const shown = finishedInPlace ? everyStep(steps) : folded(steps, showEarlier ? 0 : earlier);
  return {
    rows: shown.map(({ step, heading }) => ({
      ...toRow(step, current, finishedInPlace),
      ...heading,
    })),
    earlier,
    finished,
    progress: `${finished} of ${steps.length} done`,
    selected: selectedStep(cook, selected),
  };
}
