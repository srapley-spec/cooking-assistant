/** How one step of a live cook reads, wherever it is shown. */
import { expectedEnd, type CookStep, type ProbeState } from '@cooking-assistant/core';
import type { StepCardProps } from '../components/step-card.tsx';
import { formatSetting } from '../format/measures.ts';
import { formatAway, formatClock } from '../format/time.ts';
import { readable } from '../format/words.ts';
import { STEP_FLAGS } from './step-flags.ts';

export interface Moment {
  /** The time now, in milliseconds. */
  now: number;
  probes: ProbeState[];
}

export type StepView = Omit<StepCardProps, 'heading' | 'children' | 'now'> & { id: string };

export const isFinishedWith = ({ status }: CookStep): boolean =>
  status === 'done' || status === 'skipped';

/** The time that matters: when to begin a step, or once it has begun, when it needs someone. */
export function stepTime(step: CookStep, probes: ProbeState[]): { at: string; isGuess: boolean } {
  if (step.status === 'not-started') return { at: step.start, isGuess: false };
  const { at, basis } = expectedEnd(step, probes);
  return { at, isGuess: basis !== 'clock' };
}

/** Once a timer has run out, what matters is what to do now, not what it was timing. */
export const instruction = (step: CookStep): string =>
  step.kind !== 'action' && (step.status === 'due' || step.status === 'overdue-unconfirmed')
    ? (step.endText ?? step.text)
    : step.text;

export const stepTags = ({ equipment, setting }: CookStep): string[] =>
  [equipment && readable(equipment), setting && formatSetting(setting)].filter(
    (tag): tag is string => Boolean(tag),
  );

export const formatStepClock = ({ at, isGuess }: ReturnType<typeof stepTime>): string =>
  `${isGuess ? '~' : ''}${formatClock(at)}`;

export function toStepView(step: CookStep, { now, probes }: Moment): StepView {
  const time = stepTime(step, probes);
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
