import type { MealPlace } from '@cooking-assistant/core';
import type { ApiClient } from './client.ts';

type Asker = Pick<ApiClient, 'ask'>;

/** Which meal a plan or a cook belongs to. */
export const mealOfPlan = (api: Asker, id: string): Promise<MealPlace> =>
  api.ask('GET', `/plans/${encodeURIComponent(id)}/meal`);

export const mealOfCook = (api: Asker, id: string): Promise<MealPlace> =>
  api.ask('GET', `/cooks/${encodeURIComponent(id)}/meal`);
