import type { ListedPlan, MealShopped } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { categories, menu, plan, recipes } from '../../../../tests/fixtures/index.ts';
import type { Catalogue } from '../catalogue/catalogue.ts';
import { movePlanTo } from '../meal/move-plan.ts';
import { mealTags, toWeekView } from './week-view.ts';

const catalogue: Catalogue = {
  ...{ v: 1, recipes, cooks: [], categories },
  menus: { [menu.id]: menu },
};
const TODAY = '2031-01-04';

const on = (date: string, id: string, more: Partial<ListedPlan> = {}): ListedPlan => ({
  ...{ revision: 1, coming: null, cook: null },
  plan: { ...movePlanTo(plan, date), id },
  ...more,
});
const shopped = (id: string, more: Partial<MealShopped> = {}): MealShopped => ({
  ...{ plan: id, problems: [], total: 4, sent: 1, have: 2 },
  ...more,
});
const week = (plans: ListedPlan[], shopping: MealShopped[] = [], daysShown = 7) =>
  toWeekView({ plans, shopped: shopping, catalogue }, { today: TODAY, daysShown });
const only = (saved: ListedPlan, shopping: MealShopped[] = []) =>
  week([saved], shopping).days.flatMap(({ meals }) => meals)[0];

test('seven days from today are shown, then only later days with a meal, and nothing past', () => {
  const { days, later, shopTo, moveTo } = week([
    on('2031-01-25', 'burns'),
    on('2031-01-05', 'lunch'),
    on('2031-01-03', 'gone'),
  ]);
  expect(days.map(({ meals }) => meals.length)).toEqual([0, 1, 0, 0, 0, 0, 0]);
  expect(days[0]).toMatchObject({ title: 'Today · Saturday 4 January', inWords: 'today' });
  expect(later.map(({ title }) => title)).toEqual(['Saturday 25 January']);
  expect(shopTo.map(({ label }) => label)).toEqual(['Sun 5 Jan', 'Sat 25 Jan']);
  expect(moveTo[0]?.label).toBe('Today');
  expect(moveTo).toHaveLength(7);
});

test('showing more days takes a later meal in among them', () => {
  const { days, later } = week([on('2031-01-12', 'next')], [], 14);
  expect(days).toHaveLength(14);
  expect(later).toEqual([]);
});

test('several meals on a day are in the order they are eaten', () => {
  const early = on(TODAY, 'zz');
  const late = on(TODAY, 'aa');
  late.plan.courses = late.plan.courses.map((course) => ({
    ...course,
    serveAt: `${TODAY}T20:00:00Z`,
  }));
  expect(week([late, early]).days[0]?.meals.map(({ id }) => id)).toEqual(['zz', 'aa']);
});

test('a meal says how much of its food is dealt with', () => {
  const meal = only(on(TODAY, 'one'), [shopped('one')]);
  expect(meal?.food).toEqual({
    inHouse: '2 of 4 in the house',
    rest: '1 still to buy. 1 on the Reminders list.',
  });
  expect(meal?.stillOnList).toContain('1 thing');
  const all = only(on(TODAY, 'one'), [shopped('one', { have: 4, sent: 0 })]);
  expect(all?.food?.rest).toBe('Nothing left to buy.');
  expect(all?.steps.find(({ name }) => name === 'Shop')?.progress).toBe('done');
});

test('a meal that no longer works says why, and claims nothing about its food', () => {
  const problems = [{ path: 'courses', message: 'there is no recipe "gone"' }];
  const meal = only(on(TODAY, 'one'), [shopped('one', { problems, total: 0, sent: 0, have: 0 })]);
  expect(meal).toMatchObject({ food: null, broken: expect.stringContaining('"gone"') as string });
  expect(meal?.steps.find(({ name }) => name === 'Plan')?.progress).toBe('needs-a-look');
});

test('a meal can be changed until it is being cooked, and prep is not that', () => {
  const canChange = (state: 'prep' | 'cooking' | 'finished') =>
    only(on(TODAY, 'one', { cook: { id: 'c', state } }))?.canChange;
  expect([canChange('prep'), canChange('cooking'), canChange('finished')]).toEqual([
    true,
    false,
    false,
  ]);
});

test('a meal is told apart by its weekday, or by its date when that is far off', () => {
  const tags = mealTags([on('2031-01-05', 'near'), on('2031-01-12', 'far')], catalogue, TODAY);
  expect(tags).toEqual({ near: 'Sun Example lunch', far: '12 Jan Example lunch' });
});
