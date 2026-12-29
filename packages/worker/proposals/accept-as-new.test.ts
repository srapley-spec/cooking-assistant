/** Saving a changed recipe as a new one, and leaving every stored recipe as it is. */
import type { Recipe } from '@cooking-assistant/core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import rules from '../../../tools/config/privacy.json';
import {
  BUTTER,
  change,
  commitTo,
  fewer,
  ROAST,
  savedIn,
  sooner,
  SOUP,
  suggested,
  waitingOn,
} from '../test/changing.ts';
import { cooking, type CookedClient } from '../test/cooked.ts';
import { allCooked, notCooked } from '../test/private.ts';

let client: CookedClient;
beforeEach(async () => {
  client = await cooking();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => vi.useRealTimers());

const waiting = (recipe?: string) => waitingOn(client, recipe);
const saved = (id?: string) => savedIn(client, id);
const commitRecipe = (recipe: Recipe) => commitTo(client, recipe);
const asNew = (ids: string[], name: string, recipe = SOUP) =>
  client.ask('POST', '/proposals/accept-as-new', { ids, recipe, name });

test('the changed recipe can be saved as a new one, and the stored one is left alone', async () => {
  await allCooked();
  const before = saved();
  const ids = await suggested([fewer, sooner]);
  const response = await asNew(ids, ' Light soup ');
  expect(response.status).toBe(201);
  expect(await response.json()).toMatchObject({ id: 'light-soup' });
  expect(saved()).toEqual(before);
  const { source, ...added } = saved('light-soup');
  expect(added).toMatchObject({ id: 'light-soup', name: 'Light soup', serves: before.serves });
  expect(added.ingredients[0]?.quantity).toBe(2);
  expect(source).toMatchObject({ title: before.source.title });
  expect(source.note).toMatch(/Changed from Example soup\.$/);
  expect(added).not.toHaveProperty('untested');
  expect(await notCooked(client)).toEqual(['light-soup']);
  expect(client.github.message()).toBe('Add recipe: Light soup');
  expect(await waiting()).toEqual([]);
});

test('a changed part goes with the new recipe, and the dishes that share it keep theirs', async () => {
  const [roast, butter] = [saved(ROAST), saved(BUTTER)];
  const less = change('ingredients/butter/quantity', 50, BUTTER);
  const response = await asNew(await suggested([less], ROAST), 'Lean roast', ROAST);
  expect(response.status).toBe(201);
  expect([saved(ROAST), saved(BUTTER)]).toEqual([roast, butter]);
  const part = 'example-herb-butter-lean-roast';
  expect(saved(part).ingredients[0]?.quantity).toBe(50);
  expect(saved('lean-roast').parts).toEqual([{ recipe: part }]);
  expect(saved('lean-roast').steps[0]?.after).toEqual([`${part}/mix`]);
  expect(saved('lean-roast').steps.find(({ id }) => id === 'roast')?.probes).toEqual(
    roast.steps.find(({ id }) => id === 'roast')?.probes,
  );
});

test('what a person checked in the packets does not go with a changed recipe', async () => {
  await commitRecipe({ ...saved(), checkedFree: ['gluten'] });
  const flour = change('ingredients/flour', { id: 'flour', item: 'flour' });
  expect((await asNew(await suggested([flour]), 'Thick soup')).status).toBe(201);
  expect(saved('thick-soup')).not.toHaveProperty('checkedFree');
  expect(saved().checkedFree).toEqual(['gluten']);
});

test('a name that is taken, nothing, or private is refused, and the changes still wait', async () => {
  const ids = await suggested([fewer]);
  const { head } = client.github;
  expect((await asNew(ids, 'example SOUP')).status).toBe(409);
  expect((await asNew(ids, '  ')).status).toBe(422);
  expect((await asNew(ids, `Soup in a ${rules.equipmentMakes[0] ?? ''}`)).status).toBe(422);
  expect((await asNew(ids, 'Other', 'none')).status).toBe(404);
  expect((await asNew(ids, 'Other', ROAST)).status).toBe(422);
  expect(client.github.head).toBe(head);
  expect(await waiting()).toHaveLength(1);
});
