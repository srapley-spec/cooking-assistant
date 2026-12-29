const DAY_MS = 86_400_000;

/** The day, such as 2031-01-05, that many days from now. A minus number is in the past. */
export const dayFromNow = (days: number, now = Date.now()): string =>
  new Date(now + days * DAY_MS).toISOString().slice(0, 10);

/** The same thing with everything that was on one day moved to another. */
export const onDay = <T>(thing: T, from: string, to: string): T =>
  JSON.parse(JSON.stringify(thing).replaceAll(from, to)) as T;
