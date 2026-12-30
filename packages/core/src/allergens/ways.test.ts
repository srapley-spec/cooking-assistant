/** How a recipe can be made without an allergen, and that it never counts as being without it. */
import { expect, test } from 'vitest';
import { browse } from '../library/browse.ts';
import { needsBrokenBy } from '../people/needs.ts';
import type { Household, Recipe } from '../types.ts';
import { allergenInDish } from './allergens.ts';
import { gluten, made } from './invented.ts';
import { forReadingOut } from './read-out.ts';
import { sayDishWay, sayWay, wayIn, wayInDish, wayProblems, withWaysThatWork } from './ways.ts';

type Swaps = NonNullable<Recipe['canBeMadeFree']>[number]['swaps'];
const saying = (items: string[], swaps: Swaps, over: Partial<Recipe> = {}): Recipe =>
  made(items, { canBeMadeFree: [{ allergen: 'gluten', swaps }], ...over });
const swap = (index: number, use?: string) => ({
  ingredient: `item-${index}`,
  ...(use && { use }),
});

const cake = saying(['plain flour', 'eggs', 'beer'], [swap(0, 'gluten-free plain flour'), swap(2)]);

test('every ingredient that has it is swapped or left out', () => {
  const way = wayInDish(cake, {}, gluten)?.ways[0];
  expect(way && sayWay(way)).toEqual([
    'Instead of plain flour, use gluten-free plain flour.',
    'Leave out: beer.',
  ]);
});

test.each<[string, Recipe, string[]]>([
  [
    'an ingredient is not covered',
    saying(['plain flour', 'beer'], [swap(0, 'cornflour')]),
    ['beer'],
  ],
  ['what is used instead has it too', saying(['couscous'], [swap(0, 'barley')]), ['barley']],
  [
    'one of two swaps for the same ingredient has it',
    saying(['plain flour'], [swap(0, 'cornflour'), swap(0, 'barley flour')]),
    ['barley flour'],
  ],
  [
    'the recipe lists it and the swap is for something else',
    saying(['soy sauce', 'leeks'], [swap(1, 'kale')], { contains: ['gluten'] }),
    ['gluten'],
  ],
  ['the only swap is for something that is gone', saying(['flour'], [swap(7, 'rice')]), ['flour']],
])('it is no way at all when %s', (_, recipe, gaps) => {
  expect(wayIn(recipe, gluten)?.gaps).toEqual(gaps);
  expect(wayInDish(recipe, {}, gluten)).toBeUndefined();
  expect(wayProblems(recipe)).not.toEqual([]);
  expect(withWaysThatWork(recipe)).not.toHaveProperty('canBeMadeFree');
});

test('nothing is said on a recipe that does not have it', () => {
  const soup = saying(['leeks'], [swap(0, 'onions')]);
  expect(wayInDish(soup, {}, gluten)).toBeUndefined();
  expect(wayProblems(soup)[0]?.message).toContain('nothing in it has gluten');
  expect(wayProblems({ ...cake, canBeMadeFree: [{ allergen: 'x', swaps: [swap(0)] }] })).toEqual([
    { path: 'canBeMadeFree/0', message: '"x" is not an allergen the app keeps track of' },
  ]);
});

test('packets that have to be read are named, whether swapped in or there already', () => {
  const stew = saying(['beer', 'stock cube'], [swap(0, 'gluten-free beer')]);
  expect(wayInDish(stew, {}, gluten)?.check).toEqual(['stock cube']);
});

test('what the recipe itself lists is never dropped in silence', () => {
  const buns = saying(['plain flour', 'bao shells'], [swap(0, 'rice flour')], {
    contains: ['wheat', 'milk'],
  });
  const way = wayInDish(buns, {}, gluten);
  expect(way && sayDishWay(buns, way)).toEqual([
    'Instead of plain flour, use rice flour.',
    'The recipe lists wheat, so make sure that nothing else in it has any.',
  ]);
});

test('read aloud, it says the packets to read and the parts nobody has checked', () => {
  const gravy = { ...made(['stock cube']), id: 'gravy', name: 'Gravy' };
  const pie = saying(['flour'], [swap(0, 'cornflour')], { parts: [{ recipe: 'gravy' }] });
  expect(forReadingOut(pie, { gravy }).allergens[0]?.canBeMadeWithout).toEqual([
    'Instead of flour, use cornflour.',
    'Read the packet for: stock cube.',
    'Parts nobody has checked: Gravy.',
  ]);
});

test('a dish can be made without it only if every part that has it can', () => {
  const sauce = { ...made(['flour']), id: 'sauce', name: 'Sauce' };
  const dish = { ...cake, parts: [{ recipe: 'sauce' }] };
  expect(wayInDish(dish, { sauce }, gluten)).toBeUndefined();
  const thickened = {
    ...sauce,
    canBeMadeFree: [{ allergen: 'gluten', swaps: [swap(0, 'cornflour')] }],
  };
  const found = wayInDish(dish, { sauce: thickened }, gluten);
  expect(found?.ways.map(({ recipe }) => recipe.name).toSorted()).toEqual(['Invented', 'Sauce']);
});

test('the recipe still contains it: in the filter, for whoever cannot have it, and read aloud', () => {
  expect(allergenInDish(cake, {}, gluten).status).toBe('contains');
  const listed = browse(
    { recipes: { invented: cake }, menus: {} },
    { allergen: { id: 'gluten', status: 'free' } },
  );
  expect(listed.recipes).toEqual([]);
  const household = {
    ...{ v: 1, people: [{ id: 'robin', name: 'Robin' }], groups: [] },
    needs: [{ id: 'n', who: 'robin', avoid: ['gluten'] }],
  } as unknown as Household;
  const [broken] = needsBrokenBy([cake], { household });
  expect(broken).toMatchObject({ kind: 'contains' });
  expect(broken?.message).toContain('It can be made gluten-free: the recipe says how.');
  const { canBeMadeFree, ...plain } = cake;
  expect(canBeMadeFree).toBeDefined();
  expect(needsBrokenBy([plain], { household })[0]?.message).not.toContain('can be made');
  const short = { ...cake, canBeMadeFree: [{ allergen: 'gluten', swaps: [swap(2)] }] };
  expect(needsBrokenBy([short], { household })[0]?.message).not.toContain('can be made');
  const read = forReadingOut(cake, {});
  expect(read).not.toHaveProperty('canBeMadeFree');
  expect(read.allergens[0]).toMatchObject({ status: 'contains' });
  expect(read.allergens[0]?.canBeMadeWithout).toHaveLength(2);
});
