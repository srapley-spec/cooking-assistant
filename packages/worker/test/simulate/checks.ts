/** Every expectation in tests/simulate/expectations.json, by its id, with the check that decides it. */
import * as amounts from './checks-amounts.ts';
import * as changes from './checks-changes.ts';
import * as timing from './checks-timing.ts';
import { applies, expectations } from './expectations.ts';
import type { Check, Transcript } from './transcript.ts';

export const checks: Record<string, Check> = {
  'amounts-kept': amounts.amountsKept,
  'amounts-follow-eaters': amounts.amountsFollowEaters,
  'written-order': amounts.writtenOrder,
  'needs-first': amounts.needsFirst,
  'oven-setting': amounts.ovenSetting,
  'instructions-carried': amounts.instructionsCarried,
  'hands-not-doubled': amounts.handsNotDoubled,
  'no-kitchen-warning': timing.noKitchenWarning,
  'alerts-for-timers-only': timing.alertsForTimersOnly,
  'alert-said-once': timing.alertSaidOnce,
  'timer-end-told': timing.timerEndTold,
  'timer-waits': timing.timerWaits,
  'timers-run-full': timing.timersRunFull,
  'hot-pan-never-waits': timing.hotPanNeverWaits,
  'probe-ends-step': timing.probeEndsStep,
  'meat-rests': timing.meatRests,
  'added-timer-rings': changes.addedTimerRings,
  'skipped-sear-warned': changes.skippedSearWarned,
  'on-time': timing.onTime,
  finishes: timing.finishes,
};

export interface Result {
  id: string;
  says: string;
  /** What was wrong. Empty when it passed. */
  wrong: string[];
}

/** Every expectation asked of this meal, with what the cook showed. */
export const judge = (transcript: Transcript): Result[] =>
  expectations
    .filter((expectation) => applies(expectation, transcript))
    .map(({ id, says }) => ({
      id,
      says,
      wrong: checks[id]?.(transcript) ?? ['No check decides this'],
    }));
