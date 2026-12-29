/** What the current-and-next page says, worked out from the live state and the time. */
import {
  attentionAt,
  currentAndNext,
  isWaitingForProbe,
  type CookState,
  type CookStep,
  type ProbeState,
} from '@cooking-assistant/core';
import type { ProbeTileProps } from '../components/probe-tile.tsx';
import type { StepCardProps } from '../components/step-card.tsx';
import { formatSetting, formatTemperature } from '../format/measures.ts';
import { formatAway, formatClock } from '../format/time.ts';
import { readable } from '../format/words.ts';
import type { LiveCook } from '../live/cook-connection.ts';
import { STEP_FLAGS } from './step-flags.ts';

type StepView = Omit<StepCardProps, 'heading' | 'children' | 'now'>;

export type NowView =
  | { kind: 'message'; text: string }
  | {
      kind: 'steps';
      serving: string;
      clock: string;
      notice: string | null;
      current: (StepView & { id: string }) | null;
      next: StepView | null;
      quiet: string;
      probes: ProbeTileProps[];
    };

/** A step that has not begun counts down to its start; one that has, to when it needs someone. */
const timeToShow = (step: CookStep): string =>
  step.status === 'not-started' ? step.start : attentionAt(step);

function toStepView(step: CookStep, now: number): StepView {
  const at = timeToShow(step);
  const isGuess = step.status !== 'not-started' && isWaitingForProbe(step);
  return {
    clock: `${isGuess ? '~' : ''}${formatClock(at)}`,
    away: formatAway(at, now),
    text: step.text,
    method: step.method ?? [],
    tags: [
      step.equipment && readable(step.equipment),
      step.setting && formatSetting(step.setting),
    ].filter((tag): tag is string => Boolean(tag)),
    flag: STEP_FLAGS[step.status],
  };
}

function toProbeTile({
  number,
  label,
  value,
  at,
  target,
  forecast,
  stale,
}: ProbeState): ProbeTileProps {
  const heard = at === null ? 'No reading yet' : `No reading since ${formatClock(at)}`;
  const reached = value !== null && value >= target;
  const outlook = forecast
    ? `About ${formatClock(forecast.eta)} to reach ${formatTemperature(target)}`
    : `Target ${formatTemperature(target)}. Check by hand.`;
  return {
    number,
    label,
    reading: value === null ? '–' : `${value.toFixed(1)}°`,
    meaning:
      stale || value === null ? heard : reached ? `Reached ${formatTemperature(target)}` : outlook,
    stale: stale || value === null,
  };
}

/** The last state can be old. Saying so matters more than anything else on the page. */
function noticeFor({ link, heardAt }: LiveCook, cook: CookState): string | null {
  if (link !== 'live') {
    return `Not connected since ${formatClock(heardAt)}. These steps may have changed.`;
  }
  return cook.degraded ? 'No readings from the kitchen. Check temperatures by hand.' : null;
}

const MESSAGES: Record<LiveCook['link'], string> = {
  connecting: 'Connecting to the kitchen.',
  live: 'Connecting to the kitchen.',
  lost: 'Can’t reach the kitchen. Trying again.',
  idle: 'Nothing is cooking.',
  'signed-out': 'This device is signed out.',
};

function quietText(next: CookStep | null): string {
  return next ? `Nothing to do until ${formatClock(next.start)}.` : 'Every step is finished.';
}

export function toNowView(live: LiveCook, deviceNow: number): NowView {
  const { cook, heardAt } = live;
  if (!cook) return { kind: 'message', text: MESSAGES[live.link] };
  if (cook.finished) return { kind: 'message', text: 'This cook has finished.' };

  // The Worker's clock, carried on by this device's since the state arrived.
  const now = Date.parse(cook.now) + Math.max(0, deviceNow - heardAt);
  const { current, next } = currentAndNext(cook.steps);
  return {
    kind: 'steps',
    serving: cook.courses
      .map(({ name, serveAt }) => `${name} at ${formatClock(serveAt)}`)
      .join(' · '),
    clock: formatClock(now),
    notice: noticeFor(live, cook),
    current: current && { id: current.id, ...toStepView(current, now) },
    next: next && toStepView(next, now),
    quiet: quietText(next),
    probes: cook.probes.map(toProbeTile),
  };
}
