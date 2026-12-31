/** The two private lists: the people, and what the kitchen has. */
import type {
  Household,
  Kitchen,
  Measured,
  MeasuredList,
  SavedHousehold,
  SavedKitchen,
} from '@cooking-assistant/core';
import type { Revised } from '../loading/edit-queue.ts';
import type { ApiClient } from './client.ts';

type Asker = Pick<ApiClient, 'ask'>;

/** A list kept whole: read, changed, and saved against the version it was read at. */
export interface PrivateList<T> {
  read: (api: Asker) => Promise<Revised<T>>;
  write: (api: Asker, change: Revised<T>) => Promise<Revised<T>>;
}

const PEOPLE = '/private/people';
const KITCHEN = '/private/kitchen';
const NO_PEOPLE: Household = { v: 1, people: [], groups: [], preferences: [], needs: [] };
const NO_KITCHEN: Kitchen = { v: 1, probes: 0, equipment: [] };

const household = ({ revision, household }: SavedHousehold): Revised<Household> => ({
  revision,
  value: household ?? NO_PEOPLE,
});
const kitchen = ({ revision, kitchen }: SavedKitchen): Revised<Kitchen> => ({
  revision,
  value: kitchen ?? NO_KITCHEN,
});

export const peopleList: PrivateList<Household> = {
  read: async (api) => household(await api.ask('GET', PEOPLE)),
  write: async (api, { revision, value }) =>
    household(await api.ask('PUT', PEOPLE, { revision, household: value })),
};

/** What the equipment did at earlier meals. Worked out by the Worker, so there is nothing to save. */
export async function getMeasured(api: Asker): Promise<Measured[]> {
  const { measured } = await api.ask<MeasuredList>('GET', `${KITCHEN}/measured`);
  return measured;
}

export const kitchenList: PrivateList<Kitchen> = {
  read: async (api) => kitchen(await api.ask('GET', KITCHEN)),
  write: async (api, { revision, value }) =>
    kitchen(await api.ask('PUT', KITCHEN, { revision, kitchen: value })),
};
