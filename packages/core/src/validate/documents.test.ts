import { expect, test } from 'vitest';
import {
  alerts,
  categories,
  cook,
  cupboard,
  foodSafety,
  kitchen,
  menu,
  plan,
  recipes,
} from '../../../../tests/fixtures/index.ts';
import genericKitchen from '../generic-kitchen.ts';
import type { Menu, Plan } from '../types.ts';
import {
  validateAlerts,
  validateCategories,
  validateCupboard,
  validateCook,
  validateFoodSafety,
  validateKitchen,
  validateMenu,
  validatePlan,
} from './documents.ts';

test.each([
  ['menu', validateMenu, menu],
  ['plan', validatePlan, plan],
  ['kitchen', validateKitchen, kitchen],
  ['generic kitchen', validateKitchen, genericKitchen],
  ['cook record', validateCook, cook],
  ['categories', validateCategories, categories],
  ['cupboard', validateCupboard, cupboard],
  ['alert timings', validateAlerts, alerts],
  ['food-safety table', validateFoodSafety, foodSafety],
])('the invented %s is valid, and an unknown field or version is not', (_, validate, json) => {
  expect(validate(json, { recipes })).toEqual({ ok: true, errors: [] });
  expect(validate({ ...json, extra: 1 }, { recipes }).ok).toBe(false);
  expect(validate({ ...json, v: 2 }, { recipes }).ok).toBe(false);
});

const planErrors = (change: Partial<Plan>) =>
  validatePlan({ ...plan, ...change }, { recipes }).errors;
const carrots = (chosen: NonNullable<Plan['choices']>[string]) => ({
  choices: { 'example-steamed-carrots': chosen },
});

test.each<[string, Partial<Plan>, string]>([
  ['more people than are eating', carrots({ doneness: { crunchy: 5, soft: 2 } }), '7 people'],
  ['an unknown option', carrots({ doneness: { raw: 2 } }), 'no option "raw"'],
  ['an unknown choice', carrots({ size: 'big' }), 'no choice "size"'],
  ['a head count for a choice made once', carrots({ glaze: { plain: 6 } }), 'choose one'],
  ['a choice for an unknown recipe', { choices: { gone: { size: 'big' } } }, 'no recipe "gone"'],
  ['a date that is not the day of the first course', { date: '2031-01-06' }, 'first course is on'],
  [
    'a row pinned to an unknown course',
    { extraRows: [{ id: 'row', text: 'Row', anchor: { to: 'serve', course: 'pudding' } }] },
    'no course "pudding"',
  ],
])('a plan is refused with %s', (_, change, says) => {
  expect(planErrors(change).map(({ message }) => message)).toEqual([expect.stringContaining(says)]);
});

test('fewer people than are eating is allowed: not everyone wants every dish', () => {
  expect(planErrors(carrots({ doneness: { crunchy: 1 } }))).toEqual([]);
});

test('a row has a time or an anchor, not both and not neither', () => {
  const row = { id: 'row', text: 'Row' };
  const at = '2031-01-05T12:00:00Z';
  expect(validatePlan({ ...plan, extraRows: [row] }).ok).toBe(false);
  expect(planErrors({ extraRows: [{ ...row, at, anchor: { to: 'morning' } }] })).not.toEqual([]);
  expect(planErrors({ extraRows: [{ ...row, at }] })).toEqual([]);
});

const menuErrors = (dishes: string[][]) => {
  const courses = dishes.map((list, index) => ({ id: `c${index}`, name: 'Course', dishes: list }));
  return validateMenu({ ...menu, courses } satisfies Menu, { recipes }).errors;
};

test('a menu lists dishes that exist, each once; an empty course is allowed', () => {
  expect(menuErrors([['example-soup'], []])).toEqual([]);
  expect(menuErrors([['gone']])).toMatchObject([{ path: 'courses/0/dishes' }]);
  expect(menuErrors([['example-soup'], ['example-soup']])).toMatchObject([
    { message: 'the dish "example-soup" is listed more than once' },
  ]);
  expect(validateMenu({ ...menu, courses: [...menu.courses, ...menu.courses] }).ok).toBe(false);
});

test('a kitchen uses each name once, including the names a piece stands in for', () => {
  const [first, ...rest] = kitchen.equipment;
  const equipment = [{ ...first, alsoFor: ['steamer'] }, ...rest];
  expect(validateKitchen({ ...kitchen, equipment }).errors).toEqual([
    { path: 'equipment', message: '"steamer" is used more than once' },
  ]);
});

test('a cook record has each step once', () => {
  expect(validateCook({ ...cook, steps: [...cook.steps, ...cook.steps] }).errors).toHaveLength(2);
});

test('a cook written up afterwards can have a course whose time nobody knows', () => {
  const courses = [{ id: 'c', name: 'C' }];
  expect(validateCook({ ...cook, courses }).errors).toEqual([]);
});
