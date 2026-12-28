import type { SavedPlan } from '@cooking-assistant/core';
import { expect, test, vi } from 'vitest';
import { menu, plan, recipes } from '../../../../tests/fixtures/index.ts';
import type { ApiClient } from '../api/client.ts';
import { newDraft, type MealDraft } from './meal-draft.ts';
import { saveMeal } from './save-meal.ts';

const NAMED = { ids: ['robin'], others: 1 };
const fresh = newDraft(menu, Date.parse('2031-01-03T10:00:00Z'));

/** A Worker that keeps one plan and counts its revisions. */
function keeper(refuse?: string) {
  let revision = 0;
  const asked: string[] = [];
  const ask = vi.fn((method: string, path: string) => {
    asked.push(`${method} ${path}`);
    if (refuse !== undefined && path.endsWith(refuse)) return Promise.reject(new Error('refused'));
    revision += 1;
    return Promise.resolve({ revision, plan, coming: null });
  });
  return { api: { ask } as unknown as Pick<ApiClient, 'ask'>, asked };
}

const save = (
  api: Pick<ApiClient, 'ask'>,
  draft: MealDraft,
  saved: SavedPlan | undefined,
  onSaved = vi.fn(),
) => saveMeal(api, { menu, draft, recipes, saved }, onSaved);

test('a new meal is made once, and who is coming is said after it', async () => {
  const { api, asked } = keeper();
  await save(api, { ...fresh, coming: NAMED }, undefined);
  expect(asked).toEqual(['POST /plans', `PUT /plans/${plan.id}/coming`]);
});

test('if saying who is coming fails, what was made is known, so trying again changes it', async () => {
  const { api } = keeper('/coming');
  const onSaved = vi.fn<(saved: SavedPlan) => void>();
  const draft = { ...fresh, coming: NAMED };
  await expect(save(api, draft, undefined, onSaved)).rejects.toThrow('refused');
  const again = keeper();
  await save(again.api, draft, onSaved.mock.lastCall?.[0]);
  expect(again.asked).toEqual([`PUT /plans/${plan.id}`, `PUT /plans/${plan.id}/coming`]);
});

test('taking every name off clears them before the meal is saved', async () => {
  const { api, asked } = keeper();
  await save(api, fresh, { revision: 4, plan, coming: NAMED });
  expect(asked).toEqual([`PUT /plans/${plan.id}/coming`, `PUT /plans/${plan.id}`]);
});
