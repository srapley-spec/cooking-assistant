const DAY_MS = 86_400_000;

/** The day, such as 2031-01-05, that many days from now. A minus number is in the past. */
export const dayFromNow = (days: number, now = Date.now()): string =>
  new Date(now + days * DAY_MS).toISOString().slice(0, 10);

/** The same thing with everything that was on one day moved to another. */
export const onDay = <T>(thing: T, from: string, to: string): T =>
  JSON.parse(JSON.stringify(thing).replaceAll(from, to)) as T;

const MINUTE_MS = 60_000;

const moment = (at: number): string => new Date(at).toISOString().replace('.000Z', '+00:00');

interface Eaten {
  date: string;
  courses: { serveAt: string }[];
}

/** The same meal with its last course that many minutes from now, and the others as far before. */
export function eatenIn<T extends Eaten>(meal: T, minutes: number, now = Date.now()): T {
  const times = meal.courses.map(({ serveAt }) => Date.parse(serveAt));
  const last = Math.floor(now / MINUTE_MS + minutes) * MINUTE_MS;
  const courses = meal.courses.map((course, index) => ({
    ...course,
    serveAt: moment((times[index] ?? 0) + last - Math.max(...times)),
  }));
  return { ...meal, date: courses[0]?.serveAt.slice(0, 10) ?? meal.date, courses };
}
