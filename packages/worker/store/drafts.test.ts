import { env } from 'cloudflare:workers';
import { expect, test } from 'vitest';
import { recipes } from '../../../tests/fixtures/index.ts';
import { freshStore } from '../test/app.ts';
import { addDraft, getDraft } from './drafts.ts';

test('an assistant cannot save a draft that says it is free of an allergen', async () => {
  await freshStore();
  const recipe = { ...Object.values(recipes)[0], diet: ['vegan', 'gluten-free'] } as never;
  const draft = { recipe, parts: [recipe], flags: [], source: {}, isExample: false };
  const kept = await getDraft(env, await addDraft(env, draft));
  expect(kept?.recipe.diet).toEqual(['vegan']);
  expect(kept?.parts.map(({ diet }) => diet)).toEqual([['vegan']]);
});
