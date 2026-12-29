/** Planned meals and what they need, as the Worker answers (docs/interfaces.md section 2). */
import type {
  Coming,
  CountedSavedPlan,
  Mark,
  Marks,
  Plan,
  PlanShopping,
  PlanTimeline,
  SavedPlan,
} from '@cooking-assistant/core';
import type { ApiClient } from './client.ts';

type Asker = Pick<ApiClient, 'ask'>;
export type NewPlan = Omit<Plan, 'id'>;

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
  api.ask<CountedSavedPlan>('PUT', `${planPath(id)}/coming`, change);

export const getTimeline = (api: Asker, id: string): Promise<PlanTimeline> =>
  api.ask('GET', `${planPath(id)}/timeline`);

/** Says an early step is done or skipped. Timed steps are marked in the cook. */
export const markEarlyStep = (api: Asker, id: string, step: string, mark: Mark | 'undo') =>
  api.ask<{ marks: Marks }>('POST', `${planPath(id)}/steps/${encodeURIComponent(step)}`, { mark });

/** Starts the timers of steps that are done together before the day. */
export const startPrep = (api: Asker, { id, kitchen }: Plan, block: string) =>
  api.ask<{ cook: string }>('POST', `${planPath(id)}/prep/${encodeURIComponent(block)}`, {
    mode: kitchen,
  });

export const getShopping = (api: Asker, id: string): Promise<PlanShopping> =>
  api.ask('GET', `${planPath(id)}/shopping`);

export const saveHave = (api: Asker, id: string, line: string, have: boolean) =>
  api.ask<undefined>('PUT', `${planPath(id)}/shopping/${encodeURIComponent(line)}`, { have });
