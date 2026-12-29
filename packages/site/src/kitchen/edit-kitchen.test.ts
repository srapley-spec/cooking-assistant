import { expect, test } from 'vitest';
import { kitchen, recipes } from '../../../../tests/fixtures/index.ts';
import {
  addEquipment,
  describeEquipment,
  removeEquipment,
  setAlsoFor,
  wordsOf,
} from './edit-kitchen.ts';
import { toKitchenView } from './kitchen-view.ts';

const words = { label: ' Big oven ', model: '', notes: ' Hot at the back ', modes: 'fan, , grill' };

test('describing a piece keeps its id and its other facts, and never saves an empty one', () => {
  const [oven] = describeEquipment(kitchen, 'main-oven', words).equipment;
  expect(oven).toEqual({
    id: 'main-oven',
    capacity: 2,
    modes: ['fan', 'grill'],
    label: 'Big oven',
    notes: 'Hot at the back',
  });
  expect(wordsOf({ id: 'main-oven' }).label).toBe('Main oven');
});

test('what a piece also stands in for outlives a new description', () => {
  const standsIn = setAlsoFor(kitchen, 'main-oven', 'grill', true);
  const [oven] = describeEquipment(standsIn, 'main-oven', words).equipment;
  expect(oven?.alsoFor).toEqual(['grill']);
});

test('what recipes ask for is offered until something answers to it', () => {
  const without = removeEquipment(kitchen, 'steamer');
  const missing = (list = without) =>
    toKitchenView(list, recipes, 'hob').missing.map(({ id }) => id);
  expect(missing()).toContain('steamer');
  const standsIn = setAlsoFor(without, 'hob', 'steamer', true);
  expect(missing(standsIn)).not.toContain('steamer');
  expect(toKitchenView(standsIn, recipes, 'hob').open?.standsFor[0]?.id).toBe('steamer');
  expect(setAlsoFor(standsIn, 'hob', 'steamer', false)).toEqual(without);
});

test('a second piece with the same name gets an id of its own', () => {
  expect(addEquipment(kitchen, 'Hob').equipment.at(-1)).toEqual({ id: 'hob-2', label: 'Hob' });
});
