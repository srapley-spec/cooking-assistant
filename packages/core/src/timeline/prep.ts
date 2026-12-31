import type { Problem } from '../problem.ts';
import { followersOf, type Node } from './node.ts';
import type { PrepTime } from './types.ts';

export const EARLIEST: readonly PrepTime[] = ['day-before', 'morning'];

const earlier = (one: PrepTime | undefined, other: PrepTime | undefined) =>
  EARLIEST.find((time) => time === one || time === other);

type PrepTimes = ReadonlyMap<string, PrepTime | undefined>;

/**
 * When each step is done beforehand, if it is. Anything a prep step waits for is done beforehand
 * too, and no later. The steps must be in order.
 */
export function prepTimes(sorted: readonly Node[]): PrepTimes {
  const followers = followersOf(sorted);
  const times = new Map<string, PrepTime | undefined>();
  for (const node of sorted.toReversed()) {
    const waiting = (followers.get(node.id) ?? []).map(({ id }) => times.get(id));
    times.set(node.id, waiting.reduce(earlier, node.prep));
  }
  return times;
}

/** Splits off what is done beforehand. The steps must be in order. */
export function splitPrep(sorted: readonly Node[]) {
  const times = prepTimes(sorted);
  const errors = sorted.toReversed().flatMap((node): Problem[] => {
    const time = times.get(node.id);
    const isPinned = node.dueMs !== undefined || node.startMs !== undefined;
    if (time === undefined || !(isPinned || (node.prep && time !== node.prep))) return [];
    const message = `is needed by a step done beforehand (${time}), but has a later time of its own`;
    return [{ path: node.id, message }];
  });
  const prep = EARLIEST.flatMap((when) =>
    sorted.filter(({ id }) => times.get(id) === when).map((node) => ({ node, when })),
  );
  return { prep, timed: sorted.filter(({ id }) => times.get(id) === undefined), errors };
}
