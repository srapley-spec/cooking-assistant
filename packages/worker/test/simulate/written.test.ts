/** The invented recipes are written as a recipe should be, so a simulated cook's faults are the app's. */
import { followProblems } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { kitchen } from '../../../../tests/fixtures/index.ts';
import { recipes } from './meals.ts';

test.each(recipes)('the simulated recipe $id leaves a cook nothing to guess', (recipe) => {
  expect(followProblems(recipe, kitchen)).toEqual([]);
});
