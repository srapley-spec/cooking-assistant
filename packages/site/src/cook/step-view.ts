/** How one step of a live cook reads, wherever it is shown. */
import { attentionAt, type CookStep } from '@cooking-assistant/core';
import type { StepCardProps } from '../components/step-card.tsx';
import { formatSetting } from '../format/measures.ts';
import { formatAway, formatClock } from '../format/time.ts';
import { readable } from '../format/words.ts';
import { STEP_FLAGS } from './step-flags.ts';

export type StepView = Omit<StepCardProps, 'heading' | 'children' | 'now'> & { id: string };

export const isFinishedWith = ({ status }: CookStep): boolean =>
  status === 'done' || status === 'skipped';

/** A step can be finished with before its time came: skipped, or done early. */
const hasBegun = ({ status, marked, start }: CookStep): boolean =>
  marked ? Date.parse(marked.at) >= Date.parse(start) : status !== 'not-started';

/**
 * The time that matters: when to begin a step, or once it has begun, when it needs someone. It is
 * the same after the step is marked, so the step keeps its place in a list.
 */
export const stepTime = (step: CookStep): { at: string; isGuess: boolean } => ({
  at: hasBegun(step) ? attentionAt(step) : step.start,
  // The start of a probe step may be sure and only its end a guess. The state does not say which,
  // so both are shown as guesses: a start may itself wait for an earlier probe.
  isGuess: step.estimated,
});

/** Once a timer has run out, what matters is what to do now, not what it was timing. */
export const instruction = (step: CookStep): string =>
  step.kind !== 'action' && (step.status === 'due' || step.status === 'overdue-unconfirmed')
    ? (step.endText ?? step.text)
    : step.text;

/** While a timer runs, its row says what to do when it ends, and still does once that is done. */
export const whatToDo = (step: CookStep): string =>
  step.kind !== 'action' && hasBegun(step) ? (step.endText ?? step.text) : step.text;

export const stepTags = ({ equipment, setting }: CookStep): string[] =>
  [equipment && readable(equipment), setting && formatSetting(setting)].filter(
    (tag): tag is string => Boolean(tag),
  );

/** The soonest first, and steps for the same moment as they came. */
export const inTimeOrder = (steps: CookStep[]): CookStep[] => {
  const timeOf = (step: CookStep) => Date.parse(stepTime(step).at);
  return steps.toSorted((one, other) => timeOf(one) - timeOf(other));
};

export const formatStepClock = ({ at, isGuess }: ReturnType<typeof stepTime>): string =>
  `${isGuess ? '~' : ''}${formatClock(at)}`;

export function toStepView(step: CookStep, now: number): StepView {
  const time = stepTime(step);
  return {
    id: step.id,
    clock: formatStepClock(time),
    away: formatAway(time.at, now),
    text: instruction(step),
    method: step.method ?? [],
    tags: stepTags(step),
    flag: STEP_FLAGS[step.status],
  };
}
