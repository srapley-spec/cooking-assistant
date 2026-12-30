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
  ['bread', 'without rye', 'rye-free'],
  ['bread', 'barley-free', 'barley-free'],
  ['bread', 'oat-free', 'oat-free'],
  ['bread', 'gf', 'gluten-free'],
  ['bread', 'Important: gluten-free', 'gluten-free'],
  ['bread', 'no crusts and gluten-free', 'gluten-free'],
  ['bread', 'not sliced but gluten-free', 'gluten-free'],
  ['bread', 'non-dairy gluten-free', 'gluten-free'],
  ['non-gluten-free bread', 'gluten-free', 'gluten-free'],
  ['bread, not gluten-free', 'gluten-free', 'gluten-free'],
  ['stock', 'prawn-free', 'prawn-free'],
  ['muesli', 'macadamia-free', 'macadamia-free'],
  ['dried apricots', 'sulphur dioxide free', 'sulphur dioxide-free'],
  ['bread', 'without sesame seeds', 'sesame seed-free'],
  ['stock cubes', 'onion-free', 'onion-free'],
  ['baked beans', 'no added sugar', 'no added sugar'],
  ['baked beans in no added sugar sauce', 'sugar-free', 'sugar-free'],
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
  ['plant-based gluten-free sausages', 'gluten-free'],
  ['instant gluten-free oats', 'gluten-free'],
  ['no salt gluten-free crackers', 'gluten-free'],
  ['non-dairy gluten-free ice cream', 'gluten-free'],
  ['not too sweet gluten-free granola', 'gluten-free'],
  ['no added sugar baked beans', 'no added sugar'],
  ['sugar-free baked beans', 'no added sugar'],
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
  ['bread', 'does not have to be gluten-free'],
  ['bread', 'doesn’t need to be gluten-free'],
  ['bread', 'needn’t be gluten-free'],
  ['bread', 'non-gluten-free'],
  ['bread', 'no need for it to be gluten-free'],
  ['a box', 'eggs free range'],
  ['bread', 'this isn’t gluten-free'],
])('%s with the note "%s" is left alone', (item, note) => {
  expect(asked(item, note)).toEqual([]);
});

test('every kind of allergen that has to be declared in the UK is asked about', () => {
  const declared =
    'celery, gluten, crustacean, egg, fish, lupin, milk, mollusc, mustard, peanut, sesame, soya, sulphite, nut';
  for (const one of declared.split(', ')) {
    expect(asked('a packet', `${one}-free`), one).toHaveLength(1);
    expect(asked('a packet', `without ${one}s`), one).toHaveLength(1);
  }
});
