import { formatMinutes } from './measures.ts';
import { count } from './words.ts';

const MINUTE = 60_000;
const MINUTES_IN_HOUR = 60;
const MINUTES_IN_DAY = 24 * MINUTES_IN_HOUR;
const CLOCK = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

/** The time on the wall where this device is. */
export const formatClock = (at: string | number): string => CLOCK.format(new Date(at));

/** Beyond this, a count of minutes means nothing to anybody. */
const LONGEST_IN_MINUTES = 90;

/** "In 10 minutes", "In 2 hr 5 min", "Now", "3 minutes ago". */
export function formatAway(at: string, now: number): string {
  const minutes = Math.round((Date.parse(at) - now) / MINUTE);
  if (minutes === 0) return 'Now';
  const size = Math.abs(minutes);
  const words = size > LONGEST_IN_MINUTES ? formatMinutes(size) : count(size, 'minute', 'minutes');
  return minutes > 0 ? `In ${words}` : `${words} ago`;
}

const two = (n: number): string => String(n).padStart(2, '0');

/** The calendar day here, as a date box holds it: `2031-01-05`. */
export function dateOf(at: string | number): string {
  const day = new Date(at);
  return [day.getFullYear(), two(day.getMonth() + 1), two(day.getDate())].join('-');
}

/** The time here, as a time box holds it: `18:30`. */
export function timeOf(at: string | number): string {
  const time = new Date(at);
  return `${two(time.getHours())}:${two(time.getMinutes())}`;
}

/** Written with this device's offset, so that whoever reads it knows which half past six. */
function withOffset(at: Date): string {
  const offset = -at.getTimezoneOffset();
  const size = Math.abs(offset);
  const sign = offset < 0 ? '-' : '+';
  const zone = `${sign}${two(Math.floor(size / MINUTES_IN_HOUR))}:${two(size % MINUTES_IN_HOUR)}`;
  return `${dateOf(at.getTime())}T${timeOf(at.getTime())}:${two(at.getSeconds())}${zone}`;
}

/** Midday, because a day is an hour longer or shorter when the clocks change. */
const midday = (date: string): number => Date.parse(`${date}T12:00`);

export const addDays = (date: string, days: number): string =>
  dateOf(midday(date) + days * MINUTES_IN_DAY * MINUTE);

export const daysBetween = (from: string, to: string): number =>
  Math.round((midday(to) - midday(from)) / (MINUTES_IN_DAY * MINUTE));

/** A day and a clock time here, as one moment. */
export const zonedTime = (date: string, time: string): string =>
  withOffset(new Date(`${date}T${time}`));

export const addDeviceMinutes = (at: string, minutes: number): string =>
  withOffset(new Date(Date.parse(at) + minutes * MINUTE));

const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

/** "Sunday 5 January". */
export const formatDay = (at: string | number): string => DAY.format(new Date(at));

const SHORT_DAY = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});

/** "Sun 5 Jan", for a calendar day. */
export const formatShortDay = (date: string): string => SHORT_DAY.format(midday(date));

/** "00:15 on Monday 6 January" when that is not the meal's own day, and otherwise only the time. */
export const formatServing = (at: string, date: string): string =>
  dateOf(at) === date ? formatClock(at) : `${formatClock(at)} on ${formatDay(at)}`;

const shortly = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', options);
const WEEKDAY = shortly({ weekday: 'short' });
const WEEKDAY_IN_FULL = shortly({ weekday: 'long' });
const DAY_AND_MONTH = shortly({ day: 'numeric', month: 'short' });

/** These take a calendar day, `2031-01-05`. "Sun". */
export const formatWeekday = (date: string): string => WEEKDAY.format(midday(date));

/** "Sunday". */
export const formatWeekdayInFull = (date: string): string => WEEKDAY_IN_FULL.format(midday(date));

/** "5 Jan". */
export const formatDayAndMonth = (date: string): string => DAY_AND_MONTH.format(midday(date));

const PARTS = { day: 'numeric', month: 'short', year: 'numeric' } as const;
const { year } = PARTS;

/** "2031", "Jan 2031" or "5 Jan 2031", from as much of `2031-01-05` as is known. */
export function formatPartialDate(date: string): string {
  const [, month, day] = date.split('-');
  const known = day ? PARTS : month ? { month: PARTS.month, year } : { year };
  return shortly(known).format(midday(`${date}-01-01`.slice(0, 'YYYY-MM-DD'.length)));
}
