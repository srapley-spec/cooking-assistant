/** What the current-and-next page says, worked out from the live state. */
import { currentAndNext, type CookStep } from '@cooking-assistant/core';
import type { ProbeTileProps } from '../components/probe-tile.tsx';
import { formatClock } from '../format/time.ts';
import type { LiveCook } from '../live/cook-connection.ts';
import { insteadOfSteps, noticeFor, servingText } from './cook-notice.ts';
import { toProbeTile } from './probe-view.ts';
import { formatStepClock, stepTime, toStepView, type StepView } from './step-view.ts';

export type NowView =
  | { kind: 'message'; text: string }
  | {
      kind: 'steps';
      serving: string;
      clock: string;
      notice: string | null;
      current: StepView | null;
      next: StepView | null;
      quiet: string;
      probes: ProbeTileProps[];
    };

function quietText(next: CookStep | null): string {
  return next
    ? `Nothing to do until ${formatStepClock(stepTime(next))}.`
    : 'Every step is finished.';
}

/** `waiting` is how many marks made on this device have still to be sent. */
export function toNowView(live: LiveCook, waiting = 0): NowView {
  const { cook } = live;
  const message = insteadOfSteps(live);
  if (!cook || message !== null) return { kind: 'message', text: message ?? '' };

  const now = Date.parse(cook.now);
  const { current, next } = currentAndNext(cook.steps);
  return {
    kind: 'steps',
    serving: servingText(cook),
    clock: formatClock(cook.now),
    notice: noticeFor(live, cook, waiting),
    current: current && toStepView(current, now),
    next: next && toStepView(next, now),
    quiet: quietText(next),
    probes: cook.probes.map((probe) => toProbeTile(probe, cook)),
  };
}
