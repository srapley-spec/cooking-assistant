/** What a person said about how much a recipe nobody has written yet should make. */
import { keyIngredients } from '../meal/how-much.ts';
import { plain } from '../library/text.ts';
import type { Problem } from '../problem.ts';
import type { Recipe } from '../types.ts';

/** Enough for so many people, or as much as what there is of one ingredient makes. */
export type HowMuchWanted =
  | { by: 'people'; people: number }
  | {
      by: 'ingredient';
      /** In the person's own words, such as "ripe bananas". */
      item: string;
      quantity: number;
      /** A real unit only, such as g. Left out for a count. */
      unit?: string | undefined;
    };

/** "Bananas" and "banana" are the same thing. */
const wordsIn = (text: string): string[] =>
  plain(text)
    .split(/[^\p{L}]+/u)
    .filter(Boolean)
    .map((word) => word.replace(/(?<=\p{L}{2})e?s$/u, ''));

const isNamed = (item: string, wanted: string): boolean => {
  const words = wordsIn(item);
  return wordsIn(wanted).some((word) => words.includes(word));
};

const written = ({ quantity, unit }: { quantity: number; unit?: string | undefined }): string =>
  [quantity, unit].filter(Boolean).join(' ');

type Sized = Extract<HowMuchWanted, { by: 'ingredient' }>;

function ingredientProblems(recipe: Recipe, wanted: Sized): Problem[] {
  const [key] = keyIngredients(recipe);
  if (key?.id !== recipe.keyIngredient || !key || !isNamed(key.item, wanted.item)) {
    const message = `it has to be the id of the ingredient the person called "${wanted.item}", and that ingredient has to be named with the same word`;
    return [{ path: 'keyIngredient', message }];
  }
  if (key.quantity === wanted.quantity && key.unit === wanted.unit) return [];
  const message = `it has to be exactly ${written(wanted)}, with everything else to match`;
  return [{ path: `ingredients/${key.id}`, message }];
}

/**
 * What in a new recipe does not fit what the person said, in words its writer can act on. A recipe
 * sized by an ingredient keeps those amounts, so that whoever eats it does not change them.
 */
export function howMuchProblems(recipe: Recipe, wanted: HowMuchWanted): Problem[] {
  if (wanted.by === 'people') {
    const { people } = wanted;
    const message = `it has to serve ${people}, with amounts to match`;
    return recipe.serves === people ? [] : [{ path: 'serves', message }];
  }
  const message = 'it has to be true, because the person gave an amount';
  const loose = recipe.fixedAmounts === true ? [] : [{ path: 'fixedAmounts', message }];
  return [...ingredientProblems(recipe, wanted), ...loose];
}
