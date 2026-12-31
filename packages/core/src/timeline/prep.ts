import type { Problem } from '../problem.ts';
import { followersOf, type Node } from './node.ts';
import type { PrepTime } from './types.ts';

export const EARLIEST: readonly PrepTime[] = ['day-before', 'morning'];

const earlier = (one: PrepTime | undefined, other: PrepTime | undefined) =>
  EARLIEST.find((time) => time === one || time === other);

/**
 * Splits off what is done beforehand. Anything a prep step waits for is done beforehand too,
 * and no later. The steps must be in order.
 */
export function splitPrep(sorted: readonly Node[]) {
  const followers = followersOf(sorted);
  const times = new Map<string, PrepTime | undefined>();
  const errors: Problem[] = [];
  for (const node of sorted.toReversed()) {
    const waiting = (followers.get(node.id) ?? []).map(({ id }) => times.get(id));
    const needed = waiting.reduce(earlier, undefined);
    const time = earlier(node.prep, needed);
    times.set(node.id, time);
    const isPinned = node.dueMs !== undefined || node.startMs !== undefined;
    if (time !== undefined && (isPinned || (node.prep && time !== node.prep))) {
      errors.push({
        path: node.id,
        message: `is needed by a step done beforehand (${time}), but has a later time of its own`,
      });
    }
  }
  const prep = EARLIEST.flatMap((when) =>
    sorted.filter(({ id }) => times.get(id) === when).map((node) => ({ node, when })),
  );
  return { prep, timed: sorted.filter(({ id }) => times.get(id) === undefined), errors };
}
