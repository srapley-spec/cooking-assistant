/** What one change did to the times of a cook, and how to take it off again. Pure. */
import type { LiveRecord, Moved } from './record.ts';
import { isAfter, later } from './time.ts';

type Timed = Pick<LiveRecord, 'steps' | 'courses' | 'shiftMinutes'>;

const distance = (from: string, to: string) => Date.parse(to) - Date.parse(from);

export function movesBetween(before: Timed, after: Timed): Moved {
  const now = new Map(after.steps.map((step) => [step.id, step]));
  const steps = before.steps.flatMap(({ id, start, end }) => {
    const step = now.get(id);
    const by = step && { start: distance(start, step.start), end: distance(end, step.end) };
    return by && (by.start !== 0 || by.end !== 0) ? [[id, by] as const] : [];
  });
  return {
    steps: Object.fromEntries(steps),
    courses: before.courses.map(({ serveAt }, index) =>
      distance(serveAt, after.courses[index]?.serveAt ?? serveAt),
    ),
    minutes: after.shiftMinutes - before.shiftMinutes,
  };
}

/** Two changes taken as one. */
export function bothMoves(first: Moved | undefined, second: Moved | undefined): Moved | undefined {
  if (!first || !second) return first ?? second;
  const steps = { ...first.steps };
  for (const [id, { start, end }] of Object.entries(second.steps)) {
    const so = steps[id] ?? { start: 0, end: 0 };
    steps[id] = { start: so.start + start, end: so.end + end };
  }
  return {
    steps,
    courses: first.courses.map((by, index) => by + (second.courses[index] ?? 0)),
    minutes: first.minutes + second.minutes,
  };
}

/**
 * Takes a move off again, whatever else has moved things since. A step that has been marked stays
 * where it is. So does anything made later that has begun since, because it really began then.
 * Anything made earlier goes back even if its new time has come, because that time was the mistake.
 */
export function moveBack(
  record: LiveRecord,
  { steps, courses, minutes }: Moved,
  { at, now }: { at: string; now: string },
): LiveRecord {
  const hasBegun = (time: string, by: number) => by > 0 && isAfter(time, at) && !isAfter(time, now);
  return {
    ...record,
    shiftMinutes: record.shiftMinutes - minutes,
    steps: record.steps.map((step) => {
      const by = steps[step.id];
      if (!by || record.marks[step.id]) return step;
      if (hasBegun(step.start, by.start) || hasBegun(step.end, by.end)) return step;
      return { ...step, start: later(step.start, -by.start), end: later(step.end, -by.end) };
    }),
    courses: record.courses.map((course, index) => {
      const by = courses[index] ?? 0;
      return by === 0 || hasBegun(course.serveAt, by)
        ? course
        : { ...course, serveAt: later(course.serveAt, -by) };
    }),
  };
}
