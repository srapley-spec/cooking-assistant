import { attentionAt, isWaitingForProbe } from './step-status.ts';
import type { AlertTimings } from '../types.ts';
import type { LiveStep, Marks } from './types.ts';

const SECOND = 1000;

/** One moment when somebody has to do something. */
export interface Alert {
  id: string;
  at: string;
  text: string;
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

/** A step moved to another time is a new alert, so a device does not take it for the old one. */
function alertId(steps: LiveStep[], at: string): string {
  return `a-${shortHash([at, ...steps.map((step) => step.id)].join('\n'))}`;
}

function joinSentences(steps: LiveStep[]): string {
  return steps
    .map((step) => (step.kind === 'action' ? step.text : (step.endText ?? step.text)).trim())
    .map((text) => (/[.!?]$/.test(text) ? text : `${text}.`))
    .join(' ');
}

/**
 * Every alert of a cook that nobody has dealt with, earliest first, including those already due.
 * Those within the merge window of the first in a group become one.
 */
export function pendingAlerts(
  steps: LiveStep[],
  marks: Marks,
  timings: Pick<AlertTimings, 'mergeWindowSeconds'>,
): Alert[] {
  const timed = steps
    .filter((step) => !isWaitingForProbe(step))
    .map((step) => ({ step, at: attentionAt(step) }))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || a.step.id.localeCompare(b.step.id));

  const groups: { at: string; steps: LiveStep[] }[] = [];
  for (const { step, at } of timed) {
    const group = groups.at(-1);
    const window = timings.mergeWindowSeconds * SECOND;
    if (group && Date.parse(at) - Date.parse(group.at) <= window) group.steps.push(step);
    else groups.push({ at, steps: [step] });
  }
  // Marked steps still count towards the group and its id, so confirming one of two merged
  // steps does not turn the other into a new alert that is announced again.
  return groups.flatMap((group) => {
    const waiting = group.steps.filter((step) => !marks[step.id]);
    if (waiting.length === 0) return [];
    return {
      id: alertId(group.steps, group.at),
      at: group.at,
      text: joinSentences(waiting),
      stepIds: waiting.map((step) => step.id),
      unpredictable: waiting.some((step) => step.reachedAt !== undefined),
    };
  });
}
