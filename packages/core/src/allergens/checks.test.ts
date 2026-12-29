/** What a person has checked, and what makes it no longer true. */
import { expect, test } from 'vitest';
import { adaptRecipes } from '../meal/adapt.ts';
import { allergenInRecipe, foodsNaming } from './allergens.ts';
import { checksStillTrueIn, withCheck, withChecksStillTrue, withoutChecks } from './checks.ts';
import { FREE, gluten, made } from './invented.ts';

test.each([
  ['checkedFree', ['gluten']],
  ['checkedFoods', [{ allergen: 'gluten', food: 'flour' }]],
])('an assistant can neither give nor take %s, whatever it changes', (path, value) => {
  const recipes = { invented: made(['leeks']) };
  const change = { recipe: 'invented', path, value, reason: '' };
  const { recipes: after, errors } = adaptRecipes(recipes, [change]);
  expect(errors).toHaveLength(1);
  expect(after).toEqual(recipes);
});
test('a new ingredient means nobody has checked it, and taking one out does not', () => {
  const was = made(['leeks', 'salt'], FREE);
  const checked = (path: string, value: unknown) => {
    const changes = [{ recipe: 'invented', path, value, reason: '' }];
    const { invented = was } = adaptRecipes({ invented: was }, changes).recipes;
    return withChecksStillTrue(was, invented).checkedFree;
  };
  expect(checked('ingredients/new', { id: 'new', item: 'stock cube' })).toBeUndefined();
  expect(checked('ingredients/item-0/item', 'soy sauce')).toBeUndefined();
  expect(checked('ingredients/item-0/note', 'in soy sauce')).toBeUndefined();
  expect(checked('ingredients/item-0/quantity', 3)).toEqual(['gluten']);
  expect(checked('ingredients/item-0', null)).toEqual(['gluten']);
});

test('a changed method or choice means nobody has checked it, and a changed time does not', () => {
  const sizes = {
    id: 'size',
    label: 'Size',
    options: [
      { id: 'big', label: 'Big' },
      { id: 'small', label: 'Small' },
    ],
  };
  const fry = { id: 'fry', text: 'Fry the leeks', kind: 'fixed', minutes: 5 } as const;
  const was = made(['leeks'], { ...FREE, steps: [fry], choices: [sizes] });
  const checked = (path: string, value: unknown) => {
    const changes = [{ recipe: 'invented', path, value, reason: '' }];
    const { recipes, errors } = adaptRecipes({ invented: was }, changes);
    expect(errors).toEqual([]);
    return checksStillTrueIn({ invented: was }, recipes)['invented']?.checkedFree;
  };
  const floured = 'Toss the leeks in seasoned wheat flour';
  expect(checked('steps/fry/text', floured)).toBeUndefined();
  expect(checked('steps/fry/detail', [floured])).toBeUndefined();
  expect(checked('steps/fry/endText', floured)).toBeUndefined();
  expect(checked('steps/new', { ...fry, id: 'new', text: floured })).toBeUndefined();
  const topping = { id: 'topping', label: 'Topping', options: [{ id: 'one', label: 'Crumbs' }] };
  expect(checked('choices', [sizes, topping])).toBeUndefined();
  expect(checked('summary', 'Serve on toast')).toBeUndefined();
  expect(checked('ingredients/item-0/amount', 'coated in wheat flour')).toBeUndefined();
  expect(checked('steps/fry/minutes', 8)).toEqual(['gluten']);
});

test('a person can say that a name which looks wrong is not, one food at a time', () => {
  const was = made(['barley sugar', 'rye mints', 'leeks']);
  expect(foodsNaming(was, gluten)).toEqual(['barley sugar', 'rye mints']);
  const half = withCheck(was, 'gluten', true, ['barley sugar']);
  expect(allergenInRecipe(half, gluten)).toMatchObject({
    ...{ status: 'contains', foods: ['rye mints'] },
  });
  const both = withCheck(was, 'gluten', true, ['barley sugar', 'rye mints']);
  expect(allergenInRecipe(both, gluten)).toMatchObject({
    ...{ status: 'free', foods: ['barley sugar', 'rye mints'] },
  });
  expect(allergenInRecipe({ ...both, contains: ['wheat'] }, gluten).status).toBe('contains');
  expect(withCheck(both, 'gluten', false)).toEqual({ ...was, checkedFree: [] });
  expect(withoutChecks(both)).toEqual(was);
});

test('what was said of one food lasts until that food is changed', () => {
  const was = withCheck(made(['barley sugar', 'leeks']), 'gluten', true, ['barley sugar']);
  const after = (path: string, value: unknown) => {
    const changes = [{ recipe: 'invented', path, value, reason: '' }];
    const { recipes, errors } = adaptRecipes({ invented: was }, changes);
    expect(errors).toEqual([]);
    const { invented = was } = checksStillTrueIn({ invented: was }, recipes);
    return allergenInRecipe(invented, gluten).status;
  };
  expect(after('ingredients/item-1/quantity', 3)).toBe('free');
  expect(after('ingredients/new', { id: 'new', item: 'kale' })).toBe('unchecked');
  expect(after('ingredients/item-0/pack', 'another brand')).toBe('contains');
  expect(after('ingredients/new', { id: 'new', item: 'barley sugar', note: 'more' })).toBe(
    'contains',
  );
});

test('taking out the ingredient that had it does not bring an old check back', () => {
  const floury = made(['leeks', 'flour'], FREE);
  const without = { ...floury, ingredients: floury.ingredients.slice(0, 1) };
  expect(allergenInRecipe(withChecksStillTrue(floury, without), gluten).status).toBe('unchecked');
});

test('what is said of one allergen says nothing of another', () => {
  const milk = { ...gluten, id: 'milk', name: 'milk', free: 'milk-free', contains: ['pudding'] };
  const was = made(['Christmas pudding']);
  const foods = ['Christmas pudding'];
  const one = withCheck(was, 'gluten', true, foods);
  expect(allergenInRecipe(one, gluten).status).toBe('free');
  expect(allergenInRecipe(one, milk).status).toBe('contains');
  const both = withCheck(one, 'milk', true, foods);
  expect(allergenInRecipe(both, milk).status).toBe('free');
  expect(withCheck(both, 'milk', false)).toEqual({ ...one, checkedFree: ['gluten'] });
});
