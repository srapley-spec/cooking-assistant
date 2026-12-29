/** What has to be true of a recipe or menu before it is saved. */
import {
  allergenInRecipe,
  ALLERGENS,
  filedAs,
  fileUnder,
  filingOf,
  isAllSeen,
  under,
  validateMenu,
  validateRecipe,
  withChecksStillTrue,
  type Declaration,
  type Filing,
  type Menu,
  type Problem,
  type Recipe,
} from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import { refuseProblems } from '../api/refuse.ts';
import type { NewFile } from '../adapters/github.ts';
import { CATEGORIES, type Library } from './library.ts';
import { privacyProblems } from './privacy.ts';
import { asFile, type Change } from './save.ts';

/** Whether the document has to be new, or has to be there already. */
export type Saving = 'new' | 'existing';

const has = (record: object, id: string) => Object.hasOwn(record, id);

const noSuch = (kind: string) => new ApiError('not-found', `There is no such ${kind}.`);

function requireState(kind: string, known: object, id: string, saving: Saving) {
  if (saving === 'new' && has(known, id)) {
    throw new ApiError('conflict', `There is already a ${kind} called ${id}.`);
  }
  if (saving === 'existing' && !has(known, id)) {
    throw noSuch(kind);
  }
}

export interface NamedRecipe {
  /** Where the recipe is in what was sent, for the errors. */
  at: string;
  recipe: unknown;
}

const idOf = (document: unknown): string =>
  typeof document === 'object' && document !== null && 'id' in document ? String(document.id) : '';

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

/**
 * Documents a person has agreed to, as files. A name they are filed under that the lists do not have
 * is added to the lists in the same commit, so nothing is ever filed where it cannot be found.
 */
export function toFiles(
  library: Library,
  folder: 'recipes' | 'menus',
  documents: (Recipe | Menu)[],
): NewFile[] {
  let { categories } = library;
  const files = documents.map((document) => {
    const filed = fileUnder(categories, filingOf(document));
    ({ categories } = filed);
    return asFile(`${folder}/${document.id}.json`, filedAs(document, filed.filing));
  });
  if (categories === library.categories) return files;
  if (library.areCategoriesBroken) {
    const message = `${CATEGORIES} in the recipe store has a mistake in it, so no new name can be added until it is put right`;
    throw new ApiError('invalid', 'That name cannot be added yet.', [
      { path: CATEGORIES, message },
    ]);
  }
  return [...files, asFile(CATEGORIES, categories)];
}

function stored({ recipes }: Library, id: string): Recipe {
  const recipe = has(recipes, id) ? recipes[id] : undefined;
  if (!recipe) throw noSuch('recipe');
  return recipe;
}

const isSame = (one: string, other: string) =>
  one.localeCompare(other, 'en-GB', { sensitivity: 'base' }) === 0;

/** A check is of what was on the screen, and never of a recipe that says it has the allergen. */
function refuseUntrueCheck(recipe: Recipe, { entry, seen = [] }: Declaration) {
  const allergen = ALLERGENS.find(({ id }) => id === entry);
  if (!allergen) {
    throw new ApiError('invalid', 'That is not an allergen the app keeps track of.');
  }
  if (!isAllSeen(recipe, seen)) {
    throw new ApiError('conflict', 'The recipe has changed since it was shown.');
  }
  const { status, foods } = allergenInRecipe(recipe, allergen);
  if (status === 'contains') {
    throw new ApiError('invalid', `This recipe has ${allergen.name} in it: ${foods.join(', ')}`);
  }
}

/** Puts one entry on a list of what a stored recipe contains or suits, or takes one off. */
export function declaredChange(library: Library, id: string, declared: Declaration): Change {
  const { list, entry, on } = declared;
  const before = stored(library, id);
  const entries = before[list] ?? [];
  if (list === 'checkedFree' && on) refuseUntrueCheck(before, declared);
  const isThere = entries.some((one) => isSame(one, entry));
  if (!on && !isThere) throw noSuch('entry');
  const added = isThere ? entries : [...entries, entry];
  const recipe = withChecksStillTrue(before, {
    ...before,
    [list]: on ? added : entries.filter((one) => !isSame(one, entry)),
  });
  refuseProblems('The recipe cannot say that.', recipeProblems([{ at: '', recipe }], library));
  return {
    summary: `Change what recipe contains or suits: ${recipe.name}`,
    files: toFiles(library, 'recipes', [recipe]),
  };
}

/** Files a stored recipe elsewhere, as it is stored now. Nothing else about it can change. */
export function filingChange(library: Library, id: string, filing: Filing): Change {
  const recipe = stored(library, id);
  refuseProblems('This cannot be filed there.', privacyProblems(filing));
  return {
    summary: `File recipe: ${recipe.name}`,
    files: toFiles(library, 'recipes', [filedAs(recipe, filing)]),
  };
}

export function recipeChange(library: Library, sent: NamedRecipe[], saving: Saving): Change {
  const ids = sent.map(({ recipe }) => idOf(recipe));
  if (new Set(ids).size < ids.length) {
    throw new ApiError('invalid', 'Two of these recipes have the same id.');
  }
  refuseProblems('The recipe is not right yet.', recipeProblems(sent, library));
  for (const id of ids) requireState('recipe', library.recipes, id, saving);
  const recipes = sent.map(({ recipe }) => recipe as Recipe);
  return {
    summary: `${saving === 'new' ? 'Add' : 'Change'} recipe: ${recipes[0]?.name ?? ''}`,
    files: toFiles(library, 'recipes', recipes),
  };
}

export function menuChange(library: Library, sent: unknown, saving: Saving): Change {
  refuseProblems('The menu is not right yet.', [
    ...validateMenu(sent, { recipes: library.recipes }).errors,
    ...privacyProblems(sent),
  ]);
  const menu = sent as Menu;
  requireState('menu', library.menus, menu.id, saving);
  return {
    summary: `${saving === 'new' ? 'Add' : 'Change'} menu: ${menu.name}`,
    files: toFiles(library, 'menus', [menu]),
  };
}
