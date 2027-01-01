/** What cannot be made or used in part: a cake in its tin, and an egg. */
import words from '../data/whole-words.json' with { type: 'json' };
import { plain } from '../library/text.ts';
import type { Ingredient, Recipe } from '../types.ts';

/** Equipment is named by its id, so `cake-tin` is read as "cake tin". */
const unhyphenated = (text: string): string => plain(text).replaceAll('-', ' ');

const namesATin = ({ steps }: Recipe): boolean => {
  const said = steps
    .flatMap(({ text, detail = [], equipment = '' }) => [text, ...detail, equipment])
    .map(unhyphenated);
  return words.tins.some((tin) => said.some((text) => text.includes(unhyphenated(tin))));
};

/**
 * Whether it is made in one piece, in a tin and a time that suit only the amounts as written. What
 * the recipe says wins. If it says nothing, a tin that shapes the food is enough.
 */
export const isMadeWhole = (recipe: Recipe): boolean => recipe.madeWhole ?? namesATin(recipe);

/** Counted, and used whole: two halves of an egg cannot go to two people's shares. */
export const isUncut = ({ item, unit }: Ingredient): boolean =>
  unit === undefined &&
  words.uncut.some((one) =>
    plain(item)
      .split(/[^\p{L}]+/u)
      .includes(one),
  );

/** Nobody can use 0.6 of an egg: the nearest whole number, and never none. */
export const inWholes = (ingredient: Ingredient, scaled: number): number =>
  isUncut(ingredient) ? Math.max(1, Math.round(scaled)) : scaled;
