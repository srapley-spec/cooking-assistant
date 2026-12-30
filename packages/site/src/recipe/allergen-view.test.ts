import type { Recipe } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { categories, recipes } from '../../../../tests/fixtures/index.ts';
import { readFilters, recipesPath } from '../library/filters.ts';
import { renderRecipe } from '../recipe-page/render.tsx';
import {
  canBeMadeIn,
  knownAllergens,
  toAllergenChecks,
  toAllergenTags,
  uncheckedText,
  unsaidText,
} from './allergen-view.ts';

const built = { recipes, categories };
const example = (id: string): Recipe => {
  const recipe = recipes[id];
  if (!recipe) throw new Error(`No invented recipe is called ${id}`);
  return recipe;
};
const soup = example('example-soup');
const claimed = { ...soup, diet: ['vegan', 'gluten-free'] };
const checked = { ...claimed, checkedFree: ['gluten'] };

test('the card, its text copy and its markup agree on what is known', () => {
  const unsaid = renderRecipe(soup, built);
  for (const page of [unsaid.body, unsaid.text]) {
    expect(page).toContain('Not checked for gluten');
    expect(page).toContain('Read the packet for: stock.');
  }
  expect(unsaid.markup).not.toContain('GlutenFreeDiet');
  const said = renderRecipe(checked, built);
  for (const page of [said.body, said.text]) expect(page).toContain('Gluten-free');
  expect(said.markup).toContain('GlutenFreeDiet');
  expect(said.markup).toContain('VeganDiet');
});

test('a claim nobody has checked is said to be one, and not passed on', () => {
  const { body, text, markup } = renderRecipe(claimed, built);
  for (const page of [body, text]) {
    expect(page).toContain('Not checked for gluten');
    expect(page).toContain('The recipe says it is gluten-free, but nobody has checked.');
  }
  expect(markup).not.toContain('GlutenFreeDiet');
});

test('a check an ingredient goes against is not passed on, on the page or to other readers', () => {
  const ingredients = [...soup.ingredients, { id: 'flour', item: 'plain flour' }];
  const { text, markup } = renderRecipe({ ...checked, ingredients }, built);
  expect(text).toContain('Contains gluten. It is in: plain flour.');
  expect(text).not.toMatch(/gluten.free/i);
  expect(markup).not.toContain('GlutenFreeDiet');
});

test('a dish names the parts nobody has checked', () => {
  const roast = { ...example('example-roast'), checkedFree: ['gluten'] };
  const [tag] = toAllergenTags(roast, recipes);
  expect(tag).toMatchObject({ isFree: false, flag: { text: 'Not checked for gluten' } });
  expect(tag?.detail).toContain(`Parts to check: ${example('example-butter').name}.`);
});

test('a person can say it is free only of what they can have checked', () => {
  const canDeclare = (recipe: Recipe) => toAllergenChecks(recipe).map((one) => one.canDeclare);
  expect(canDeclare(soup)).toEqual([true]);
  expect(canDeclare({ ...soup, contains: ['wheat'] })).toEqual([false]);
  const flour = { ...soup, ingredients: [{ id: 'flour', item: 'plain flour' }] };
  expect(toAllergenChecks(flour)).toMatchObject([{ canDeclare: true, named: ['plain flour'] }]);
  expect(toAllergenChecks(example('example-steamed-veg'))).toEqual([]);
});

test('an allergen filter is kept in the address, and one it does not know is no filter', () => {
  const allergen = { id: 'gluten', status: 'free' } as const;
  expect(recipesPath({ allergen })).toContain('allergens=gluten-free');
  expect(readFilters('?allergens=gluten-free').allergen).toEqual(allergen);
  expect(readFilters('?allergens=gluten-unchecked').allergen?.status).toBe('unchecked');
  expect(readFilters('?allergens=luck').allergen).toBeUndefined();
  expect(uncheckedText(allergen, { soup, checked: { ...checked, id: 'checked' } })).toMatch(
    /yet: 1 recipe\.$/,
  );
  expect(uncheckedText(undefined, recipes)).toBeUndefined();
});

test('a row says what is known and leaves out what is not, and the list says what that means', () => {
  const flour = { ...soup, ingredients: [{ id: 'flour', item: 'plain flour' }] };
  expect(knownAllergens(checked, recipes)).toEqual(['Gluten-free']);
  expect(knownAllergens(flour, recipes)).toEqual(['Contains gluten']);
  for (const recipe of [soup, claimed]) {
    expect(knownAllergens(recipe, recipes)).toEqual([]);
    expect(unsaidText([checked, recipe], recipes)).toMatch(/gluten, nobody has checked/);
  }
  expect(unsaidText([checked, flour], recipes)).toBeUndefined();
});

test('a row speaks for the parts of a dish as well as for the dish', () => {
  const dish = { ...example('example-roast'), checkedFree: ['gluten'] };
  const butter = example('example-butter');
  const flour = [{ id: 'flour', item: 'plain flour' }];
  const withPart = (part: Recipe) => ({ ...recipes, [butter.id]: part });
  expect(knownAllergens(dish, withPart(butter))).toEqual([]);
  expect(knownAllergens(dish, withPart({ ...butter, ingredients: flour }))).toEqual([
    'Contains gluten',
  ]);
  expect(knownAllergens(dish, withPart({ ...butter, checkedFree: ['gluten'] }))).toEqual([
    'Gluten-free',
  ]);
});

const floury: Recipe = {
  ...soup,
  ingredients: [...soup.ingredients, { id: 'flour', item: 'plain flour' }],
  canBeMadeFree: [
    {
      allergen: 'gluten',
      swaps: [{ ingredient: 'flour', use: 'cornflour' }],
      notes: ['Use half as much.'],
    },
  ],
};

test('a recipe that can be made without it says so beside what it contains, and how at its foot', () => {
  const { body, text, markup } = renderRecipe(floury, built);
  for (const page of [body, text]) {
    expect(page).toContain('Contains gluten');
    expect(page).toContain('Can be made gluten-free');
    expect(page).toContain('Instead of plain flour, use cornflour.');
    expect(page).toContain('Use half as much.');
    expect(page).toContain('Read the packet for: stock.');
    expect(page).toContain('As written it contains gluten, so do all of this.');
  }
  expect(body).toContain('href="#example-soup-gluten-free"');
  expect(body).toContain('id="example-soup-gluten-free"');
  expect(markup).not.toContain('GlutenFreeDiet');
  expect(canBeMadeIn(floury, recipes).map(({ text: words }) => words)).toEqual([
    'Can be made gluten-free',
  ]);
  expect(canBeMadeIn(soup, recipes)).toEqual([]);
});

test('a way that no longer covers everything is not shown, and says why where it can be put right', () => {
  const ingredients = [...floury.ingredients, { id: 'beer', item: 'beer' }];
  const stale = { ...floury, ingredients };
  expect(renderRecipe(stale, built).body).not.toContain('Can be made gluten-free');
  expect(toAllergenChecks(stale)[0]).toMatchObject({
    canAsk: true,
    gap: 'How to make it gluten-free is not shown, because it leaves gluten in: beer.',
  });
  expect(toAllergenChecks(floury)[0]).toMatchObject({ canAsk: false, gap: undefined });
  expect(toAllergenChecks(soup)[0]).toMatchObject({ canAsk: false });
});
