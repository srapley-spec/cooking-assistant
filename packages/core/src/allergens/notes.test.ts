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
  ['bread', 'Gluten free, sliced', 'gluten free'],
  ['wheat flour', 'must be gluten-free', 'gluten-free'],
  ['milk chocolate', 'About 200g. Use a nut-free one.', 'nut-free'],
  ['pesto', 'without nuts', 'without nuts'],
  ['pesto', 'a small jar, with no tree nuts', 'with no tree nuts'],
  ['stock cubes', 'free from gluten', 'free from gluten'],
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
  ['bread', undefined],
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
