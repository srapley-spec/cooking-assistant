import { useMemo } from 'preact/hooks';
import type { WhichMeals } from '../api/shopping.ts';
import type { Option } from '../components/choices.tsx';
import type { LinkRowProps } from '../components/rows.tsx';
import type { Loaded } from '../loading/use-loaded.ts';
import { nameOf } from '../meal/name-of.ts';
import { ROUTES, withQuery } from '../routes.ts';
import { forMeals, toShoppingView, type ShoppingView } from '../shop/shop-view.ts';
import { useBuying, type Buying } from '../shop/use-buying.ts';
import { dayTitle } from './day-words.ts';
import type { OpenWeek, WeekPage } from './use-week-page.ts';
import { mealTags } from './week-view.ts';

export interface WeekShopping {
  buying: Buying;
  view: Loaded<ShoppingView>;
  /** The last day to shop for. */
  days: Option[];
  to: string | null;
  setTo: (day: string) => void;
  /** The meals this list is for, each leading to its own. */
  meals: LinkRowProps[];
  /** Set while the list is only for one meal. */
  onlyFor: string | null;
  showAll: () => void;
}

export interface Scope {
  to: string | null;
  setTo: (day: string | null) => void;
  /** One meal's plan id. */
  only: string | null;
  setOnly: (plan: string | null) => void;
}

export function useWeekShopping(
  { plans, catalogue, view: week }: OpenWeek,
  { to, setTo, only, setOnly }: Scope,
  { today, reload, mealChanges }: Pick<WeekPage, 'today' | 'reload' | 'mealChanges'>,
): WeekShopping {
  // A day whose meal has gone, or a meal that has, no longer says what to shop for.
  const lastDay = week.shopTo.find(({ id }) => id === to)?.id;
  const meal = plans.find(({ plan }) => plan.id === only)?.plan;
  const which: WhichMeals = meal ? { plan: meal.id } : { from: today, to: lastDay };
  const buying = useBuying(which, { onChanged: reload, changes: mealChanges });

  const { state } = buying;
  const view = useMemo((): Loaded<ShoppingView> => {
    if (state.kind !== 'ready') return state;
    const tags = mealTags(plans, catalogue, today);
    const value = toShoppingView(
      state.value,
      forMeals((plan) => tags[plan] ?? 'a meal'),
    );
    return { kind: 'ready', value };
  }, [state, plans, catalogue, today]);

  const listed = state.kind === 'ready' ? state.value.meals : [];
  return {
    buying,
    view,
    days: week.shopTo,
    to: lastDay ?? week.shopTo.at(-1)?.id ?? null,
    setTo,
    meals: listed.flatMap(({ plan: id, total, have, problems }) => {
      const plan = plans.find((saved) => saved.plan.id === id)?.plan;
      if (!plan) return [];
      return {
        href: withQuery(ROUTES.shop, { id }),
        title: nameOf(plan, catalogue),
        detail: `${dayTitle(plan.date, today)} · for ${plan.headCount}`,
        end: problems.length > 0 ? '! Needs a look' : `${have} of ${total} in the house`,
      };
    }),
    onlyFor: meal ? nameOf(meal, catalogue) : null,
    showAll: () => setOnly(null),
  };
}
