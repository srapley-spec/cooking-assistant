import { expect, test } from 'vitest';
import { categories, recipes } from '../../../../tests/fixtures/index.ts';
import type { Recipe } from '../types.ts';
import {
  asWritten,
  filedAs,
  fileUnder,
  filingNames,
  filingOf,
  listsInUse,
  onTheLists,
} from './filing.ts';

const { 'example-soup': soup = {} as Recipe } = recipes;

test('a name on the lists already is written as it is there, and adds nothing', () => {
  const filed = fileUnder(categories, { typeOfMeal: [' lunch ', 'Lunch'], timeOfYear: ['WINTER'] });
  expect(filed.filing).toEqual({ typeOfMeal: ['Lunch'], timeOfYear: ['Winter'] });
  expect(filed.categories).toBe(categories);
});

test('a new name goes on the end of its own list, once, and the dates of the others stay', () => {
  const filed = fileUnder(categories, {
    typeOfMeal: ['Picnic', 'picnic'],
    timeOfYear: ['Harvest'],
  });
  expect(filed.filing).toEqual({ typeOfMeal: ['Picnic'], timeOfYear: ['Harvest'] });
  expect(filed.categories).toEqual({
    ...categories,
    typeOfMeal: [...categories.typeOfMeal, 'Picnic'],
    timeOfYear: [...categories.timeOfYear, { name: 'Harvest' }],
  });
});

test('a name with nothing in it is not a name', () => {
  const filed = fileUnder(categories, { typeOfMeal: ['  '], timeOfYear: [] });
  expect(filed).toEqual({ filing: { typeOfMeal: [], timeOfYear: [] }, categories });
});

test('a suggestion keeps only what is on the lists', () => {
  const suggested = { typeOfMeal: ['dinner', 'Elevenses'], timeOfYear: ['Harvest'] };
  expect(onTheLists(categories, suggested)).toEqual({ typeOfMeal: ['Dinner'], timeOfYear: [] });
});

test('accents and capitals do not make a new name', () => {
  expect(asWritten(['Entrée'], 'entree')).toBe('Entrée');
});

test('filing changes nothing else, and an empty list is left out', () => {
  const filed = filedAs(soup, { typeOfMeal: [], timeOfYear: ['Winter'] });
  expect(filed).not.toHaveProperty('typeOfMeal');
  expect(filingOf(filed)).toEqual({ typeOfMeal: [], timeOfYear: ['Winter'] });
  expect({ ...filed, typeOfMeal: 0, timeOfYear: 0 }).toEqual({
    ...soup,
    typeOfMeal: 0,
    timeOfYear: 0,
  });
});

test('with no lists of their own, they are what is in use', () => {
  const inUse = listsInUse([
    { typeOfMeal: ['Lunch'], timeOfYear: ['Winter'] },
    { typeOfMeal: ['Lunch', 'Dinner'] },
  ]);
  expect(filingNames(inUse)).toEqual({ typeOfMeal: ['Lunch', 'Dinner'], timeOfYear: ['Winter'] });
});
