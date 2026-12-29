/** Asking the assistant to change a saved recipe, for tests of what is suggested and of saving it. */
import { env } from 'cloudflare:workers';
import type { Proposal, Recipe } from '@cooking-assistant/core';
import { recipeIds } from '../../../tests/fixtures/index.ts';
import { runJob } from '../assistant/run.ts';
import type { CookedClient } from './cooked.ts';
import { scriptedModel, type ScriptedModel } from './model.ts';

export const { soup: SOUP, roast: ROAST, butter: BUTTER } = recipeIds;

export const change = (path: string, value: unknown, recipe = SOUP) => ({
  ...{ recipe, path, value },
  reason: 'As asked.',
});
export const fewer = change('ingredients/leeks/quantity', 2);
export const sooner = change('steps/simmer/minutes', 15);

export const ask = (model: ScriptedModel, recipe = SOUP) =>
  runJob(env, model, { job: 'change-recipe', text: 'Fewer leeks.', context: { recipe } }, 'sam');

/** The one answer, given twice: once more after it is refused. */
export const answering = (...changes: object[]) => scriptedModel({ changes }, { changes });

export async function suggested(changes: object[], recipe = SOUP): Promise<string[]> {
  const { proposals = [] } = await ask(answering(...changes), recipe);
  return proposals.map(({ id }) => id);
}

export const waitingOn = async (client: CookedClient, recipe = SOUP): Promise<Proposal[]> =>
  (await client.get<{ proposals: Proposal[] }>('GET', `/proposals?recipe=${recipe}`)).proposals;

export const savedIn = ({ github }: CookedClient, id = SOUP): Recipe =>
  github.json<Recipe>(`recipes/${id}.json`);

export async function commitTo({ github }: CookedClient, recipe: Recipe): Promise<void> {
  await github.commitElsewhere({ [`recipes/${recipe.id}.json`]: JSON.stringify(recipe) });
  await env.DB.prepare('DELETE FROM data_head').run();
}
