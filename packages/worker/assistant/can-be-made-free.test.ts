/** The footnote that says how a recipe can be made gluten-free: suggested, checked, then saved. */
import { env } from 'cloudflare:workers';
import type { Recipe } from '@cooking-assistant/core';
import { beforeEach, expect, test, vi } from 'vitest';
import { getDraft } from '../store/drafts.ts';
import { answering, ask, change, commitTo, savedIn, suggested } from '../test/changing.ts';
import { cooking, type CookedClient } from '../test/cooked.ts';
import { scriptedModel } from '../test/model.ts';
import { runJob } from './run.ts';

let client: CookedClient;
beforeEach(async () => {
  client = await cooking();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

const withFlour = (recipe: Recipe): Recipe => ({
  ...recipe,
  ingredients: [...recipe.ingredients, { id: 'flour', item: 'plain flour' }],
});
const ways = (use: string) => [{ allergen: 'gluten', swaps: [{ ingredient: 'flour', use }] }];

test('it is suggested as it will read, and saved only when a person says so', async () => {
  await commitTo(client, withFlour(savedIn(client)));
  const { proposals = [] } = await ask(answering(change('canBeMadeFree', ways('cornflour'))));
  expect(proposals).toMatchObject([
    {
      title: 'Example soup: how it can be made free of an allergen',
      before: '',
      after: 'To make it gluten-free:\nInstead of plain flour, use cornflour.',
    },
  ]);
  expect(savedIn(client)).not.toHaveProperty('canBeMadeFree');
  const ids = proposals.map(({ id }) => id);
  expect((await client.ask('POST', '/proposals/accept', { ids })).status).toBe(204);
  expect(savedIn(client).canBeMadeFree).toEqual(ways('cornflour'));
});

test.each([
  ['would still have gluten in it', 'barley flour'],
  ['is for a recipe that has none', undefined],
])('one that %s is refused', async (_, use) => {
  if (use) await commitTo(client, withFlour(savedIn(client)));
  await expect(suggested([change('canBeMadeFree', ways(use ?? 'cornflour'))])).rejects.toThrow();
});

const captured = async (recipe: Recipe) => {
  const model = scriptedModel({ recipe, parts: [], flags: [] });
  const { draft } = await runJob(
    env,
    model,
    { job: 'capture', text: `Leek soup, as ${JSON.stringify(recipe.canBeMadeFree)}.`, context: {} },
    'sam',
  );
  return getDraft(env, draft?.id ?? '');
};

test('a new recipe can come with one, marked to check, and loses one that would not work', async () => {
  const soup = { ...withFlour(savedIn(client)), id: 'new-soup', name: 'New soup' };
  const good = await captured({ ...soup, canBeMadeFree: ways('cornflour') });
  expect(good?.recipe.canBeMadeFree).toEqual(ways('cornflour'));
  expect(good?.flags.map(({ path }) => path)).toContain('canBeMadeFree/0');
  const bad = await captured({ ...soup, canBeMadeFree: ways('barley flour') });
  expect(bad?.recipe).not.toHaveProperty('canBeMadeFree');
  expect(bad?.flags.map(({ path }) => path)).not.toContain('canBeMadeFree/0');
});
