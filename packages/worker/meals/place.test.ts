import type { MealPlace } from '@cooking-assistant/core';
import { afterEach, expect, test, vi } from 'vitest';
import { cooking, planned } from '../test/cooked.ts';

const PUDDINGS = encodeURIComponent('example-batch-puddings/batter');
afterEach(() => vi.useRealTimers());

test('a planned meal is the same place whether asked for by its plan or by its cook', async () => {
  const { get, plan, cook } = await cooking();
  const place = {
    ...{ plan, menu: 'example-lunch', name: 'Example lunch', date: '2031-01-05' },
    cook: { id: cook, state: 'cooking' },
  };
  expect(await get<MealPlace>('GET', `/plans/${plan}/meal`)).toMatchObject(place);
  expect(await get<MealPlace>('GET', `/cooks/${cook}/meal`)).toMatchObject(place);

  await get('POST', `/cooks/${cook}/finish`, {});
  const { cook: ended } = await get<MealPlace>('GET', `/plans/${plan}/meal`);
  expect(ended).toEqual({ id: cook, state: 'finished' });
});

test('a meal nobody has started has no cook, and asking does not start one', async () => {
  const { get, ask, plan } = await planned();
  expect(await get<MealPlace>('GET', `/plans/${plan}/meal`)).toMatchObject({ plan, cook: null });
  expect((await ask('GET', '/cooks/active')).status).toBe(204);
});

test('prep on its own is not the meal, and once over leaves no cook behind', async () => {
  const { get, plan } = await planned();
  const { cook } = await get<{ cook: string }>('POST', `/plans/${plan}/prep/${PUDDINGS}`, {
    mode: 'home',
  });
  const place = () => get<MealPlace>('GET', `/plans/${plan}/meal`);
  expect((await place()).cook).toEqual({ id: cook, state: 'prep' });
  await get('POST', `/cooks/${cook}/finish`, {});
  expect((await place()).cook).toBeNull();
});

test('a cook with no plan, or whose plan is gone, still says what it is', async () => {
  const { get, ask, plan, cook } = await cooking();
  await ask('DELETE', `/plans/${plan}`);
  expect(await get<MealPlace>('GET', `/cooks/${cook}/meal`)).toMatchObject({
    ...{ plan: null, menu: null, name: '', date: null },
    cook: { id: cook, state: 'cooking' },
  });
});
