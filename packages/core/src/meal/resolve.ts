import { lookup } from '../lookup.ts';
import type { Failed } from '../problem.ts';
import type { Recipe, RecipeMap } from '../types.ts';

/** A recipe with its parts, and theirs, filled in. */
export interface ResolvedRecipe {
  recipe: Recipe;
  /** The recipe ids by which it was reached, from the dish down to this one. */
  path: string[];
  parts: ResolvedRecipe[];
}

export type Resolution = { ok: true; resolved: ResolvedRecipe } | Failed;

const failed = (path: string[], message: string): Failed => ({
  ok: false,
  errors: [{ path: path.join('/'), message }],
});

function resolveAt(path: string[], recipes: RecipeMap): Resolution {
  const id = path.at(-1) ?? '';
  const recipe = lookup(recipes, id);
  if (!recipe) return failed(path, `there is no recipe "${id}"`);
  const parts: ResolvedRecipe[] = [];
  for (const { recipe: part } of recipe.parts ?? []) {
    if (path.includes(part)) return failed(path, `"${part}" contains itself`);
    const inner = resolveAt([...path, part], recipes);
    if (!inner.ok) return inner;
    parts.push(inner.resolved);
  }
  return { ok: true, resolved: { recipe, path, parts } };
}

/** The recipe with its parts expanded in order, or why that cannot be done. */
export const resolveRecipe = (id: string, recipes: RecipeMap): Resolution =>
  resolveAt([id], recipes);

/** The recipe and everything it is made of, parts first. */
export const flatten = <T extends { parts: T[] }>(resolved: T): T[] => [
  ...resolved.parts.flatMap((part) => flatten(part)),
  resolved,
];

/** The recipe as written, for comparing with how this meal has it. */
export const asWritten = (recipe: Recipe, written: RecipeMap): Recipe =>
  lookup(written, recipe.id) ?? recipe;
