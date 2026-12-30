import type { FoundPicture } from '../catalogue/catalogue.ts';

/** Where a generated recipe page leaves room for what needs a script. The build and the script share it. */
export interface NamedRecipe {
  id: string;
  name: string;
  madeUp: boolean;
  /** Which colour its tile is, if it is filed under a type of meal. */
  tone: number | null;
  /** That type of meal, for the tab above its picture. */
  meal: string | null;
  /** The public picture on it, if there is one. */
  found: FoundPicture | null;
}

/** What the page holds for the script. */
export const placeData = ({ id, name, madeUp, tone, meal, found }: NamedRecipe) => ({
  'data-recipe': id,
  'data-name': name,
  'data-made-up': String(madeUp),
  ...(tone !== null && { 'data-tone': String(tone) }),
  ...(meal !== null && { 'data-meal': meal }),
  ...(found !== null && { 'data-found': JSON.stringify(found) }),
});

export const ACTIONS_PLACE = 'recipe-actions';

/** What the script reads back from the page. */
export function recipeAt(place: HTMLElement): NamedRecipe {
  const { recipe = '', name = '', madeUp, tone, meal = null, found } = place.dataset;
  const picture = found === undefined ? null : (JSON.parse(found) as FoundPicture);
  const filed = { tone: tone ? Number(tone) : null, meal };
  return { id: recipe, name, madeUp: madeUp === 'true', found: picture, ...filed };
}
