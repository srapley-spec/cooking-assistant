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

/** The words of a food, each so that "bananas" and "banana" are the same. */
export const foodWords = (text: string): string[] =>
  plain(text)
    .split(/[^\p{L}]+/u)
    .filter(Boolean)
    .map((word) => word.replace(/(?<=\p{L}{2})e?s$/u, ''));

const isNamed = (item: string, wanted: string): boolean => {
  const words = foodWords(item);
  return foodWords(wanted).some((word) => words.includes(word));
};

interface Amount {
  quantity: number;
  unit?: string | undefined;
}

/** What sums with decimals can be out by. */
const ROUNDING = 1e-6;

const written = ({ quantity, unit }: Amount): string => [quantity, unit].filter(Boolean).join(' ');

/** 1.5 kg and 1500 g are the same amount. */
const SMALLER: Readonly<Record<string, string>> = { kg: 'g', l: 'ml' };
const PER_SMALLER = 1000;

function isSameAmount(one: Amount, other: Amount): boolean {
  const [a, b] = [one, other].map(({ quantity, unit = '' }) => {
    const smaller = SMALLER[unit];
    return smaller ? { quantity: quantity * PER_SMALLER, unit: smaller } : { quantity, unit };
  });
  return a?.unit === b?.unit && Math.abs((a?.quantity ?? 0) - (b?.quantity ?? 0)) < ROUNDING;
}

type Sized = Extract<HowMuchWanted, { by: 'ingredient' }>;

function ingredientProblems(recipe: Recipe, wanted: Sized): Problem[] {
  const [key] = keyIngredients(recipe);
  if (key?.id !== recipe.keyIngredient || !key || !isNamed(key.item, wanted.item)) {
    const message = `it has to be the id of the ingredient the person called "${wanted.item}", and that ingredient has to be named with the same word`;
    return [{ path: 'keyIngredient', message }];
  }
  if (isSameAmount(key, wanted)) return [];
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
