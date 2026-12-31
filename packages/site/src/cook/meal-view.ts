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
import { dishOf, toChoices, type StepChoices } from './timer-view.ts';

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
}

function toRow(step: CookStep, current: CookStep | null): StepRowView {
  const finished = isFinishedWith(step);
  return {
    id: step.id,
    clock: finished ? formatClock(step.start) : formatStepClock(stepTime(step)),
    text: step.text,
    tags: stepTags(step, formatHeat),
    flag: STEP_FLAGS[step.status],
    changed: step.changed || step.changedBy !== undefined,
    now: step.id === current?.id,
    quiet: finished,
  };
}

/** Finished steps as they were planned, then the rest by the time each row shows. */
function inOrder({ steps }: CookState): { finished: CookStep[]; ahead: CookStep[] } {
  const timeOf = (step: CookStep) => Date.parse(stepTime(step).at);
  return {
    finished: steps.filter(isFinishedWith),
    ahead: steps
      .filter((step) => !isFinishedWith(step))
      .sort((one, other) => timeOf(one) - timeOf(other)),
  };
}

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

export function toMealView(cook: CookState, { selected, showEarlier }: MealWishes): MealView {
  const { steps } = cook;
  const { current } = currentAndNext(steps);
  const { finished, ahead } = inOrder(cook);
  const earlier = Math.max(0, finished.length - cookConfig.finishedStepsShown);
  const shown = [...(showEarlier ? finished : finished.slice(earlier)), ...ahead];
  return {
    rows: shown.map((step) => toRow(step, current)),
    earlier,
    finished: finished.length,
    progress: `${finished.length} of ${steps.length} done`,
    selected: selectedStep(cook, selected),
  };
}
