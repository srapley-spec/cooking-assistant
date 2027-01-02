/** The date printed on a lid: a year, a month or a day, as far as it can be read. */
import { formatPartialDate } from '../format/time.ts';

export const lidDateText = (date: string): string => `Date on the lid: ${formatPartialDate(date)}`;
export const pastLidDateText = (date: string): string => `${lidDateText(date)}, now past`;

/** `2030-11-04` as somebody types it: 04/11/2030. */
export const writeLidDate = (date: string | undefined): string =>
  date?.split('-').reverse().join('/') ?? '';

const CENTURY = '20';
const TYPED = /^(?:(?:(\d{1,2})[/. -])?(\d{1,2})[/. -])?(\d{4}|\d{2})$/;

/** "2030", "11/30", "11/2030" or "4/11/2030". Null when it is none of these, or no real day. */
export function parseLidDate(typed: string): string | null {
  const [, day, month, year] = TYPED.exec(typed.trim()) ?? [];
  if (year === undefined || (year.length === 2 && month === undefined)) return null;
  const parts = [year.length === 2 ? `${CENTURY}${year}` : year, month, day];
  const date = parts
    .filter((part) => part !== undefined)
    .map((part) => part.padStart(2, '0'))
    .join('-');
  const whole = `${date}-01-01`.slice(0, 'YYYY-MM-DD'.length);
  const real = new Date(`${whole}T00:00Z`);
  // A day too many, such as 31 November, would be carried into the next month.
  const isReal = !Number.isNaN(real.getTime()) && real.toISOString().startsWith(whole);
  return isReal ? date : null;
}
