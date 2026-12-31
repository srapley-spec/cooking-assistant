import {
  shoppingAcross,
  shoppingList,
  type MealLine,
  type MealsShopping,
  type SpareFood,
} from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { plan, recipes } from '../../../../tests/fixtures/index.ts';
import { forDishes, forMeals, shoppingLeft, toShoppingView } from './shop-view.ts';

const worked = shoppingList(plan, recipes);
const lunch: MealLine[] = worked.ok
  ? worked.lines.map((line) => ({ ...line, have: false, sent: null, held: null, frozen: null }))
  : [];
const leeks = lunch.find(({ id }) => id === 'leeks-count');
if (!leeks) throw new Error('the invented lunch needs leeks');

const listOf = (meals: Record<string, MealLine[]>, spare: SpareFood[] = []): MealsShopping => ({
  meals: [],
  lines: shoppingAcross(
    Object.entries(meals).map(([id, lines]) => ({ plan: id, lines })),
    { spare },
  ),
  spare,
});
const byMeal = forMeals((id) => id);
const view = (...list: Parameters<typeof listOf>) => toShoppingView(listOf(...list), byMeal);
const groupsOf = (...list: Parameters<typeof listOf>) =>
  Object.fromEntries(
    view(...list).groups.map(({ id, rows }) => [id, rows.map(({ text }) => text)]),
  );

test('each thing is to buy, on the list or in the house, and never in two of them', () => {
  const sent = { ...leeks, sent: { quantity: 4.5 } };
  expect(groupsOf({ sat: [leeks] })).toEqual({
    'to-buy': ['4.5 leeks'],
    'on-list': [],
    'in-house': [],
  });
  expect(groupsOf({ sat: [sent] })['on-list']).toEqual(['4.5 leeks']);
  expect(groupsOf({ sat: [sent], sun: [leeks] })).toMatchObject({
    'to-buy': [],
    'on-list': ['9 leeks'],
  });
  expect(groupsOf({ sat: [{ ...sent, have: true }] })['in-house']).toEqual(['4.5 leeks']);
});

test('a line says which meals it is for and how much each needs', () => {
  const detail = (...list: Parameters<typeof listOf>) =>
    view(...list).groups.flatMap(({ rows }) => rows)[0]?.detail;
  expect(detail({ sat: [leeks] })).toBe('For sat');
  expect(detail({ sat: [leeks], sun: [leeks] })).toBe('sat 4.5 · sun 4.5');
  expect(detail({ sat: [leeks], sun: [{ ...leeks, have: true }] })).toBe(
    'sat 4.5 · sun 4.5, in the house',
  );
  const stock = lunch.filter(({ id }) => id === 'stock-ml');
  expect(detail({ sat: stock, sun: stock })).toBe(
    'sat 1700 ml · sun 1700 ml · Sold as: 500ml carton',
  );
});

test('for one meal a line says which of its dishes it is for', () => {
  const list = listOf({ sat: [{ ...leeks, optional: true }] });
  const { groups } = toShoppingView(
    list,
    forDishes((id) => recipes[id]?.name ?? id),
  );
  expect(groups[0]?.rows[0]?.detail).toBe('For Example soup · Optional');
});

test('only what is new is sent, for the meals that still need it, less what is spare', () => {
  const { toSend } = view({
    sat: [{ ...leeks, sent: { quantity: 4.5 } }],
    sun: [{ ...leeks, held: { quantity: 2 } }],
    mon: [{ ...leeks, have: true }],
  });
  expect(toSend).toEqual({
    texts: ['2.5 leeks'],
    lines: [{ plan: 'sun', line: 'leeks-count', quantity: 2.5 }],
    label: 'Add 1 top-up to Reminders',
    notYet: null,
  });
  expect(view({ sat: [leeks] }).toSend.label).toBe('Add 1 new to Reminders');
  expect(view({ sat: [{ ...leeks, have: true }] }).toSend).toMatchObject({
    texts: [],
    lines: [],
    label: 'Nothing new to add to Reminders',
  });
});

test('coming back from the shop covers what was sent, and not a meal that needs more since', () => {
  const sent = { ...leeks, sent: { quantity: 4.5 } };
  const grown = { ...leeks, sent: { quantity: 1 } };
  expect(view({ sat: [leeks] }).bought).toBeNull();
  expect(view({ sat: [grown] }).bought).toBeNull();
  expect(view({ sat: [sent], sun: [grown] }).bought).toEqual({
    lines: [{ plan: 'sat', line: 'leeks-count' }],
    label: 'Back from the shop: the 1 thing on the list is in the house',
  });
});

test('what was sent and is no longer enough says what is on the list and what to add', () => {
  const [, onList] = view({ sat: [{ ...leeks, sent: { quantity: 1 } }] }).groups;
  expect(onList?.rows[0]?.grown).toBe('On the list: 1 leeks. Still to add: 3.5 leeks');
  expect(onList?.hint).toBe('1 needs more');
});

test('the same thing in different units is two lines, one after the other', () => {
  const inGrams = { ...leeks, id: 'leeks-g', unit: 'g', text: '100 g leeks', quantity: 100 };
  const salt = lunch.filter(({ id }) => id === 'salt-some');
  expect(groupsOf({ sat: [leeks, ...salt, inGrams] })['to-buy']).toEqual([
    '4.5 leeks',
    '100 g leeks',
    'salt, to taste',
  ]);
});

test('a line with no amount anywhere says so instead of looking complete', () => {
  const salt = lunch
    .filter(({ id }) => id === 'salt-some')
    .map((line) => ({ ...line, amounts: [] }));
  expect(view({ sat: salt }).groups[0]?.rows[0]?.noAmount).toBe(true);
});

test('what still has to go on a list is counted', () => {
  expect(shoppingLeft(listOf({ sat: lunch }))).toBe(`${lunch.length} to buy`);
  const allHere = lunch.map((line) => ({ ...line, have: true }));
  expect(shoppingLeft(listOf({ sat: allHere }))).toBeNull();
});

test('what may be in the cupboard is apart, and is not sent until somebody has looked', () => {
  const find = { seenOn: '2031-01-02', things: [{ text: 'Bouillon', isDatePast: false }] };
  const stock = lunch.filter(({ id }) => id === 'stock-ml');
  const listWith = (...lines: MealLine[]): MealsShopping => ({
    ...{ meals: [], spare: [] },
    lines: shoppingAcross([{ plan: 'sat', lines }], {
      inCupboard: ({ item }) => (item === 'stock' ? find : null),
    }),
  });
  const { groups, toSend } = toShoppingView(listWith(leeks, ...stock), byMeal);
  expect(groups.map(({ id, rows }) => [id, rows.length])).toEqual([
    ['to-check', 1],
    ['to-buy', 1],
    ['on-list', 0],
    ['in-house', 0],
  ]);
  expect(groups[0]?.rows[0]?.cupboard).toEqual(find);
  expect(toSend).toMatchObject({
    texts: ['4.5 leeks'],
    lines: [{ line: 'leeks-count' }],
    notYet: '1 thing to look for in the cupboard first, not added yet.',
  });
  expect(shoppingLeft(listWith(leeks, ...stock))).toBe('1 to buy');
  expect(shoppingLeft(listWith(...stock))).toBe('1 to check');
  const looked = stock.map((line) => ({ ...line, notInCupboard: true }));
  expect(toShoppingView(listWith(...looked), byMeal)).toMatchObject({
    groups: [{ id: 'to-buy', rows: [{ cupboard: null }] }, {}, {}],
    toSend: { texts: ['1700 ml stock'], notYet: null },
  });
});

test('a line says what is in the freezer, and what a meal is keeping there', () => {
  const offer = { thing: 'one', text: 'Leeks, 6', isMeasured: true };
  const rowOf = (line: MealLine) => {
    const lines = shoppingAcross([{ plan: 'sat', lines: [line] }], { frozenFor: () => offer });
    return toShoppingView({ meals: [], lines, spare: [] }, byMeal).groups.flatMap(
      ({ rows }) => rows,
    )[0];
  };
  expect(rowOf(leeks)).toMatchObject({ frozen: offer, fromFreezer: null });
  expect(rowOf({ ...leeks, frozen: { quantity: 4.5 } })).toMatchObject({
    ...{ inHouse: true, frozen: null },
    fromFreezer: { href: '/freezer/', title: 'From the freezer: 4.5 leeks.' },
  });
});
