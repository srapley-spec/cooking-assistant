/** Planned meals and what they need, as the Worker answers (docs/interfaces.md section 2). */
import type { Clash, Ingredient, Plan, Timeline } from '@cooking-assistant/core';
import type { ApiClient } from './client.ts';

type Asker = Pick<ApiClient, 'ask'>;
export type NewPlan = Omit<Plan, 'id'>;

export interface Coming {
  /** People and groups from the household. */
  ids: string[];
  /** Anyone else, who has no preferences recorded. */
  others: number;
}

/** The revision goes back with a change, so two phones cannot overwrite each other. */
export interface SavedPlan {
  revision: number;
  plan: Plan;
  coming: Coming;
}

/** Someone whose preference is not known. They are counted under the first option. */
export interface Undecided {
  recipeId: string;
  choiceId: string;
  headCount: number;
  reason: string;
}

/** An allergy or diet that something in this meal touches. */
export interface NeedNotice {
  needId: string;
  message: string;
}

export interface PlanTimeline {
  timeline: Timeline;
  clashes: Clash[];
  needs: NeedNotice[];
  equipmentLabels: Record<string, string>;
  /** `generic` when cooking away, or when no kitchen list has been saved. */
  kitchen: 'home' | 'generic';
}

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

export async function getPlans(api: Asker): Promise<SavedPlan[]> {
  const { plans } = await api.ask<{ plans: SavedPlan[] }>('GET', '/plans');
  return plans;
}

export const getPlan = (api: Asker, id: string): Promise<SavedPlan> => api.ask('GET', planPath(id));

export const createPlan = (api: Asker, plan: NewPlan): Promise<SavedPlan> =>
  api.ask('POST', '/plans', { plan });

export const savePlan = (api: Asker, { revision, plan }: Omit<SavedPlan, 'coming'>) =>
  api.ask<SavedPlan>('PUT', planPath(plan.id), { revision, plan });

export const saveComing = (api: Asker, id: string, change: { revision: number; coming: Coming }) =>
  api.ask<SavedPlan & { undecided: Undecided[] }>('PUT', `${planPath(id)}/coming`, change);

export const getTimeline = (api: Asker, id: string): Promise<PlanTimeline> =>
  api.ask('GET', `${planPath(id)}/timeline`);

export const getShopping = (api: Asker, id: string): Promise<ShoppingList> =>
  api.ask('GET', `${planPath(id)}/shopping`);

export const saveHave = (api: Asker, id: string, line: string, have: boolean) =>
  api.ask<unknown>('PUT', `${planPath(id)}/shopping/${encodeURIComponent(line)}`, { have });
