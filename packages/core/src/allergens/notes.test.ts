import { expect, test } from 'vitest';
import type { Recipe } from '../types.ts';
import { absencesOnlyInNotes } from './notes.ts';

const asked = (item: string, note?: string) =>
  absencesOnlyInNotes({
    ingredients: [
      { id: 'salt', item: 'salt' },
      { id: 'one', item, note },
    ],
  } as unknown as Recipe);

test.each([
  ['bread', 'gluten-free', 'gluten-free'],
  ['bread', 'Gluten free, sliced', 'gluten-free'],
  ['wheat flour', 'must be gluten-free', 'gluten-free'],
  ['milk chocolate', 'About 200g. Use a nut-free one.', 'nut-free'],
  ['pesto', 'without nuts', 'nut-free'],
  ['pesto', 'a small jar, with no tree nuts', 'nut-free'],
  ['stock cubes', 'free from gluten', 'gluten-free'],
  ['bread', 'gluten\u2011free', 'gluten-free'],
  ['bread', 'gluten\u2013free', 'gluten-free'],
  ['bread', 'glutenfree', 'gluten-free'],
  ['bread', 'GF', 'gluten-free'],
  ['bread', 'use gluten-free bread, not ordinary', 'gluten-free'],
  ['bread', 'must not contain gluten', 'gluten-free'],
  ['pesto', 'no nuts', 'nut-free'],
  ['milk chocolate', 'milk-free', 'milk-free'],
  ['wheat flour', 'wheat-free', 'wheat-free'],
])('%s with the note "%s" is asked for "%s" in its name', (item, note, said) => {
  expect(asked(item, note)).toEqual([
    {
      path: 'ingredients/1/note',
      message: `the shopping list leaves notes out, so put "${said}" in the ingredient's name`,
    },
  ]);
});

test.each([
  ['gluten-free bread', 'gluten-free, from the freezer aisle'],
  ['nut-free pesto', 'without nuts'],
  ['gluten\u2011free bread', 'gluten-free'],
  ['pesto without nuts', 'nut-free'],
  ['bread', undefined],
  ['apples', 'peeled, without cores'],
  ['peppers', 'without seeds'],
  ['ham', 'trimmed fat free'],
  ['prawns', 'defrosted, free of ice'],
  ['eggs', 'cage-free'],
  ['porridge', 'no milk needed'],
  ['bread', 'no gluten-free ones'],
  ['eggs', 'free-range'],
  ['eggs', 'large free range'],
  ['potatoes', 'feel free to use more'],
  ['potatoes', 'mashed until lump-free'],
  ['cream', 'poured without stirring'],
  ['cream', 'without stirring'],
  ['bread', 'or a gluten-free one'],
  ['bread', 'gluten-free works too'],
  ['bread', 'not gluten-free'],
  ['bread', 'this isn’t gluten-free'],
])('%s with the note "%s" is left alone', (item, note) => {
  expect(asked(item, note)).toEqual([]);
});
