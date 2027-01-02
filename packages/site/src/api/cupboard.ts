/** Requests about what is in the cupboard. Each answers with all of it, as it is now. */
import type {
  CupboardExit,
  CupboardItem,
  KeptCupboard,
  StoredCupboardItem,
} from '@cooking-assistant/core';
import type { ApiClient } from './client.ts';

type Asker = Pick<ApiClient, 'ask'>;

const CUPBOARD = '/private/cupboard';
const at = (id: string): string => `${CUPBOARD}/${encodeURIComponent(id)}`;

export const getCupboard = (api: Asker): Promise<KeptCupboard> => api.ask('GET', CUPBOARD);

/** Sending the same id again changes nothing, so it is safe to try again. */
export const addToCupboard = (api: Asker, id: string, thing: CupboardItem): Promise<KeptCupboard> =>
  api.ask('POST', CUPBOARD, { id, thing });

/** Also puts back something that had gone. */
export const changeInCupboard = (
  api: Asker,
  { id, revision }: Pick<StoredCupboardItem, 'id' | 'revision'>,
  thing: CupboardItem,
): Promise<KeptCupboard> => api.ask('PUT', at(id), { revision, thing });

/** `null` puts it back as it was. */
export const setCupboardGone = (
  api: Asker,
  id: string,
  gone: CupboardExit | null,
): Promise<KeptCupboard> => api.ask('PUT', `${at(id)}/gone`, { gone });
