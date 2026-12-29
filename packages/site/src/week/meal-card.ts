/** One planned meal as the Week screen shows it. */
import type { BuyingProgress, ListedPlan, MealShopped, Plan } from '@cooking-assistant/core';
import type { Catalogue } from '../catalogue/catalogue.ts';
import type { MealStep } from '../components/meal-steps.tsx';
import { formatServing } from '../format/time.ts';
import { count, inWords } from '../format/words.ts';
import { mealSteps } from '../meal/meal-steps.ts';
import { nameOf } from '../meal/name-of.ts';
import { ROUTES, withQuery } from '../routes.ts';

export interface MealCard {
  id: string;
  name: string;
  date: string;
  /** "Menu · 2 courses · eat at 14:00 · for 6". */
  about: string;
  steps: MealStep[];
  /** Why it no longer works, or null when it does. */
  broken: string | null;
  /** How much of its food is dealt with. Null when there is nothing to buy for it any more. */
  food: { inHouse: string; rest: string } | null;
  shopHref: string;
  /** What removing it leaves on the list that was sent, in a sentence. */
  stillOnList: string;
  /** A meal that is being cooked, or has been, stays where it is. */
  canChange: boolean;
}

function kindOf({ menu, courses }: Plan): string {
  if (menu !== undefined) return `Menu · ${count(courses.length, 'course')}`;
  return count(courses.flatMap(({ dishes }) => dishes).length, 'dish', 'dishes');
}

function aboutMeal(plan: Plan): string {
  const times = plan.courses.map(({ serveAt }) => formatServing(serveAt, plan.date));
  const when = `eat at ${inWords([...new Set(times)])}`;
  return [kindOf(plan), when, `for ${plan.headCount}`].join(' · ');
}

function foodOf({ total, sent, have }: BuyingProgress): MealCard['food'] {
  if (total === 0) return null;
  const toBuy = total - sent - have;
  const rest = [
    toBuy > 0 && `${toBuy} still to buy.`,
    sent > 0 && `${sent} on the Reminders list.`,
  ].filter(Boolean);
  return {
    inHouse: `${have} of ${total} in the house`,
    rest: rest.length === 0 ? 'Nothing left to buy.' : rest.join(' '),
  };
}

function leftOnList(sent: number): string {
  if (sent === 0) return 'Nothing for it is waiting on the Reminders list.';
  return `Still on the Reminders list for it: ${count(sent, 'thing')}. Take those off yourself.`;
}

export function toMealCard(
  { plan, cook }: ListedPlan,
  shopped: MealShopped | undefined,
  catalogue: Catalogue,
): MealCard {
  const { id, menu, date } = plan;
  const problems = shopped?.problems ?? [];
  const isBroken = problems.length > 0;
  return {
    id,
    name: nameOf(plan, catalogue),
    date,
    about: aboutMeal(plan),
    steps: mealSteps({
      current: null,
      ...{ menu, plan: id, cook, isBroken },
      shopping: isBroken ? undefined : shopped,
    }),
    broken: isBroken
      ? `It no longer works with its recipes, so its food is not on the list: ${problems.map(({ message }) => message).join('. ')}`
      : null,
    food: shopped && !isBroken ? foodOf(shopped) : null,
    shopHref: withQuery(ROUTES.shop, { id }),
    stillOnList: leftOnList(shopped?.sent ?? 0),
    canChange: cook === null || cook.state === 'prep',
  };
}
