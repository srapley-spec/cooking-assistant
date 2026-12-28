/** Planned meals and what they need, as the Worker answers (docs/interfaces.md section 2). */
import type {
  Coming,
  CountedSavedPlan,
  Ingredient,
  Plan,
  PlanTimeline,
  SavedPlan,
} from '@cooking-assistant/core';
import type { ApiClient } from './client.ts';

type Asker = Pick<ApiClient, 'ask'>;
export type NewPlan = Omit<Plan, 'id'>;

export interface ShoppingItem extends Pick<
  Ingredient,
  'item' | 'quantity' | 'unit' | 'amount' | 'group' | 'status'
> {
  id: string;
  fromRecipes: string[];
  have: boolean;
}

export interface ShoppingList {
  items: ShoppingItem[];
}

const planPath = (id: string): string => `/plans/${encodeURIComponent(id)}`;

export const getPlan = (api: Asker, id: string): Promise<SavedPlan> => api.ask('GET', planPath(id));

export const createPlan = (api: Asker, plan: NewPlan): Promise<SavedPlan> =>
  api.ask('POST', '/plans', { plan });

export const savePlan = (api: Asker, { revision, plan }: Omit<SavedPlan, 'coming'>) =>
  api.ask<SavedPlan>('PUT', planPath(plan.id), { revision, plan });

export const saveComing = (api: Asker, id: string, change: { revision: number; coming: Coming }) =>
  api.ask<CountedSavedPlan>('PUT', `${planPath(id)}/coming`, change);

export const getTimeline = (api: Asker, id: string): Promise<PlanTimeline> =>
  api.ask('GET', `${planPath(id)}/timeline`);

export const getShopping = (api: Asker, id: string): Promise<ShoppingList> =>
  api.ask('GET', `${planPath(id)}/shopping`);

export const saveHave = (api: Asker, id: string, line: string, have: boolean) =>
  api.ask<unknown>('PUT', `${planPath(id)}/shopping/${encodeURIComponent(line)}`, { have });
