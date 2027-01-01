/** How an assistant says what to change in a recipe, saved or not. */
import * as z from 'zod';
import { valueChange } from '../assistant/changes.ts';
import type { Env } from '../env.ts';

export const recipeId = z.string().min(1).max(200);

const { shape } = valueChange;
export const recipeChanges = z
  .array(
    z.object({
      recipe: shape.recipe.describe('The id of the recipe, or of a part of it.'),
      path: shape.path.describe(
        'Where in the recipe, as names and ids joined by "/", for example "steps/roast/minutes" ' +
          'or "ingredients/salt". A list whose items have no id is given whole.',
      ),
      value: shape.value.describe(
        'The new value, of the same kind as the one that was read. An object with a new id adds ' +
          'an ingredient or a step. Null removes what is there.',
      ),
      reason: shape.reason.describe('Why, in one short sentence. Name nobody in it.'),
    }),
  )
  .min(1);

export const HOW_TO_CHANGE =
  'When an ingredient changes, change every step, time and name that would then be wrong. To swap ' +
  'an ingredient, put the new one in the place of the old one, under the same id: the steps that ' +
  'use it then still do. Change each place once, keep ids as they are, and add an ingredient ' +
  'before a step that uses it. Add to `contains` what a new ingredient brings in, such as milk. ' +
  'Never change a probe, a safe minimum or searing, and do not swap one meat, fish or egg for ' +
  'another: that needs its own recipe. Recipes are public, so put nothing about a person in one.';

/** A page of the app, where a person goes on from here. */
export const pageAt = (
  { PUBLIC_ORIGIN = '' }: Env,
  path: string,
  query: Record<string, string>,
): string => `${PUBLIC_ORIGIN}${path}?${new URLSearchParams(query).toString()}`;
