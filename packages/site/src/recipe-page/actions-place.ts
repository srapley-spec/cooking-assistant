/** Where a generated recipe page leaves room for what needs a script. The build and the script share it. */
export interface NamedRecipe {
  id: string;
  name: string;
  madeUp: boolean;
}

/** What the page holds for the script. */
export const placeData = ({ id, name, madeUp }: NamedRecipe) => ({
  'data-recipe': id,
  'data-name': name,
  'data-made-up': String(madeUp),
});

export const ACTIONS_PLACE = 'recipe-actions';

/** What the script reads back from the page. */
export function recipeAt(place: HTMLElement): NamedRecipe {
  const { recipe = '', name = '', madeUp } = place.dataset;
  return { id: recipe, name, madeUp: madeUp === 'true' };
}
