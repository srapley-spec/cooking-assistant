import type { ListedPlan, MealCook, Plan } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { recipes } from '../../../../tests/fixtures/index.ts';
import { timelineOf } from '../../../../tests/fixtures/invent.ts';
import type { ApiClient } from '../api/client.ts';
import { dateOf } from '../format/time.ts';
import { firstStepAt, planForNow } from './plan-for-now.ts';

const MINUTE = 60_000;
const NOW = Date.parse('2031-01-04T09:02:30Z');
const SOON = Date.parse('2031-01-04T09:10:00Z');

const SOUP = recipes['example-soup'];
if (!SOUP) throw new Error('there is an invented soup');

const soupPlan = (over: Partial<Plan> = {}): Plan => ({
  ...{ v: 1, id: 'soup-today', name: 'Example soup', date: dateOf(NOW), kitchen: 'home' },
  headCount: 5,
  courses: [
    { id: 'main', name: 'Main', serveAt: '2031-01-04T18:30:00+00:00', dishes: ['example-soup'] },
  ],
  ...over,
});
const listed = (plan: Plan, cook: MealCook | null = null): ListedPlan => ({
  ...{ revision: 1, plan, coming: null, cook },
});

/** A Worker that keeps plans, and refuses one kind of request when told to. */
function keeper(kept: ListedPlan[] = [], refuse?: string) {
  const plans = new Map(kept.map((one) => [one.plan.id, one]));
  const asked: string[] = [];
  const save = (plan: Plan, revision: number) => {
    plans.set(plan.id, { ...listed(plan), revision });
    return plans.get(plan.id);
  };
  interface Body {
    plan: Plan;
  }
  const answers: Record<string, (id: string, body?: Body) => unknown> = {
    'GET plan': () => ({ plans: [...plans.values()] }),
    'POST plan': (_, body) => body && save({ ...body.plan, id: 'made' }, 1),
    'PUT plan': (_, body) => body && save(body.plan, 2),
    'DELETE plan': (id) => plans.delete(id),
    'GET timeline': (id) => ({ timeline: timelineOf(plans.get(id)?.plan ?? soupPlan()) }),
  };
  const ask = (method: string, path: string, body?: Body) => {
    const [, , id = '', what = 'plan'] = path.split('/');
    const request = `${method} ${what}`;
    asked.push(request);
    if (request === refuse) return Promise.reject(new Error('refused'));
    return Promise.resolve(answers[request]?.(id, body));
  };
  return { api: { ask } as unknown as Pick<ApiClient, 'ask'>, plans, asked };
}

const cook = (api: Pick<ApiClient, 'ask'>) =>
  planForNow(api, { recipe: SOUP, library: { recipes, menus: {} }, now: NOW });

const firstStep = (plan: Plan | undefined): number =>
  Math.min(...(plan ? timelineOf(plan).steps : []).map(({ start }) => Date.parse(start)));

test('the first step is a few minutes away, on a five minute mark', () => {
  expect(firstStepAt(NOW)).toBe(SOON);
  expect(firstStepAt(SOON - 5 * MINUTE)).toBe(SOON);
});

test('a dish cooked now is on today, with its first step soon, and nothing is started', async () => {
  const { api, plans, asked } = keeper();
  expect(await cook(api)).toBe('made');
  const plan = plans.get('made')?.plan;
  expect(firstStep(plan)).toBe(SOON);
  expect(plan).toMatchObject({ date: '2031-01-04', courses: [{ dishes: ['example-soup'] }] });
  expect(asked).toEqual(['GET plan', 'POST plan', 'GET timeline', 'PUT plan']);
});

test('asked again, the same meal is timed from now, and who is coming is kept', async () => {
  const { api, plans } = keeper([listed(soupPlan())]);
  expect(await cook(api)).toBe('soup-today');
  expect(plans.size).toBe(1);
  const plan = plans.get('soup-today')?.plan;
  expect(plan?.headCount).toBe(5);
  expect(firstStep(plan)).toBe(SOON);
});

test('a meal being cooked is opened as it is', async () => {
  const { api, asked } = keeper([listed(soupPlan(), { id: 'cook', state: 'cooking' })]);
  expect(await cook(api)).toBe('soup-today');
  expect(asked).toEqual(['GET plan']);
});

test.each([
  ['cooked already', listed(soupPlan(), { id: 'cook', state: 'finished' })],
  ['on another day', listed(soupPlan({ date: '2031-01-05' }))],
  [
    'one of several dishes',
    listed(
      soupPlan({
        courses: [
          {
            ...{ id: 'main', name: 'Main', serveAt: '2031-01-04T18:30:00+00:00' },
            dishes: ['example-soup', 'example-roast'],
          },
        ],
      }),
    ),
  ],
])('a meal %s is left alone, and a new one made', async (_, other) => {
  const { api, plans } = keeper([other]);
  expect(await cook(api)).toBe('made');
  expect(plans.get('soup-today')).toEqual(other);
});

test.each(['GET timeline', 'PUT plan'])(
  'if %s fails, a meal made for it does not stay on today',
  async (refuse) => {
    const { api, plans } = keeper([], refuse);
    await expect(cook(api)).rejects.toThrow('refused');
    expect(plans.size).toBe(0);
  },
);

test('if it fails for a meal that was there before, that meal stays', async () => {
  const before = listed(soupPlan());
  const { api, plans } = keeper([before], 'PUT plan');
  await expect(cook(api)).rejects.toThrow('refused');
  expect(plans.get('soup-today')).toEqual(before);
});
