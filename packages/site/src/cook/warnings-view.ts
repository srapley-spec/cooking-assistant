/** What a person should act on now, before any timer: food that is cooling, a broken plan, lateness. */
import { earlyMinutes, type CookState, type ProbeState } from '@cooking-assistant/core';
import cookConfig from '../config/cook.json';
import { formatClock } from '../format/time.ts';
import { count } from '../format/words.ts';

export interface WarningsView {
  /** Food being kept hot that has gone below the line. Food safety only. */
  cooling: string[];
  /** Set when food is being kept hot and nobody has said how hot that has to be. */
  noLimit: string | null;
  /** What no longer works because of how the cook has gone. */
  broken: string[];
  /** Null when the meal is on time. */
  behind: { minutes: number; text: string } | null;
  /** Set when a probe says its food is ready well before the plan needs it. */
  early: { minutes: number; text: string } | null;
}

const NO_LIMIT =
  'Nobody has set the lowest temperature for food kept hot, so there is no warning if this cools.';

/** `null` unless the food on this probe is being kept hot and has cooled too far. */
export function coolingText({ holdSafety }: ProbeState): string | null {
  if (holdSafety?.state !== 'dropped') return null;
  const since = holdSafety.since ? `, since ${formatClock(holdSafety.since)}` : '';
  return `${holdSafety.message ?? 'Too cool for food kept hot'}${since}.`;
}

const isHolding = ({ steps }: CookState): boolean =>
  steps.some(
    ({ kind, status }) => kind === 'hold' && status !== 'not-started' && status !== 'done',
  );

/** In whole taps of the button that moves the meal, so that nothing is left with no time to spare. */
function toEarly(cook: CookState): WarningsView['early'] {
  const { earlierMinutes } = cookConfig;
  const minutes = Math.floor(earlyMinutes(cook) / earlierMinutes) * earlierMinutes;
  if (minutes === 0) return null;
  return { minutes, text: `Running early. You could eat ${count(minutes, 'minute')} sooner.` };
}

export function toWarnings(cook: CookState): WarningsView {
  const { behindMinutes: minutes, problems, probes, rules } = cook;
  const isUnguarded = rules.hotHolding === null && probes.length > 0 && isHolding(cook);
  return {
    cooling: probes.flatMap((probe) => {
      const text = coolingText(probe);
      return text === null ? [] : [`${probe.label}: ${text}`];
    }),
    noLimit: isUnguarded ? NO_LIMIT : null,
    broken: problems.map(({ message }) => message),
    behind:
      minutes > 0 ? { minutes, text: `The meal is ${count(minutes, 'minute')} behind.` } : null,
    early: toEarly(cook),
  };
}
