/** Every time that still matters in a cook, in order, and what to do when each comes. */
import { isWaitingForProbe, type CookState, type CookStep } from '@cooking-assistant/core';
import type { Flag } from '../components/status-flag.tsx';
import type { StepDetailsView } from '../components/step-details.tsx';
import type { TimerRowView } from '../components/timer-row.tsx';
import cookConfig from '../config/cook.json';
import { formatMinutes, formatTemperature } from '../format/measures.ts';
import { formatAway } from '../format/time.ts';
import { inWords, readable } from '../format/words.ts';
import { STEP_FLAGS } from './step-flags.ts';
import {
  formatStepClock,
  instruction,
  isFinishedWith,
  stepTags,
  stepTime,
  type Moment,
} from './step-view.ts';

const MINUTE = 60_000;
const BY_ASSISTANT: Flag = { tone: 'planned', text: 'Changed by the assistant' };
const FOR_THIS_MEAL: Flag = { tone: 'planned', text: 'Changed for this meal' };

/** What a person can do about one step. */
export interface StepChoices {
  id: string;
  text: string;
  finished: boolean;
  /** For a running timer: how long it would then have left, in minutes, if given more. */
  moreTime: number | null;
}

export interface TimerView {
  row: TimerRowView;
  details: StepDetailsView;
  choices: StepChoices;
}

export const dishOf = ({ recipeId }: CookStep): string =>
  recipeId === null ? 'Added during the cook' : readable(recipeId);

export const toDetails = (step: CookStep): StepDetailsView => ({
  dish: dishOf(step),
  needs: [],
  method: step.method ?? [],
});

export function toChoices(step: CookStep, now: number): StepChoices {
  const isTimer = step.kind === 'fixed' || step.kind === 'hold';
  const isRunning = isTimer && step.status !== 'not-started' && !isFinishedWith(step);
  const left = Math.max(0, Math.ceil((Date.parse(step.end) - now) / MINUTE));
  return {
    id: step.id,
    text: step.text,
    finished: isFinishedWith(step),
    moreTime: isRunning ? left + cookConfig.moreMinutes : null,
  };
}

function probeDetail(step: CookStep, { probes }: Moment, byHand: boolean): string {
  const sentences = (step.probes ?? []).map(({ number, target }) => {
    const live = probes.find((probe) => probe.number === number);
    const aim = `Target ${formatTemperature(target)}.`;
    if (!live || live.value === null || live.stale) return `${aim} Check by hand.`;
    const pace = live.forecast
      ? `, rising ${formatTemperature(Number(live.forecast.ratePerMinute.toFixed(1)))} a minute`
      : '';
    return `Probe ${number} is ${formatTemperature(live.value)}${pace}. ${aim}`;
  });
  return [...sentences, ...(byHand ? ['Type in what you read, under Temperatures.'] : [])].join(
    ' ',
  );
}

function detailOf(step: CookStep, moment: Moment, byHand: boolean): string {
  if (step.status !== 'not-started' && isWaitingForProbe(step)) {
    return probeDetail(step, moment, byHand);
  }
  if (step.status !== 'not-started' || step.kind === 'action') return `${dishOf(step)}.`;
  const minutes = Math.round((Date.parse(step.end) - Date.parse(step.start)) / MINUTE);
  return `${dishOf(step)}. Takes about ${formatMinutes(minutes)}.`;
}

function sourceOf(step: CookStep): string {
  if (step.status === 'not-started' || !isWaitingForProbe(step)) return 'Clock';
  const numbers = (step.probes ?? []).map(({ number }) => String(number));
  return `Probe ${inWords(numbers)}`;
}

export function stepMarks(step: CookStep): Flag[] {
  const needsSaying = step.status === 'due' || step.status === 'overdue-unconfirmed';
  return [
    ...(needsSaying ? [STEP_FLAGS[step.status]] : []),
    ...(step.changedBy ? [BY_ASSISTANT] : []),
    ...(step.changed ? [FOR_THIS_MEAL] : []),
  ];
}

/** While a timer runs, its row already says what to do when it ends. */
const whatToDo = (step: CookStep): string =>
  step.status === 'under-way' ? (step.endText ?? step.text) : instruction(step);

export function toTimerViews({ steps, probes, now, mode, degraded }: CookState): TimerView[] {
  const moment = { now: Date.parse(now), probes };
  return steps
    .filter((step) => !isFinishedWith(step))
    .map((step) => ({ step, time: stepTime(step, probes) }))
    .sort((a, b) => Date.parse(a.time.at) - Date.parse(b.time.at))
    .map(({ step, time }, index) => ({
      row: {
        id: step.id,
        clock: formatStepClock(time),
        away: formatAway(time.at, moment.now),
        text: whatToDo(step),
        detail: detailOf(step, moment, mode === 'away' || degraded),
        tags: [sourceOf(step), ...stepTags(step)],
        flags: stepMarks(step),
        next: index === 0,
      },
      details: toDetails(step),
      choices: toChoices(step, moment.now),
    }));
}
