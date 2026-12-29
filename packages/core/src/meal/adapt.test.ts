import { expect, test } from 'vitest';
import { recipe, timer } from '../../../../tests/fixtures/invent.ts';
import { adaptRecipes } from './adapt.ts';

const cake = recipe('cake', [timer('mix', 5, { uses: ['flour', 'nuts'] }), timer('bake', 30)], {
  ingredients: [
    { id: 'flour', item: 'flour' },
    { id: 'nuts', item: 'walnuts' },
  ],
});
const adapted = (path: string, value: unknown) =>
  adaptRecipes({ cake }, [{ recipe: 'cake', path, value, reason: '' }]);

test('an ingredient that is taken out leaves the steps that used it, by id or by position', () => {
  for (const path of ['ingredients/nuts', 'ingredients/1']) {
    const { recipes, errors } = adapted(path, null);
    expect(errors).toEqual([]);
    expect(recipes['cake']?.ingredients.map(({ id }) => id)).toEqual(['flour']);
    expect(recipes['cake']?.steps.map(({ uses }) => uses)).toEqual([['flour'], undefined]);
  }
  expect(cake.steps[0]?.uses).toEqual(['flour', 'nuts']);
});

test('taking out one that is not there is refused, and a field of one leaves its steps alone', () => {
  expect(adapted('ingredients/eggs', null).errors).toHaveLength(1);
  const { recipes } = adapted('ingredients/nuts/note', null);
  expect(recipes['cake']?.steps[0]?.uses).toEqual(['flour', 'nuts']);
});
