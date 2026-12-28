import type { Slot } from './bookings.ts';

/** The largest groups of more than `limit` things happening at one moment, each reported once. */
export function crowds<T extends Slot>(items: readonly T[], limit: number): T[][] {
  const lasting = items.filter(({ start, end }) => end > start);
  const groups = lasting
    .map(({ start }) => lasting.filter((other) => other.start <= start && start < other.end))
    .filter((group) => group.length > limit);
  return groups.filter(
    (group, index) =>
      !groups.some(
        (other, at) =>
          at !== index &&
          group.every((item) => other.includes(item)) &&
          (other.length > group.length || at < index),
      ),
  );
}

/** Every two things that overlap, in order. */
export function overlappingPairs<T extends Slot>(items: readonly T[]): [T, T][] {
  return items.flatMap((one, index) =>
    items
      .slice(index + 1)
      .filter((other) => one.start < other.end && other.start < one.end)
      .map((other): [T, T] => [one, other]),
  );
}
