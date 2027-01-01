import type { Recipe } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { recipe } from '../../../tests/fixtures/invent.ts';
import { prepFlags } from './prep-flags.ts';
import { PROMPTS } from './prompts/index.ts';

const curry = (item: string, text: string): Recipe =>
  recipe('curry', [{ id: 'one', text, kind: 'action', uses: ['food'] }], {
    ingredients: [{ id: 'food', item }],
  });

test('prep that is only in the list of ingredients is pointed out', () => {
  expect(prepFlags(curry('Onion, finely chopped', 'Fry the onion.'), 'parts/0/')).toEqual([
    { path: 'parts/0/ingredients/0', text: 'No step says when to do this: finely chopped.' },
  ]);
});

test.each([
  ['Onion, finely chopped', 'Chop the onion.'],
  ['Potatoes, cut into chunks', 'Peel and slice the potatoes.'],
  ['Chopped tomatoes', 'Stir in the tomatoes.'],
  ['Lamb, two cutlets', 'Fry the lamb.'],
])('%s with "%s" is left alone', (item, text) => {
  expect(prepFlags(curry(item, text), '')).toEqual([]);
});

test('every job that writes a recipe is told to write its prep as steps', () => {
  for (const job of ['invent', 'capture', 'change-recipe'] as const) {
    expect(PROMPTS[job]).toContain('is a step of its own');
    expect(PROMPTS[job]).toContain('never at room temperature');
  }
});

test('every job that writes a recipe is told to say whether its amounts are fixed', () => {
  for (const job of ['invent', 'capture', 'change-draft', 'change-recipe'] as const) {
    expect(PROMPTS[job]).toContain('Set `fixedAmounts` in every recipe');
  }
});
