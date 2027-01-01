/** What to say when there is no cook to show, or when what is shown might be wrong. */
import { isWaitingForProbe, type CookState } from '@cooking-assistant/core';
import { formatClock } from '../format/time.ts';
import { count } from '../format/words.ts';
import type { LiveCook } from '../live/cook-connection.ts';

const MESSAGES: Record<LiveCook['link'], string> = {
  connecting: 'Connecting to the kitchen.',
  live: 'Connecting to the kitchen.',
  lost: 'Can’t reach the kitchen. Trying again.',
  idle: 'Nothing is cooking.',
  'signed-out': 'This device is signed out.',
};

export const FINISHED = 'This cook has finished.';
const PREP_FINISHED = 'This prep has finished.';

/** Set when there are no steps to show. */
export function insteadOfSteps({ link, cook }: LiveCook): string | null {
  if (!cook) return MESSAGES[link];
  if (!cook.finished) return null;
  return cook.prepOnly ? PREP_FINISHED : FINISHED;
}

const waitingText = (waiting: number): string =>
  waiting > 0 ? ` ${count(waiting, 'mark')} made here will be sent when it is back.` : '';

/** The last state can be old. Saying so matters more than anything else on the page. */
export function noticeFor(
  { link, heardAt }: LiveCook,
  cook: CookState,
  waiting: number,
): string | null {
  if (link !== 'live') {
    return `Not connected since ${formatClock(heardAt)}. Timers carry on here, but steps may have changed.${waitingText(waiting)}`;
  }
  // Where nothing is cooked to a temperature there is none to check, so nothing to say.
  const hasTemperatures = cook.steps.some(isWaitingForProbe);
  return cook.degraded && hasTemperatures
    ? 'No readings from the kitchen. Check temperatures by hand.'
    : null;
}

/** A cook that is only prep, the day before or that morning, has nothing to serve. */
export const isMeal = ({ prepOnly }: CookState): boolean => !prepOnly;

export const servingText = (cook: CookState): string =>
  isMeal(cook)
    ? cook.courses.map(({ name, serveAt }) => `${name} at ${formatClock(serveAt)}`).join(' · ')
    : 'Prep';
