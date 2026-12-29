import { formatShortDay } from './time.ts';

/** Which meal: "Sun 5 Jan · Example lunch", or as much of that as is known. */
export const formatMeal = ({ date, name }: { date: string | null; name: string }): string =>
  [date && formatShortDay(date), name].filter(Boolean).join(' · ');
