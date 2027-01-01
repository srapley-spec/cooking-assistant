/** Every time that still matters in a cook, in order, and what to do when each comes. */
import {
  emptiedPlaces,
  isWaitingForProbe,
  omit,
  type CookState,
  type CookStep,
  type ProbeState,
} from '@cooking-assistant/core';
import type { Flag } from '../components/status-flag.tsx';
import type { StepDetailsView } from '../components/step-details.tsx';
import type { StepRowView } from '../components/step-row.tsx';
import type { TimerRowView } from '../components/timer-row.tsx';
import cookConfig from '../config/cook.json';
import { formatMinutes, formatTemperature } from '../format/measures.ts';
import { formatAway, formatClock } from '../format/time.ts';
import { count, inWords, readable } from '../format/words.ts';
import { inJobs, type InJob } from '../meal/in-jobs.ts';
import { newNeeds, stepNeeds } from '../meal/step-needs.ts';
import { readByHand } from './by-hand.ts';
import { STEP_FLAGS } from './step-flags.ts';
import { formatStepClock, isFinishedWith, stepTags, stepTime, whatToDo } from './step-view.ts';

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

/** A step that has been dealt with, small enough to stay in the list with the timers. */
export interface FinishedInPlace extends Omit<TimerView, 'row'> {
  finishedRow: StepRowView;
}

export const dishOf = ({ recipeId }: CookStep): string =>
  recipeId === null ? 'Added during the cook' : readable(recipeId);

export const toDetails = (step: CookStep): StepDetailsView => ({
  dish: dishOf(step),
  needs: stepNeeds(step),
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

export function probeDetail(step: CookStep, probes: ProbeState[], byHand: Set<number>): string {
  const typesIn = step.probes?.some(({ number }) => byHand.has(number));
  const uses = step.probes ?? [];
  const emptied = emptiedPlaces(step);
  const sentences = uses.map(({ number, label, target, hold }) => {
    // With several, which part each is in matters.
    const part = uses.length + emptied.length > 1 ? `${label}: ` : '';
    const live = probes.find((probe) => probe.number === number);
    const stay = hold
      ? ` Then keep it at ${formatTemperature(hold.minimum)} or above for ${count(hold.minutes, 'minute')}.`
      : '';
    const aim = `Target ${formatTemperature(target)}.${stay}`;
    if (live?.value === null && live.settling) return `${part}Probe ${number} is settling. ${aim}`;
    if (!live || live.value === null || live.stale) return `${part}${aim} Check by hand.`;
    const pace = live.forecast
      ? `, rising ${formatTemperature(Number(live.forecast.ratePerMinute.toFixed(1)))} a minute`
      : '';
    return `${part}Probe ${number} is ${formatTemperature(live.value)}${pace}. ${aim}`;
  });
  const unmeasured = emptied.map(
    ({ label, target }) => `${label}: Target ${formatTemperature(target)}. Check by hand.`,
  );
  return [
    ...sentences,
    ...unmeasured,
    ...(typesIn ? ['Type in what you read, under Temperatures.'] : []),
  ].join(' ');
}

function detailOf(step: CookStep, probes: ProbeState[], byHand: Set<number>): string {
  if (step.status !== 'not-started' && isWaitingForProbe(step)) {
    return probeDetail(step, probes, byHand);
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

/** By the time each step needs somebody. */
const BY_NEED = { nameOf: dishOf, timeOf: (step: CookStep) => stepTime(step).at };

/** Every step, job by job, with what is finished where it was. */
export const everyStep = (steps: readonly CookStep[]): InJob<CookStep>[] => inJobs(steps, BY_NEED);

/** What is not finished with, job by job. */
export const stepsAhead = (steps: readonly CookStep[]): InJob<CookStep>[] =>
  inJobs(steps, { ...BY_NEED, isListed: (step) => !isFinishedWith(step) });

/**
 * A step begins by the clock, often before anybody has done it. Its row then says how it ends, so
 * the amounts stay, and say that they are what it began with.
 */
function amountsOf(step: CookStep): string[] {
  const needs = newNeeds(step);
  return whatToDo(step) === step.text || needs.length === 0
    ? needs
    : [`Started with ${needs.join(' · ')}`];
}

export function toTimerViews(cook: CookState): TimerView[] {
  const { steps, probes, now } = cook;
  const byHand = new Set(readByHand(cook).map(({ number }) => number));
  const time = Date.parse(now);
  return stepsAhead(steps).map(({ step, heading }, index) => {
    const when = stepTime(step);
    return {
      row: {
        id: step.id,
        clock: formatStepClock(when),
        away: formatAway(when.at, time),
        text: whatToDo(step),
        needs: amountsOf(step),
        detail: detailOf(step, probes, byHand),
        tags: [sourceOf(step), ...stepTags(step)],
        flags: stepMarks(step),
        next: index === 0,
        ...heading,
      },
      details: toDetails(step),
      choices: toChoices(step, time),
    };
  });
}

const toFinishedInPlace = (step: CookStep, now: number): FinishedInPlace => ({
  finishedRow: {
    id: step.id,
    clock: formatStepClock(stepTime(step)),
    text: whatToDo(step),
    tags: [],
    flag: STEP_FLAGS[step.status],
    quiet: true,
    small: true,
  },
  details: toDetails(step),
  choices: toChoices(step, now),
});

/** Every step, job by job: the timers, and what is finished where it was among them. */
export function withFinishedInPlace(
  timers: TimerView[],
  { steps, now }: CookState,
): (TimerView | FinishedInPlace)[] {
  const waiting = new Map(timers.map((timer) => [timer.row.id, timer]));
  return everyStep(steps).map(({ step, heading }) => {
    const timer = waiting.get(step.id);
    // A job can begin with a step that is finished, so its heading is not where the timers had it.
    if (timer) return { ...timer, row: { ...omit(timer.row, ['heading']), ...heading } };
    const finished = toFinishedInPlace(step, Date.parse(now));
    return { ...finished, finishedRow: { ...finished.finishedRow, ...heading } };
  });
}

/** What has been dealt with, as it was planned, so that it can be read again or taken back. */
export const toFinishedViews = ({ steps, now }: CookState): TimerView[] =>
  steps.filter(isFinishedWith).map((step) => ({
    row: {
      id: step.id,
      clock: formatClock(step.start),
      away: '',
      text: step.text,
      detail: `${dishOf(step)}.`,
      tags: stepTags(step),
      flags: [STEP_FLAGS[step.status]],
      next: false,
    },
    details: toDetails(step),
    choices: toChoices(step, Date.parse(now)),
  }));
