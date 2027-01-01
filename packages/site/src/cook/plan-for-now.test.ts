import type { ListedPlan, MealCook, Plan } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { recipes } from '../../../../tests/fixtures/index.ts';
import { timelineOf } from '../../../../tests/fixtures/invent.ts';
import type { Size } from '../amounts/how-much-view.ts';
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
const soupAt = (serveAt: string, over: Partial<Plan> = {}): Plan =>
  soupPlan({
    date: serveAt.slice(0, 10),
    courses: [{ id: 'main', name: 'Main', serveAt, dishes: ['example-soup'] }],
    ...over,
  });

const listed = (plan: Plan, cook: MealCook | null = null): ListedPlan => ({
  ...{ revision: 1, plan, coming: null, cook },
});

/** A Worker that keeps plans, and refuses one kind of request when told to. */
function keeper(kept: ListedPlan[] = [], refuse?: string) {
  const plans = new Map(kept.map((one) => [one.plan.id, one]));
  const asked: string[] = [];
  // Each one made has its own id, so that a second is never mistaken for the first.
  let made = 0;
  const nextId = () => (made++ === 0 ? 'made' : `made-${made}`);
  const save = (plan: Plan, revision: number) => {
    plans.set(plan.id, { ...listed(plan), revision });
    return plans.get(plan.id);
  };
  interface Body {
    plan: Plan;
  }
  const answers: Record<string, (id: string, body?: Body) => unknown> = {
    'GET plan': () => ({ plans: [...plans.values()] }),
    'POST plan': (_, body) => body && save({ ...body.plan, id: nextId() }, 1),
    'PUT plan': (_, body) => body && save(body.plan, 2),
    'DELETE plan': (id) => plans.delete(id),
    'GET timeline': (id) => ({ timeline: timelineOf(plans.get(id)?.plan ?? soupPlan()) }),
  };
  const ask = (method: string, path: string, body?: Body) => {
    const [, , id = '', what = 'plan'] = path.split('/');
    const request = `${method} ${what}`;
    asked.push(request);
    if (request === refuse) return Promise.reject(new Error('refused'));
    return Promise.resolve().then(() => answers[request]?.(id, body));
  };
  return { api: { ask } as unknown as Pick<ApiClient, 'ask'>, plans, asked };
}

const cook = (api: Pick<ApiClient, 'ask'>, now = NOW, size?: Size) =>
  planForNow(api, { recipe: SOUP, library: { recipes, menus: {} }, now, size });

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

const SIX_LEEKS: Size = {
  dish: 'example-soup',
  answer: { by: 'ingredient', ingredient: 'leeks', quantity: 6 },
};

test('how much to make is kept with the meal, new or there already', async () => {
  const { api, plans } = keeper();
  await cook(api, NOW, { ...SIX_LEEKS, people: 3 });
  const amounts = { 'example-soup': SIX_LEEKS.answer };
  expect(plans.get('made')?.plan).toMatchObject({ headCount: 3, amounts });

  const again = keeper([listed(soupPlan())]);
  await cook(again.api, NOW, SIX_LEEKS);
  expect(again.plans.get('soup-today')?.plan).toMatchObject({ headCount: 5, amounts });
});

test('a meal being cooked keeps the amounts it was started with', async () => {
  const { api, asked } = keeper([listed(soupPlan(), { id: 'cook', state: 'cooking' })]);
  await cook(api, NOW, SIX_LEEKS);
  expect(asked).toEqual(['GET plan']);
});

test.each([
  ['the same evening', '2031-01-04T23:20:00Z', '2031-01-04T23:52:00Z'],
  ['after midnight', '2031-01-04T23:20:00Z', '2031-01-05T00:02:00Z'],
  ['when even its first step is after midnight', '2031-01-04T23:51:00Z', '2031-01-04T23:52:00Z'],
])('ready after midnight and asked again %s, it is still one meal', async (_, first, again) => {
  const { api, plans } = keeper();
  await cook(api, Date.parse(first));
  // A meal is on the day it is eaten: the Worker refuses anything else.
  expect(plans.get('made')?.plan.date).toBe('2031-01-05');
  expect(await cook(api, Date.parse(again))).toBe('made');
  expect(plans.size).toBe(1);
  expect(firstStep(plans.get('made')?.plan)).toBe(firstStepAt(Date.parse(again)));
});

test.each([
  ['before midnight, for after it', '2031-01-05T00:20:00+00:00', '2031-01-04T23:55:00Z'],
  ['past midnight, late from the day before', '2031-01-04T23:50:00+00:00', '2031-01-05T00:05:00Z'],
])('one being cooked %s is opened, not made again', async (_, serveAt, now) => {
  const { api, asked } = keeper([listed(soupAt(serveAt), { id: 'cook', state: 'cooking' })]);
  expect(await cook(api, Date.parse(now))).toBe('soup-today');
  expect(asked).toEqual(['GET plan']);
});

test('one for tomorrow that can no longer be timed does not stand in the way', async () => {
  const broken = soupAt('2031-01-05T00:20:00+00:00', { headCount: -1 });
  const { api, plans } = keeper([listed(broken)]);
  expect(await cook(api)).toBe('made');
  expect(plans.size).toBe(2);
});

test('a meal being cooked is opened as it is', async () => {
  const { api, asked } = keeper([listed(soupPlan(), { id: 'cook', state: 'cooking' })]);
  expect(await cook(api)).toBe('soup-today');
  expect(asked).toEqual(['GET plan']);
});

test.each([
  ['cooked already', listed(soupPlan(), { id: 'cook', state: 'finished' })],
  ['on another day', listed(soupAt('2031-01-05T18:30:00+00:00'))],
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
