/** Requests that change a saved recipe. */
import type { Declaration, Filing } from '@cooking-assistant/core';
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

/** Puts it back on these: the recipe, and any of its parts that lost it at the same time. */
export const markNotCooked = (api: Pick<ApiClient, 'ask'>, id: string, recipes: string[]) =>
  api.ask<undefined>(
    'POST',
    `/recipes/${encodeURIComponent(id)}/not-cooked`,
    { recipes },
    COMMIT_LIMIT_MS,
  );

/** Puts one entry on a list of what a saved recipe contains or suits, or takes it off. Answers the list. */
export async function declareRecipe(
  api: Pick<ApiClient, 'ask'>,
  id: string,
  declared: Declaration,
): Promise<string[]> {
  const path = `/recipes/${encodeURIComponent(id)}/declared`;
  const saved = await api.ask<{ entries: string[] }>('PUT', path, declared, COMMIT_LIMIT_MS);
  return saved.entries;
}
