/** What has to be true of a recipe or menu before it is saved. */
import {
  under,
  validateMenu,
  validateRecipe,
  type Menu,
  type Problem,
  type Recipe,
} from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import type { Library } from './library.ts';
import { privacyProblems } from './privacy.ts';
import { asFile, type Change } from './save.ts';

/** Whether the document has to be new, or has to be there already. */
export type Saving = 'new' | 'existing';

const has = (record: object, id: string) => Object.hasOwn(record, id);

function requireState(kind: string, known: object, id: string, saving: Saving) {
  if (saving === 'new' && has(known, id)) {
    throw new ApiError('conflict', `There is already a ${kind} called ${id}.`);
  }
  if (saving === 'existing' && !has(known, id)) {
    throw new ApiError('not-found', `There is no such ${kind}.`);
  }
}

function refuse(kind: string, errors: Problem[]) {
  if (errors.length > 0) throw new ApiError('invalid', `The ${kind} is not right yet.`, errors);
}

export interface NamedRecipe {
  /** Where the recipe is in what was sent, for the errors. */
  at: string;
  recipe: unknown;
}

const idOf = (document: unknown): string =>
  typeof document === 'object' && document !== null && 'id' in document
    ? String(document.id)
    : '';

/** Everything wrong with some recipes that are to be stored together, parts included. */
export function recipeProblems(sent: NamedRecipe[], { recipes, foodSafety }: Library): Problem[] {
  const together = Object.fromEntries(sent.map(({ recipe }) => [idOf(recipe), recipe as Recipe]));
  const context = { recipes: { ...recipes, ...together }, foodSafety };
  const own = sent.flatMap(({ at, recipe }) =>
    under(at, [...validateRecipe(recipe, context).errors, ...privacyProblems(recipe)]),
  );
  if (own.length > 0) return own;
  // A dish names steps of its parts, so changing a part can break a dish nobody touched.
  const users = Object.values(recipes).filter(
    ({ id, parts = [] }) => !has(together, id) && parts.some((part) => has(together, part.recipe)),
  );
  return users.flatMap(({ id, ...rest }) =>
    under(`used-in/${id}`, validateRecipe({ id, ...rest }, context).errors),
  );
}

export function recipeChange(library: Library, sent: NamedRecipe[], saving: Saving): Change {
  const ids = sent.map(({ recipe }) => idOf(recipe));
  if (new Set(ids).size < ids.length) {
    throw new ApiError('invalid', 'Two of these recipes have the same id.');
  }
  refuse('recipe', recipeProblems(sent, library));
  for (const id of ids) requireState('recipe', library.recipes, id, saving);
  const recipes = sent.map(({ recipe }) => recipe as Recipe);
  return {
    summary: `${saving === 'new' ? 'Add' : 'Change'} recipe: ${recipes[0]?.name ?? ''}`,
    files: recipes.map((recipe) => asFile(`recipes/${recipe.id}.json`, recipe)),
  };
}

export function menuChange(library: Library, sent: unknown, saving: Saving): Change {
  refuse('menu', [
    ...validateMenu(sent, { recipes: library.recipes }).errors,
    ...privacyProblems(sent),
  ]);
  const menu = sent as Menu;
  requireState('menu', library.menus, menu.id, saving);
  return {
    summary: `${saving === 'new' ? 'Add' : 'Change'} menu: ${menu.name}`,
    files: [asFile(`menus/${menu.id}.json`, menu)],
  };
}
