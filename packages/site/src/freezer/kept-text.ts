/** What is said about something in the freezer that meals are keeping. */
import type { FrozenFor, StoredFrozenThing } from '@cooking-assistant/core';
import type { LinkRowProps } from '../components/rows.tsx';
import type { Flag } from '../components/status-flag.tsx';
import { formatQuantity } from '../format/quantity.ts';
import { count, inWords } from '../format/words.ts';
import { ROUTES } from '../routes.ts';
import { dayInWords } from '../week/day-words.ts';

type Kept = Pick<StoredFrozenThing, 'keptFor'>;

const mealText = ({ name }: FrozenFor): string => name || 'a meal';

const amountOf = ({ quantity, unit }: FrozenFor): string =>
  quantity === null ? 'all of it' : formatQuantity({ quantity, unit: unit ?? undefined });

/** One for a meal, however many lines of its shopping keep some. */
const mealsOf = ({ keptFor = [] }: Kept): FrozenFor[] => [
  ...new Map(keptFor.map((one) => [one.plan, one])).values(),
];

export function keptFlags(thing: Kept, today: string): Flag[] {
  const [only, ...others] = mealsOf(thing);
  if (!only) return [];
  const what =
    others.length > 0 ? count(others.length + 1, 'meal') : `a meal ${onDay(only.date, today)}`;
  return [{ tone: 'done', text: `Kept for ${what}` }];
}

function onDay(date: string, today: string): string {
  const day = dayInWords(date, today);
  return date === today ? day : `on ${day}`;
}

/** One row for a meal, with what it keeps for each line of its shopping. */
export const keptRows = (thing: Kept, today: string): LinkRowProps[] =>
  mealsOf(thing).map((meal) => ({
    href: ROUTES.week,
    title: `${meal.name || 'A meal'}, ${dayInWords(meal.date, today)}`,
    detail: `Keeping ${inWords((thing.keptFor ?? []).filter(({ plan }) => plan === meal.plan).map(amountOf))}`,
  }));

const GONE = { used: 'used up', 'thrown-away': 'thrown away' } as const;

/** What was done, and what it does to the meals that were keeping it. */
export function goneText(thing: StoredFrozenThing, how: keyof typeof GONE): string {
  const said = `${thing.name} ${GONE[how]} and taken off the list.`;
  const meals = inWords(mealsOf(thing).map(mealText));
  if (meals === '') return said;
  return how === 'used'
    ? `${said} It still counts as in the house for ${meals}.`
    : `${said} It is back on the shopping list for ${meals}.`;
}
