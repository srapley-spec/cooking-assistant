/** Ending a cook is private. Only a person says, in public, that a recipe has been cooked. */
import { afterEach, expect, test, vi } from 'vitest';
import { cooking } from '../test/cooked.ts';

const SIMMER = encodeURIComponent('example-soup/simmer');

afterEach(() => vi.useRealTimers());

test('ending a cook nobody published saves nothing in public', async () => {
  const { ask, cook, github } = await cooking();
  await ask('POST', '/recipes/example-soup/not-cooked');
  const { head } = github;
  await ask('POST', `/cooks/${cook}/steps/${SIMMER}`, { mark: 'done' });
  expect((await ask('POST', `/cooks/${cook}/finish`)).status).toBe(200);
  expect(github.head).toBe(head);
  expect(github.json('recipes/example-soup.json')).toHaveProperty('untested', true);
});
