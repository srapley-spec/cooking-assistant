/** Requests that change a saved recipe. */
import type { Filing } from '@cooking-assistant/core';
import { COMMIT_LIMIT_MS } from './assistant.ts';
import type { ApiClient } from './client.ts';

/** Files a saved recipe elsewhere. Only where it is filed is sent: the rest may be out of date here. */
export const fileRecipe = (api: Pick<ApiClient, 'ask'>, id: string, filing: Filing) =>
  api.ask<unknown>('PUT', `/recipes/${encodeURIComponent(id)}/filing`, filing, COMMIT_LIMIT_MS);

/** Takes "Not cooked yet" off a recipe and everything in it. */
export const markCooked = (api: Pick<ApiClient, 'ask'>, id: string) =>
  api.ask<undefined>(
    'POST',
    `/recipes/${encodeURIComponent(id)}/cooked`,
    undefined,
    COMMIT_LIMIT_MS,
  );
