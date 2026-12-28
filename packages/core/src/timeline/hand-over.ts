import { toMs } from '../time.ts';
import type { Movable } from './shift.ts';

const isTimer = ({ kind }: Movable) => kind === 'fixed' || kind === 'probe';

/**
 * Whether a timer has to be started without being told by the one before it. The alert that ends
 * a timer or a hold says what to do next, so a timer that starts at that moment is already
 * announced. One that follows an action, a wait, or nothing at all is not.
 */
export function startsAlone(step: Movable, steps: readonly Movable[]): boolean {
  if (!isTimer(step)) return false;
  return !steps.some(
    (other) =>
      step.after?.includes(other.id) &&
      other.kind !== 'action' &&
      toMs(other.end) === toMs(step.start),
  );
}
