/** Where a generated recipe page leaves room for what needs a script. The build and the script share it. */
export interface NamedRecipe {
  id: string;
  name: string;
  cooked: boolean;
  madeUp: boolean;
}

/** What the page holds for the script. */
export const placeData = ({ id, name, cooked, madeUp }: NamedRecipe) => ({
  'data-recipe': id,
  'data-name': name,
  'data-cooked': String(cooked),
  'data-made-up': String(madeUp),
});

export const ACTIONS_PLACE = 'recipe-actions';

/** What the script reads back from the page. */
export function recipeAt(place: HTMLElement): NamedRecipe {
  const { recipe = '', name = '', cooked, madeUp } = place.dataset;
  return { id: recipe, name, cooked: cooked === 'true', madeUp: madeUp === 'true' };
}
