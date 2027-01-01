import { awaitsStart } from './pace.ts';
import { attentionAt, isWaitingForProbe } from './step-status.ts';
import { startsAlone } from '../timeline/hand-over.ts';
import { followingOn } from '../timeline/jobs.ts';
import type { AlertTimings } from '../types.ts';
import type { CookPace, LiveStep, Marks } from './types.ts';
import { isHeldUp } from './waiting.ts';

const SECOND = 1000;

/** One moment when somebody has to do something. */
export interface Alert {
  id: string;
  at: string;
  text: string;
  /** What to say again while nobody confirms it. Null when there is nothing to confirm. */
  chaseText: string | null;
  stepIds: string[];
  /** True when it could not have been known in advance, so a device must be told by a push. */
  unpredictable: boolean;
}

/** FNV-1a, 64 bit. Short, stable and repeatable; it is a name, not a safeguard. */
function shortHash(text: string): string {
  let hash = 0xcbf29ce484222325n;
  for (let index = 0; index < text.length; index += 1) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(text.charCodeAt(index))) * 0x100000001b3n);
  }
  return hash.toString(16).padStart(16, '0');
}

/** One sentence at one time. A step can have two: its start and its end. */
interface Moment {
  step: LiveStep;
  at: string;
  sentence: string;
  /** A timer starting is only news. A timer ending, or an action, waits to be confirmed. */
  confirmable: boolean;
}

function momentsOf(step: LiveStep, steps: readonly LiveStep[], pace?: CookPace): Moment[] {
  const moments: Moment[] = [];
  // A timer someone added has no recipe, and they know that they have just started it. So does
  // anybody who started one at their own pace.
  if (pace !== 'own' && step.recipeId !== null && startsAlone(step, steps)) {
    moments.push({ step, at: step.start, sentence: step.text, confirmable: false });
  }
  if (!isWaitingForProbe(step)) {
    const sentence = step.kind === 'action' ? step.text : (step.endText ?? step.text);
    moments.push({ step, at: attentionAt(step), sentence, confirmable: true });
  }
  return moments;
}

const nameOf = ({ step, confirmable }: Moment) => (confirmable ? step.id : `${step.id} starts`);

/** A step moved to another time is a new alert, so a device does not take it for the old one. */
export function alertId(names: string[], at: string): string {
  // One moment can be written in several ways, and a device and the Worker may differ.
  const moment = new Date(at).toISOString();
  return `a-${shortHash([moment, ...names].join('\n'))}`;
}

function joinSentences(moments: Moment[]): string {
  return moments
    .map(({ sentence }) => sentence.trim())
    .map((text) => (/[.!?]$/.test(text) ? text : `${text}.`))
    .join(' ');
}

/**
 * Every alert of a cook that nobody has dealt with, earliest first, including those already due.
 * A step waiting for a probe that has not got there gives none: nobody knows when it will be.
 * Those within the merge window of the first in a group become one.
 */
export function pendingAlerts(
  steps: LiveStep[],
  marks: Marks,
  timings: Pick<AlertTimings, 'mergeWindowSeconds'> & { pace?: CookPace | undefined },
): Alert[] {
  const { pace } = timings;
  // At the cook's own pace only what somebody has started is announced: when its time is up.
  const isAnnounced = (step: LiveStep) =>
    pace === 'own' ? !awaitsStart(step, pace) : !isHeldUp(step, steps, marks);
  const moments = steps
    .filter(isAnnounced)
    .flatMap((step) => momentsOf(step, steps, pace))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || nameOf(a).localeCompare(nameOf(b)));

  const groups: { at: string; moments: Moment[] }[] = [];
  for (const moment of moments) {
    const group = groups.at(-1);
    const window = timings.mergeWindowSeconds * SECOND;
    if (group && Date.parse(moment.at) - Date.parse(group.at) <= window) group.moments.push(moment);
    else groups.push({ at: moment.at, moments: [moment] });
  }
  // Of what falls at the same moment, what goes on with a job already begun is said first.
  const goesOn = followingOn(steps);
  const byJob = (a: Moment, b: Moment) =>
    Date.parse(a.at) - Date.parse(b.at) || Number(goesOn.has(b.step)) - Number(goesOn.has(a.step));
  // Marked steps still count towards the group and its id, so confirming one of two merged
  // steps does not turn the other into a new alert that is announced again.
  return groups.flatMap((group) => {
    const waiting = group.moments.filter(({ step }) => !marks[step.id]).sort(byJob);
    if (waiting.length === 0) return [];
    const toConfirm = waiting.filter(({ confirmable }) => confirmable);
    return {
      id: alertId(group.moments.map(nameOf), group.at),
      at: group.at,
      text: joinSentences(waiting),
      chaseText: toConfirm.length > 0 ? joinSentences(toConfirm) : null,
      stepIds: [...new Set(waiting.map(({ step }) => step.id))],
      unpredictable: toConfirm.some(({ step }) => step.reachedAt !== undefined),
    };
  });
}
