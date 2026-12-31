/** Prep that can be done ahead: chopping the day before, or mixing a marinade in the morning. */
import type { Node } from './node.ts';
import { EARLIEST, prepTimes } from './prep.ts';
import type { PrepTime } from './types.ts';

const later = (one: PrepTime, other: PrepTime): PrepTime =>
  EARLIEST.indexOf(one) > EARLIEST.indexOf(other) ? one : other;

/** When a step can go, if the plan wants it ahead. Not at all if it waits for something that stays. */
function earliestFor(
  { ahead, after }: Node,
  wanted: PrepTime,
  times: ReadonlyMap<string, PrepTime | undefined>,
): PrepTime | undefined {
  if (ahead === undefined) return undefined;
  let earliest = later(ahead, wanted);
  for (const id of after.filter((one) => times.has(one))) {
    const before = times.get(id);
    if (before === undefined) return undefined;
    earliest = later(earliest, before);
  }
  return earliest;
}

/**
 * Puts what can be done ahead as early as the plan wants, and no earlier than each step allows. A
 * step that waits for something staying with the cooking stays with it, and one that has to be early
 * anyway, for a step that cannot wait, keeps the time that gives it. The steps must be in order.
 */
export function getAhead(sorted: readonly Node[], wanted: PrepTime | undefined): Node[] {
  if (wanted === undefined) return [...sorted];
  const times = new Map(prepTimes(sorted));
  return sorted.map((node) => {
    if (times.get(node.id) !== undefined) return node;
    const prep = earliestFor(node, wanted, times);
    times.set(node.id, prep);
    return prep ? { ...node, prep } : node;
  });
}

/** When any of it could be done ahead, the day before first. Empty when none of it can. */
export function aheadTimes(sorted: readonly Node[]): PrepTime[] {
  const early = getAhead(sorted, 'day-before').filter(({ prep }, at) => prep !== sorted[at]?.prep);
  if (early.length === 0) return [];
  return early.some(({ prep }) => prep === 'day-before') ? [...EARLIEST] : ['morning'];
}
