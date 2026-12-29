import { env } from 'cloudflare:workers';
import { expect, test } from 'vitest';
import { recipes } from '../../../tests/fixtures/index.ts';
import { freshStore } from '../test/app.ts';
import { addDraft, getDraft } from './drafts.ts';

test('an assistant cannot say a draft was checked, and what the source claims is kept', async () => {
  await freshStore();
  const recipe = {
    ...Object.values(recipes)[0],
    diet: ['gluten-free'],
    checkedFree: ['gluten'],
    checkedFoods: [{ allergen: 'gluten', food: 'flour' }],
  } as never;
  const draft = { recipe, parts: [recipe], flags: [], source: { images: [] }, isExample: false };
  const kept = await getDraft(env, await addDraft(env, draft));
  for (const one of [kept?.recipe, kept?.parts[0]]) {
    expect(one?.diet).toEqual(['gluten-free']);
    expect(one).not.toHaveProperty('checkedFree');
    expect(one).not.toHaveProperty('checkedFoods');
  }
});
