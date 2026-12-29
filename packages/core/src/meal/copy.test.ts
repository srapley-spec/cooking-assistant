import { expect, test } from 'vitest';
import { recipe, timer } from '../../../../tests/fixtures/invent.ts';
import type { Recipe } from '../types.ts';
import { asNewRecipe } from './copy.ts';

const named = (id: string, parts: string[], after: string[] = []): Recipe =>
  recipe(id, [timer('make', 5, { after })], {
    name: id.toUpperCase(),
    parts: parts.map((part) => ({ recipe: part })),
  });
const stored = {
  stock: named('stock', []),
  sauce: named('sauce', ['stock'], ['stock/make']),
  herbs: named('herbs', []),
  pie: named('pie', ['sauce', 'herbs'], ['sauce/make', 'herbs/make']),
};
const copiesOf = (id: keyof typeof stored, ...changed: (keyof typeof stored)[]) => {
  const summaries = changed.map((one) => [one, { ...stored[one], summary: 'New.' }]);
  const after = { ...stored, ...(Object.fromEntries(summaries) as Record<string, Recipe>) };
  return asNewRecipe(id, { stored, changed: after }, 'Nut-free pie');
};

test('only the recipe itself is copied when its parts are the same', () => {
  const [pie, ...others] = copiesOf('pie', 'pie');
  expect(others).toEqual([]);
  expect(pie).toEqual({ ...stored.pie, id: 'nut-free-pie', name: 'Nut-free pie', summary: 'New.' });
});

test('a part that changed is copied, with everything between, and followed', () => {
  const [pie, sauce, stock, ...others] = copiesOf('pie', 'stock');
  expect(others).toEqual([]);
  expect(pie?.parts?.map((part) => part.recipe)).toEqual(['sauce-nut-free-pie', 'herbs']);
  expect(pie?.steps[0]?.after).toEqual(['sauce-nut-free-pie/make', 'herbs/make']);
  expect(sauce).toMatchObject({ id: 'sauce-nut-free-pie', name: 'SAUCE (Nut-free pie)' });
  expect(sauce?.steps[0]?.after).toEqual(['stock-nut-free-pie/make']);
  expect(stock).toMatchObject({ id: 'stock-nut-free-pie', summary: 'New.' });
});

test('a part copied before is named after the newest recipe only', () => {
  const sauce = { ...stored.sauce, name: 'SAUCE (PIE)' };
  const changed = { ...stored, sauce: { ...sauce, summary: 'New.' } };
  const [, copy] = asNewRecipe('pie', { stored: { ...stored, sauce }, changed }, 'Nut-free pie');
  expect(copy?.name).toBe('SAUCE (Nut-free pie)');
});

test('an id that is taken is not used again', () => {
  const taken = { ...stored, 'nut-free-pie': named('nut-free-pie', []) };
  const [pie] = asNewRecipe('pie', { stored: taken, changed: taken }, 'Nut-free pie');
  expect(pie?.id).toBe('nut-free-pie-2');
});
