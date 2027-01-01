/**
 * A cook at the cook's own pace, as one list to work down: what to get out, then every step in the
 * order the Worker gives, which never changes. Nothing here has a time of day until it is started.
 */
import {
  currentAndNext,
  isWaitingForProbe,
  usesProbe,
  type CookState,
  type CookStep,
} from '@cooking-assistant/core';
import type { PaceAction, PaceStepView } from '../components/pace-step.tsx';
import cookConfig from '../config/cook.json';
import { formatMinutes } from '../format/measures.ts';
import { formatClock } from '../format/time.ts';
import { count } from '../format/words.ts';
import { headingsFor } from '../meal/in-jobs.ts';
import { newNeeds, wholeNeeds } from '../meal/step-needs.ts';
import { readByHand } from './by-hand.ts';
import { isFinishedWith, stepTags } from './step-view.ts';
import { dishOf, probeDetail } from './timer-view.ts';

const MINUTE = 60_000;

export interface PaceView {
  /** Which cook this is, for asking about one of its steps. */
  cook: string;
  /** Everything the steps take, in the order they take it. */
  needs: string[];
  steps: PaceStepView[];
  progress: string;
  /** Whether nothing has been done yet, which is when what to get out matters most. */
  untouched: boolean;
  /** Whether any step is cooked to a temperature, so that probes have something to say. */
  usesProbes: boolean;
}

const isTimed = ({ kind }: CookStep): boolean => kind !== 'action';

const minutesLeft = (step: CookStep, now: number): number =>
  Math.max(0, Math.ceil((Date.parse(step.end) - now) / MINUTE));

/** How long a step that has not begun will take, as the recipe says it. */
function lengthOf(step: CookStep): string {
  const { minutes } = step;
  const said = step.kind === 'hold' ? minutes?.min : minutes?.planned;
  const length = said ?? Math.round((Date.parse(step.end) - Date.parse(step.start)) / MINUTE);
  return step.kind === 'hold' ? `at least ${formatMinutes(length)}` : formatMinutes(length);
}

interface Among {
  cook: CookState;
  now: number;
  byHand: Set<number>;
}

/** What a step's own time says: nothing for something done by hand. */
function timeOf(step: CookStep, { cook, now, byHand }: Among): PaceStepView['time'] {
  if (!isTimed(step) || isFinishedWith(step)) return null;
  const byProbe = isWaitingForProbe(step);
  if (step.status === 'not-started') {
    const text = byProbe ? 'Cooked to temperature' : `Takes ${lengthOf(step)}`;
    return { state: 'waiting', text, start: byProbe ? 'Start' : `Start the timer` };
  }
  if (byProbe) return { state: 'running', text: probeDetail(step, cook.probes, byHand) };
  if (step.kind === 'probe') return { state: 'up', text: 'It is at temperature' };
  if (step.status === 'under-way') {
    const left = minutesLeft(step, now);
    const text = `${count(left, 'minute')} left, until ${formatClock(step.end)}`;
    return { state: 'running', text };
  }
  return { state: 'up', text: 'Time is up' };
}

const DONE: PaceAction = { kind: 'done', label: 'Done' };
const SKIP: PaceAction = { kind: 'skip', label: 'Skip' };
const UNDO: PaceAction = { kind: 'undo', label: 'Not done after all' };
const STOP: PaceAction = { kind: 'stop', label: 'Not started after all' };

/** What a step that takes its own time offers besides Done and Skip. */
function timerActions(step: CookStep, now: number, start: string): PaceAction[] {
  if (step.status === 'not-started') return [{ kind: 'start', label: start }];
  // A roast ends when its probe says, so there is no time to add to.
  if (step.kind === 'probe') return [STOP];
  const minutes = minutesLeft(step, now) + cookConfig.moreMinutes;
  return [{ kind: 'more', label: `Give it ${minutes} minutes from now`, minutes }, STOP];
}

/** Start comes before Done while a timer waits; after that Done is the thing to press. */
function actionsOf(step: CookStep, now: number, time: PaceStepView['time']): PaceAction[] {
  if (isFinishedWith(step)) return [UNDO];
  if (!isTimed(step)) return [DONE, SKIP];
  const [first, ...others] = timerActions(step, now, time?.start ?? 'Start');
  const begins = first?.kind === 'start' ? [first] : [];
  const rest = first?.kind === 'start' ? others : [first, ...others].filter((one) => !!one);
  return [...begins, DONE, ...rest, SKIP];
}

const finishedWord = ({ status }: CookStep): string | null => {
  if (status === 'done') return 'Done';
  return status === 'skipped' ? 'Skipped' : null;
};

/** What to do when it ends, once it has begun: on its own when that is now, and led into before. */
function thenOf(step: CookStep, time: PaceStepView['time']): string | null {
  const { endText } = step;
  if (endText === undefined || time === null || time.state === 'waiting') return null;
  if (time.state === 'up') return endText;
  return `${step.kind === 'probe' ? 'When it is at temperature' : 'When the time is up'}: ${endText}`;
}

function toStep(step: CookStep, among: Among): Omit<PaceStepView, 'heading' | 'next'> {
  const time = timeOf(step, among);
  return {
    id: step.id,
    text: step.text,
    // Once its time is up, what to do about it is the thing to read.
    then: thenOf(step, time),
    // The whole list is at the top, so a step says only what it is the first to use.
    needs: newNeeds(step),
    method: step.method ?? [],
    tags: stepTags(step),
    time,
    finished: finishedWord(step),
    changed: step.changed || step.changedBy !== undefined,
    choices: { id: step.id, text: step.text, finished: isFinishedWith(step) },
    actions: actionsOf(step, among.now, time),
  };
}

/** Null for a cook that keeps to the clock, which the timetable shows. */
export function toPaceView(cook: CookState): PaceView | null {
  if (cook.rules.pace !== 'own') return null;
  const { steps } = cook;
  const among: Among = {
    cook,
    now: Date.parse(cook.now),
    byHand: new Set(readByHand(cook).map(({ number }) => number)),
  };
  const headingOf = headingsFor(steps, dishOf);
  const { current: next } = currentAndNext(steps, 'own');
  const finished = steps.filter(isFinishedWith).length;
  return {
    cook: cook.id,
    needs: [...new Set(steps.flatMap(wholeNeeds))],
    steps: steps.map((step, index) => {
      const before = steps[index - 1];
      const isNewJob = before?.recipeId !== step.recipeId || before.topic !== step.topic;
      const heading = isNewJob ? headingOf(step) : null;
      return {
        ...toStep(step, among),
        next: step.id === next?.id,
        ...(heading !== null && { heading }),
      };
    }),
    progress: `${finished} of ${steps.length} done`,
    untouched: steps.every(({ status }) => status === 'not-started'),
    usesProbes: steps.some(usesProbe),
  };
}
