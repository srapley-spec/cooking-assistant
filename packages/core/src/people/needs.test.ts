import { expect, test } from 'vitest';
import { plan as lunch, recipes as written } from '../../../../tests/fixtures/index.ts';
import householdJson from '../../../../tests/private-examples/household.json' with { type: 'json' };
import type { Coming, Household, Need, Plan, Recipe, RecipeMap } from '../types.ts';
import { brokenNeeds } from './needs.ts';
import { validateHousehold } from '../validate/documents.ts';
import { mayBe, names } from './words.ts';

const SOUP = 'example-soup';
function invented(id: string): Recipe {
  const recipe = written[id];
  if (!recipe) throw new Error(`No invented recipe is called ${id}`);
  return recipe;
}
const soup = invented(SOUP);
const plan: Plan = {
  ...lunch,
  courses: lunch.courses.slice(0, 1),
  choices: {},
  adaptations: [],
};

const householdWith = (need: Partial<Need>): Household => ({
  ...(householdJson as Household),
  needs: [{ id: 'need', who: 'robin', label: 'Need', ...need } as Need],
});
const soupWith = (change: Partial<Recipe>): RecipeMap => ({
  ...written,
  [SOUP]: { ...soup, contains: [], diet: [], ...change },
});
interface Given {
  recipe?: Partial<Recipe>;
  need?: Partial<Need>;
  coming?: Coming;
  adapted?: Partial<Plan>;
}
const found = ({ recipe = {}, need = { avoid: ['nuts'] }, coming, adapted = {} }: Given) =>
  brokenNeeds({
    plan: { ...plan, ...adapted },
    recipes: soupWith(recipe),
    household: householdWith(need),
    coming,
  });
const kinds = (given: Given) => found(given).map(({ kind }) => kind);
const using = (item: string) => ({ ingredients: [{ id: 'extra', item }] });

test('a recipe that says it contains something is flagged, by name', () => {
  expect(found({ recipe: { contains: ['tree nuts'] } })).toEqual([
    {
      needId: 'need',
      who: 'robin',
      recipeId: SOUP,
      kind: 'contains',
      term: 'nuts',
      message: `${soup.name} contains tree nuts. Robin can’t have nuts.`,
    },
  ]);
});

test('an ingredient that names it is flagged even if the recipe does not declare it', () => {
  expect(kinds({ recipe: using('chopped nuts') })).toEqual(['mentions']);
});

test('a recipe that does not say is never treated as safe', () => {
  const { contains, diet, ...silent } = { ...soup, contains: [], diet: [] };
  expect([contains, diet]).toEqual([[], []]);
  const ask = (need: Partial<Need>) =>
    brokenNeeds({ plan, recipes: { [SOUP]: silent }, household: householdWith(need) });
  expect(ask({ avoid: ['nuts'] })).toMatchObject([{ kind: 'not-recorded' }]);
  expect(ask({ diet: ['vegan'] })).toMatchObject([{ kind: 'not-recorded' }]);
});

test('a recipe that declares other things only is clear', () => {
  expect(kinds({ recipe: { contains: ['milk'], ...using('leeks') } })).toEqual([]);
});

test('a diet has to be one the recipe lists', () => {
  const need = { diet: ['vegetarian'] };
  expect(kinds({ need, recipe: { diet: ['Vegetarian'] } })).toEqual([]);
  expect(kinds({ need, recipe: { diet: ['dairy-free'] } })).toEqual(['unsuitable']);
});

test('a need counts for whoever is coming, and for everyone when that is not known', () => {
  const recipe = { contains: ['nuts'] };
  const ask = (who: string, ids?: string[]) =>
    kinds({
      recipe,
      need: { who, avoid: ['nuts'] },
      ...(ids && { coming: { ids, others: 0 } }),
    }).length;
  expect(ask('robin')).toBe(1);
  expect(ask('robin', ['robin'])).toBe(1);
  expect(ask('robin', ['ash'])).toBe(0);
  // Kit is in the book club, so its need counts when only Kit comes.
  expect(ask('book-club', ['kit'])).toBe(1);
  // The unnamed members of a group have its needs too.
  expect(ask('hill-walkers', ['hill-walkers'])).toBe(1);
});

test('something added for this meal is flagged', () => {
  const adaptations = [
    {
      recipe: SOUP,
      path: 'ingredients/topping',
      value: { id: 'topping', item: 'toasted nuts' },
      reason: 'Invented',
    },
  ];
  expect(kinds({ adapted: { adaptations } })).toEqual(['mentions']);
});

test('the parts of a dish are looked at too', () => {
  const parts = { parts: [{ recipe: 'example-butter' }] };
  const butter = { ...invented('example-butter'), contains: ['nuts'] };
  const recipes = { ...soupWith(parts), 'example-butter': butter };
  const household = householdWith({ avoid: ['nuts'] });
  expect(brokenNeeds({ plan, recipes, household })).toMatchObject([
    { recipeId: 'example-butter', kind: 'contains' },
  ]);
});

test.each([
  ['tree nuts', 'Nut', true],
  ['cherry tomato', 'tomatoes', true],
  ['berries', 'berry', true],
  ['walnuts', 'nuts', true],
  ['peanuts', 'nuts', true],
  ['shellfish', 'fish', true],
  ['fishcakes', 'fish', true],
  ['buttermilk', 'milk', true],
  ['wheatgerm', 'wheat', true],
  ['peaches', 'peach', true],
  ['radishes', 'radish', true],
  ['cookies', 'cookie', true],
  ['brioches', 'brioche', true],
  ['cheesecake', 'cheeses', true],
  ['goat’s cheese', 'goat', true],
  // A false alarm, and meant: from the letters alone it could as well be a walnut.
  ['doughnut', 'nut', true],
  ['pears', 'pea', false],
  ['curry powder', 'rye', false],
  ['milk, free range eggs', 'milk', true],
  ['milk free range eggs', 'milk', true],
  ['oil free from nuts', 'oil', true],
  ['gluten free flour', 'gluten', false],
  ['lactose-free milk', 'milk', true],
  ['gluten-free flour', 'gluten', false],
  // A longer dash, as web pages have it.
  ['nut–free chocolate', 'nuts', false],
  ['egg-free mayonnaise and egg', 'egg', true],
  ['nuts of a tree', 'tree nuts', false],
  ['watercress', 'cress', true],
])('"%s" names "%s": %s', (text, term, expected) => {
  expect(names(text, term)).toBe(expected);
});

test.each([
  ['walnuts', 'tree nuts', true],
  ['nuts', 'walnuts', true],
  ['tree nuts', 'walnuts', true],
  ['oily fish', 'shellfish', true],
  ['milk', 'cow’s milk', true],
  ['eggs', 'raw egg', true],
  ['celery', 'tree nuts', false],
  ['celery', 'goat’s', false],
])('a recipe that declares "%s" may hold "%s": %s', (declared, term, expected) => {
  expect(mayBe(declared, term)).toBe(expected);
});

test.each([
  ['walnuts', 'nuts'],
  ['peanuts', 'nuts'],
  ['shellfish', 'fish'],
  ['peaches', 'peach'],
])('a recipe that contains %s is flagged for someone who avoids %s', (entry, term) => {
  expect(kinds({ recipe: { contains: [entry] }, need: { avoid: [term] } })).toEqual(['contains']);
});

test('an ingredient that hides it in a longer word is flagged', () => {
  const need = { avoid: ['milk'] };
  expect(kinds({ need, recipe: using('buttermilk') })).toEqual(['mentions']);
  expect(kinds({ need, recipe: using('milk, free range eggs') })).toEqual(['mentions']);
});

test.each(['nuts, celery', 'nuts and celery', 'nuts/celery', 'nuts (any)', 'Nuts OR celery'])(
  'a need that says "%s" in one entry is refused, because no recipe would match it',
  (entry) => {
    for (const need of [{ avoid: ['milk', entry] }, { diet: ['vegan', entry] }]) {
      const { ok, errors } = validateHousehold(householdWith(need));
      expect(ok).toBe(false);
      expect(errors).toMatchObject([{ path: `needs/0/${Object.keys(need)[0]}/1` }]);
    }
  },
);

test('a food whose name only holds those letters is one thing', () => {
  const avoid = ['candy', 'sorghum', 'tree nuts', 'cow’s milk', 'gluten-free oats'];
  expect(validateHousehold(householdWith({ avoid })).errors).toEqual([]);
});
