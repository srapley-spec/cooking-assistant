/** The days of the week and what is cooked on each. */
import type { ListedPlan, MealShopped, Plan } from '@cooking-assistant/core';
import type { Catalogue } from '../catalogue/catalogue.ts';
import { addDays } from '../format/time.ts';
import { nameOf } from '../meal/name-of.ts';
import { dayChip, dayInWords, dayTag, dayTitle } from './day-words.ts';
import { toMealCard, type MealCard } from './meal-card.ts';

export interface WeekDay {
  date: string;
  title: string;
  /** In the middle of a sentence: "today", "Saturday". */
  inWords: string;
  meals: MealCard[];
}

export interface DayChoice {
  id: string;
  label: string;
}

export interface WeekView {
  /** Every day shown, whether or not anything is planned. */
  days: WeekDay[];
  /** Days after those that have a meal. */
  later: WeekDay[];
  /** Where a meal can be moved to. */
  moveTo: DayChoice[];
  /** The days with a meal, to shop up to. */
  shopTo: DayChoice[];
}

const firstServed = ({ courses }: Plan): number =>
  Math.min(...courses.map(({ serveAt }) => Date.parse(serveAt)));

/** Meals still to come, and today's whether or not they are over, in the order they are eaten. */
export const upcoming = (plans: readonly ListedPlan[], today: string): ListedPlan[] =>
  plans
    .filter(({ plan }) => plan.date >= today)
    .sort(
      (a, b) => a.plan.date.localeCompare(b.plan.date) || firstServed(a.plan) - firstServed(b.plan),
    );

/** "Sat lunch": which meal, in as few words as say it. */
export function mealTags(
  plans: readonly ListedPlan[],
  catalogue: Catalogue,
  today: string,
): Record<string, string> {
  return Object.fromEntries(
    plans.map(({ plan }) => [plan.id, `${dayTag(plan.date, today)} ${nameOf(plan, catalogue)}`]),
  );
}

export function toWeekView(
  { plans, shopped, catalogue }: Omit<WeekData, 'left'>,
  { today, daysShown }: { today: string; daysShown: number },
): WeekView {
  const shopping = new Map(shopped.map((meal) => [meal.plan, meal]));
  const ahead = upcoming(plans, today);
  const toDay = (date: string): WeekDay => ({
    date,
    title: dayTitle(date, today),
    inWords: dayInWords(date, today),
    meals: ahead
      .filter(({ plan }) => plan.date === date)
      .map((saved) => toMealCard(saved, shopping.get(saved.plan.id), catalogue)),
  });
  const dates = Array.from({ length: daysShown }, (_, index) => addDays(today, index));
  const withMeals = [...new Set(ahead.map(({ plan }) => plan.date))];
  const choice = (id: string): DayChoice => ({ id, label: dayChip(id, today) });
  return {
    days: dates.map(toDay),
    later: withMeals.filter((date) => !dates.includes(date)).map(toDay),
    moveTo: dates.map(choice),
    shopTo: withMeals.map(choice),
  };
}

export interface WeekData {
  plans: ListedPlan[];
  shopped: MealShopped[];
  /** What is left to do about the shopping for all of them, in words. */
  left: string | null;
  catalogue: Catalogue;
}
