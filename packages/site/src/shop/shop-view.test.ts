import { shoppingList, type PlannedShoppingLine } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { plan, recipes } from '../../../../tests/fixtures/index.ts';
import { toShopView } from './shop-view.ts';

const result = shoppingList(plan, recipes);
const all: PlannedShoppingLine[] = result.ok
  ? result.lines.map((line) => ({ ...line, have: line.id === 'leeks-count' }))
  : [];

test('each thing is under its dish, with what several dishes need first', () => {
  const { groups, summary } = toShopView(all, plan, recipes);
  expect(summary).toBe('For 6 people, with 1 change made.');
  expect(groups[0]).toMatchObject({
    label: 'For more than one dish',
    rows: [{ text: '1700 ml stock', detail: 'Sold as: 500ml carton' }],
  });
  expect(groups[1]?.label).toBe('Example soup');
  expect(groups.flatMap(({ rows }) => rows)).toHaveLength(all.length);
});

test('something that can be left out says so', () => {
  const [line] = all;
  if (!line) throw new Error('the invented list is empty');
  const rows = toShopView([{ ...line, optional: true }], plan, recipes).groups[0]?.rows;
  expect(rows?.[0]?.detail).toContain('Optional');
});

test('only what is still to buy is sent', () => {
  const { toBuy, total } = toShopView(all, plan, recipes);
  expect(toBuy).toHaveLength(total - 1);
  expect(toBuy).not.toContain('4.5 leeks');
});

test('a line with no amount anywhere says so instead of looking complete', () => {
  const salt = all.filter(({ id }) => id === 'salt-some').map((line) => ({ ...line, amounts: [] }));
  const rows = toShopView(salt, plan, recipes).groups.flatMap((group) => group.rows);
  expect(rows.map(({ noAmount }) => noAmount)).toEqual([true]);
});
