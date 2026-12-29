/** Requests about what is in the freezer. */
import type {
  FreezerContents,
  FreezerExit,
  FrozenThing,
  StoredFrozenThing,
} from '@cooking-assistant/core';
import type { ApiClient } from './client.ts';

type Asker = Pick<ApiClient, 'ask'>;

const FREEZER = '/private/freezer';
const at = (id: string): string => `${FREEZER}/${encodeURIComponent(id)}`;

export type NewFrozenThing = FrozenThing & { id: string };

export async function getFreezer(api: Asker): Promise<StoredFrozenThing[]> {
  return (await api.ask<FreezerContents>('GET', FREEZER)).things;
}

/** Sending the same ids again changes nothing, so it is safe to try again. */
export const addToFreezer = (api: Asker, things: NewFrozenThing[]) =>
  api.ask<FreezerContents>('POST', FREEZER, { things });

export const changeFrozen = (
  api: Asker,
  { id, revision, thing }: { id: string; revision: number; thing: FrozenThing },
): Promise<StoredFrozenThing> => api.ask('PUT', at(id), { revision, thing });

/** `null` puts it back. */
export const setGone = (api: Asker, id: string, gone: FreezerExit | null): Promise<void> =>
  api.ask('PUT', `${at(id)}/gone`, { gone });
