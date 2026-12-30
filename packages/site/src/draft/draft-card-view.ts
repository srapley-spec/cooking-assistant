import type { DraftContent, RecipeMap } from '@cooking-assistant/core';
import { toRecipeView, type RecipeViewModel } from '../recipe/recipe-view-model.ts';
import { recipePath } from '../routes.ts';

/**
 * The draft as the card it will be once saved. A draft may use recipes that are saved already, so
 * those are looked up beside its own. Null when a part cannot be found, because it has gone
 * since, and then only the lines can be shown.
 */
export function toDraftCard(
  { recipe, parts }: DraftContent,
  saved: RecipeMap,
): RecipeViewModel | null {
  const own: RecipeMap = Object.fromEntries([recipe, ...parts].map((one) => [one.id, one]));
  // A part of the draft has no page yet, so its name leads to it on this one.
  const linkTo = (id: string) => (id in own ? `#${id}` : recipePath(id));
  try {
    return toRecipeView(recipe, { ...saved, ...own }, linkTo);
  } catch {
    return null;
  }
}
