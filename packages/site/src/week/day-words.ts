/** What a day is called on the Week screen. Every one takes a calendar day, `2031-01-05`. */
import {
  daysBetween,
  formatDayAndMonth,
  formatWeekday,
  formatWeekdayInFull,
} from '../format/time.ts';
import { formatDate } from '../library/library-text.ts';

const DAYS_IN_WEEK = 7;

/** Within a week the name of the day is enough. Later, it would be the wrong one. */
const isNear = (date: string, today: string): boolean => {
  const days = daysBetween(today, date);
  return days >= 0 && days < DAYS_IN_WEEK;
};

/** "Today · Tuesday 29 December". */
export const dayTitle = (date: string, today: string): string =>
  date === today ? `Today · ${formatDate(date)}` : formatDate(date);

/** "Sat 2 Jan", for a chip. */
export const dayChip = (date: string, today: string): string =>
  date === today ? 'Today' : `${formatWeekday(date)} ${formatDayAndMonth(date)}`;

/** "Sat", or "25 Jan" when that is more than a week away. */
export const dayTag = (date: string, today: string): string =>
  isNear(date, today) ? formatWeekday(date) : formatDayAndMonth(date);

/** "today", "Saturday" or "Monday 25 January", in the middle of a sentence. */
export function dayInWords(date: string, today: string): string {
  if (date === today) return 'today';
  return isNear(date, today) ? formatWeekdayInFull(date) : formatDate(date);
}
