/** Where a generated recipe page leaves room for what needs a script. The build and the script share it. */
export interface NamedRecipe {
  id: string;
  name: string;
}

export const ACTIONS_PLACE = 'recipe-actions';

/** What the script reads back from the page. */
export function recipeAt(place: HTMLElement): NamedRecipe {
  const { recipe = '', name = '' } = place.dataset;
  return { id: recipe, name };
}
