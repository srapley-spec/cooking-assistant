/**
 * The moments of a simulated cook that a screen is shown, for tests/browser/simulated-cooks.spec.ts
 * to put in front of the real Cook screen: the start, the first running timer, the first problem
 * and the end.
 */
import type { CookState, CookStep } from '@cooking-assistant/core';
import { last, type Transcript } from './transcript.ts';

/** The id the invented Worker of the browser tests answers for. A real one is random. */
const COOK = 'example-cook';

/** A timer somebody added gets a random id, and an alert's id is made from its steps' ids. */
const RANDOM_TIMER = /timer-[0-9a-f-]{36}/g;

/** The same state with names that are the same on every run, so that the files only change when a cook does. */
function named(state: CookState): CookState {
  const steady = JSON.parse(
    JSON.stringify(state).replace(RANDOM_TIMER, 'timer-added'),
  ) as CookState;
  return {
    ...steady,
    alerts: steady.alerts.map((alert, index) => ({ ...alert, id: `alert-${index + 1}` })),
  };
}

export interface ShownMoment {
  /** What this moment is, in a few words. */
  at: string;
  state: CookState;
}

const isRunningTimer = ({ kind, status }: CookStep) => kind !== 'action' && status === 'under-way';

/** The first state that is so, as one moment, or nothing. */
function firstWhere(
  at: string,
  { moments }: Transcript,
  isSo: (state: CookState) => boolean,
): ShownMoment[] {
  const found = moments.find(({ state }) => isSo(state));
  return found ? [{ at, state: found.state }] : [];
}

export function shownMoments(transcript: Transcript): ShownMoment[] {
  const moments: ShownMoment[] = [
    { at: 'before anything is done', state: transcript.first },
    ...firstWhere('a timer is running', transcript, ({ steps }) => steps.some(isRunningTimer)),
    ...firstWhere('the app reports a problem', transcript, ({ problems }) => problems.length > 0),
    { at: 'every step is done', state: last(transcript) },
  ];
  return moments
    .toSorted((a, b) => a.state.now.localeCompare(b.state.now))
    .map(({ at, state }) => ({ at, state: named({ ...state, id: COOK }) }));
}
