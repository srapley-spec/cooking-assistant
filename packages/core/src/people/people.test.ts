import { expect, test } from 'vitest';
import { plan, recipes } from '../../../../tests/fixtures/index.ts';
import comingJson from '../../../../tests/private-examples/coming.json' with { type: 'json' };
import householdJson from '../../../../tests/private-examples/household.json' with { type: 'json' };
import type { Household, Preference, Recipe } from '../types.ts';
import { validateComing, validateHousehold, validatePlan } from '../validate/documents.ts';
import { comingProblems, eatersOf } from './eaters.ts';
import { countComing, countMissing } from './preferences.ts';

const household = householdJson as Household;
const coming = comingJson;
const CARROTS = 'example-steamed-carrots';

const withPreferences = (preferences: Omit<Preference, 'id'>[]): Household => ({
  ...household,
  preferences: preferences.map((one, n) => ({ ...one, id: `p-${n}` }) as Preference),
});
const counted = (ids: string[], others = 0, people = household) =>
  countComing(plan, { recipes, household: people, coming: { ids, others } });
const doneness = (ids: string[], others = 0, people = household) =>
  counted(ids, others, people).plan.choices?.[CARROTS]?.['doneness'];

test('the invented household and who is coming are valid', () => {
  expect(validateHousehold(household)).toEqual({ ok: true, errors: [] });
  expect(validateComing(coming)).toEqual({ ok: true, errors: [] });
  expect(validateHousehold({ ...household, extra: 1 }).ok).toBe(false);
  expect(validateHousehold({ ...household, v: 2 }).ok).toBe(false);
});

test.each<[string, Partial<Household>, string]>([
  ['a person and a group with one id', { people: [{ id: 'book-club', name: 'X' }] }, '"book-club"'],
  ['a member nobody has listed', { people: [] }, 'no person "ash"'],
  [
    'a preference of nobody',
    { preferences: [{ id: 'p', who: 'gone', kind: 'k', option: 'o' }] },
    'nobody called "gone"',
  ],
  [
    'a need of nobody',
    { needs: [{ id: 'n', who: 'gone', label: 'N', avoid: ['x'] }] },
    'nobody called "gone"',
  ],
])('a household is refused with %s', (_, change, says) => {
  const { errors } = validateHousehold({ ...household, ...change });
  expect(errors.map(({ message }) => message).join()).toContain(says);
});

test('a preference is about a kind or a recipe, never both', () => {
  const both = withPreferences([{ who: 'ash', kind: 'k', recipe: 'r', option: 'o' }]);
  expect(validateHousehold(both).ok).toBe(false);
});

test('someone in two groups, or listed as well as in a group, eats once', () => {
  expect(
    eatersOf({ ids: ['kit', 'hill-walkers', 'book-club'], others: 0 }, household),
  ).toHaveLength(4);
  expect(eatersOf(coming, household)).toHaveLength(6);
});

test('nobody coming, and somebody unknown, are refused', () => {
  expect(comingProblems({ ids: [], others: 0 }, household)).toHaveLength(1);
  expect(comingProblems({ ids: ['gone'], others: 3 }, household)[0]?.message).toContain('gone');
  expect(comingProblems(coming, household)).toEqual([]);
});

test('the plan gets a head count, and a count for each option', () => {
  const { plan: made } = countComing(plan, { recipes, household, coming });
  expect(made.headCount).toBe(6);
  // Ash's own crunchy, Kit undecided, two unnamed walkers soft, Robin and one other with no wish.
  expect(made.choices?.[CARROTS]?.['doneness']).toEqual({ crunchy: 4, soft: 2 });
  expect(validatePlan(made, { recipes }).errors).toEqual([]);
});

test('a choice made once for the dish is left as it was', () => {
  expect(counted(['robin']).plan.choices?.[CARROTS]?.['glaze']).toBe('plain');
});

test('someone with no preference is counted, and reported', () => {
  expect(counted(['robin'], 1)).toMatchObject({
    plan: { headCount: 2 },
    undecided: [{ recipeId: CARROTS, choiceId: 'doneness', headCount: 2, reason: 'no-preference' }],
  });
});

test('someone in two groups that disagree is counted, and reported', () => {
  expect(counted(['kit']).undecided).toEqual([
    { recipeId: CARROTS, choiceId: 'doneness', headCount: 1, reason: 'preferences-disagree' },
  ]);
});

const KIND = 'vegetable-doneness';
test.each<[string, Omit<Preference, 'id'>[], string]>([
  [
    'their own kind before their group’s recipe',
    [
      { who: 'ash', kind: KIND, option: 'soft' },
      { who: 'hill-walkers', recipe: CARROTS, option: 'crunchy' },
    ],
    'soft',
  ],
  [
    'their own recipe before their own kind',
    [
      { who: 'ash', kind: KIND, option: 'crunchy' },
      { who: 'ash', recipe: CARROTS, option: 'soft' },
    ],
    'soft',
  ],
  [
    'a group’s recipe before a group’s kind',
    [
      { who: 'hill-walkers', kind: KIND, option: 'crunchy' },
      { who: 'hill-walkers', recipe: CARROTS, option: 'soft' },
    ],
    'soft',
  ],
  [
    'what this choice offers, not an option it lacks',
    [
      { who: 'ash', recipe: CARROTS, option: 'honey' },
      { who: 'ash', kind: KIND, option: 'soft' },
    ],
    'soft',
  ],
])('a person has %s', (_, preferences, option) => {
  expect(doneness(['ash'], 0, withPreferences(preferences))).toEqual({ [option]: 1 });
});

test('saying who is coming again counts again, whatever was there', () => {
  const first = counted(['ash']).plan;
  const again = countComing(first, { recipes, household, coming: { ids: ['ash'], others: 2 } });
  expect(again.plan.choices?.[CARROTS]?.['doneness']).toEqual({ crunchy: 3 });
});

test('counts for a dish no longer in the meal are dropped, so they cannot outnumber it', () => {
  const [starter] = plan.courses;
  const small = countComing(
    { ...plan, courses: starter ? [starter] : [] },
    { recipes, household, coming: { ids: ['ash'], others: 0 } },
  );
  expect(validatePlan(small.plan, { recipes }).errors).toEqual([]);
});

test('only missing counts are filled, and only while the head count still matches', () => {
  const people = { recipes, household, coming };
  const byHand = countMissing(plan, people);
  expect(byHand.plan.choices).toEqual(plan.choices);
  const { choices, ...bare } = plan;
  expect(choices).toBeDefined();
  expect(countMissing(bare, people).plan.choices?.[CARROTS]).toHaveProperty('doneness');
  const more = { ...bare, headCount: 9 };
  expect(countMissing(more, people)).toEqual({ plan: more, undecided: [] });
});

test('a dish that does not exist is left for the plan’s own checks', () => {
  const none: Record<string, Recipe> = {};
  expect(countComing(plan, { recipes: none, household, coming }).undecided).toEqual([]);
});
