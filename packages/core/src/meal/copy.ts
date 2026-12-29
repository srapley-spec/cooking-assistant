import { newId } from '../ids.ts';
import { lookup } from '../lookup.ts';
import type { Recipe, RecipeMap } from '../types.ts';
import { flatten, resolveRecipe } from './resolve.ts';

const withoutEnd = (words: string, end: string) =>
  words.endsWith(end) ? words.slice(0, -end.length) : words;

/** The recipe with its own id, and every mention of a part that has been copied following it. */
function copied(recipe: Recipe, ids: ReadonlyMap<string, string>): Recipe {
  const idNow = (id: string) => ids.get(id) ?? id;
  const following = (reference: string) => {
    const [part = '', step] = reference.split('/');
    return step === undefined ? reference : `${idNow(part)}/${step}`;
  };
  return {
    ...recipe,
    id: idNow(recipe.id),
    ...(recipe.parts && {
      parts: recipe.parts.map((part) => ({ ...part, recipe: idNow(part.recipe) })),
    }),
    steps: recipe.steps.map((step) =>
      step.after ? { ...step, after: step.after.map(following) } : step,
    ),
  };
}

/**
 * A recipe as a new one, which comes first, then a copy of each part that differs from the one
 * stored, so that nothing stored has to change. A part that is the same is shared, never copied.
 */
export function asNewRecipe(
  id: string,
  { stored, changed }: { stored: RecipeMap; changed: RecipeMap },
  name: string,
): Recipe[] {
  const resolution = resolveRecipe(id, changed);
  if (!resolution.ok) return [];
  // A part copied for this recipe before is named after it, and now after the new one instead.
  const before = ` (${resolution.resolved.recipe.name})`;
  const ids = new Map<string, string>();
  const copies = new Map<string, Recipe>();
  // Parts come before whatever is made of them.
  for (const { recipe } of flatten(resolution.resolved)) {
    const isStored = JSON.stringify(recipe) === JSON.stringify(lookup(stored, recipe.id));
    const isMadeOfCopies = recipe.parts?.some((part) => ids.has(part.recipe));
    if (copies.has(recipe.id) || (recipe.id !== id && isStored && !isMadeOfCopies)) continue;
    const called = recipe.id === id ? name : `${withoutEnd(recipe.name, before)} (${name})`;
    ids.set(recipe.id, newId(called, [...Object.keys(stored), ...ids.values()]));
    copies.set(recipe.id, { ...recipe, name: called });
  }
  return [...copies.values()].reverse().map((recipe) => copied(recipe, ids));
}
