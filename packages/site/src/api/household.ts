/** The two private lists: the people, and what the kitchen has. */
import type {
  Household,
  Kitchen,
  Revision,
  SavedHousehold,
  SavedKitchen,
} from '@cooking-assistant/core';
import type { ApiClient } from './client.ts';

type Asker = Pick<ApiClient, 'ask'>;

const PEOPLE = '/private/people';
const KITCHEN = '/private/kitchen';

export const getHousehold = (api: Asker): Promise<SavedHousehold> => api.ask('GET', PEOPLE);

export const saveHousehold = (
  api: Asker,
  change: { revision: Revision; household: Household },
): Promise<SavedHousehold> => api.ask('PUT', PEOPLE, change);

export const getKitchen = (api: Asker): Promise<SavedKitchen> => api.ask('GET', KITCHEN);

export const saveKitchen = (
  api: Asker,
  change: { revision: Revision; kitchen: Kitchen },
): Promise<SavedKitchen> => api.ask('PUT', KITCHEN, change);
