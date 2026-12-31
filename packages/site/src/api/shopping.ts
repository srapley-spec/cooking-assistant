/** One shopping list for several meals (docs/interfaces.md section 2). */
import type {
  CupboardFind,
  FrozenCheck,
  FrozenOffer,
  MealsShopping,
} from '@cooking-assistant/core';
import { withQuery } from '../routes.ts';
import type { ApiClient } from './client.ts';

type Asker = Pick<ApiClient, 'ask'>;

/** One meal, or every meal from one day to another. Both days are included. */
export type WhichMeals = { plan: string } | { from: string; to?: string | undefined };

export type LineMark = 'have' | 'undo-have' | 'not-in-cupboard';

/** One meal's part of a line. */
export interface PlanLine {
  plan: string;
  line: string;
}

export interface SentLine extends PlanLine {
  /** Null for what nobody measures. */
  quantity: number | null;
}

const linePath = (line: string): string => `/shopping/${encodeURIComponent(line)}`;

export const getShoppingFor = (api: Asker, which: WhichMeals): Promise<MealsShopping> =>
  api.ask('GET', withQuery('/shopping', { ...which }));

export const markLine = (api: Asker, line: string, plans: string[], mark: LineMark) =>
  api.ask<undefined>('PUT', linePath(line), { plans, mark });

/** Each thing the person was asked to check, for a request that says they did. */
const checkedFor = (checks: FrozenCheck[] | undefined) =>
  checks && { checked: checks.map(({ term }) => term) };

/** Gives spare food to these meals, as far as each still has some to buy. */
export const useSpareFor = (
  api: Asker,
  line: string,
  plans: string[],
  checks: FrozenCheck[] | undefined,
) => api.ask<undefined>('PUT', linePath(line), { plans, mark: 'use-spare', ...checkedFor(checks) });

/** Says that somebody looked in the cupboard, and it is there. */
export const useCupboardFor = (
  api: Asker,
  line: string,
  plans: string[],
  { checks }: CupboardFind,
) =>
  api.ask<undefined>('PUT', linePath(line), {
    plans,
    mark: 'use-cupboard',
    ...checkedFor(checks),
  });

/** Keeps something in the freezer for these meals, as far as each still has some to buy. */
export const useFrozenFor = (api: Asker, line: string, plans: string[], offer: FrozenOffer) => {
  const { thing, checks } = offer;
  return api.ask<undefined>('PUT', `${linePath(line)}/frozen`, {
    plans,
    thing,
    ...checkedFor(checks),
  });
};

export const recordSent = (api: Asker, lines: SentLine[]) =>
  api.ask<undefined>('POST', '/shopping/sent', { lines });

export const recordBought = (api: Asker, lines: PlanLine[]) =>
  api.ask<undefined>('POST', '/shopping/bought', { lines });

export const clearSpare = (api: Asker, line: string) =>
  api.ask<undefined>('DELETE', `/shopping/spare/${encodeURIComponent(line)}`);
