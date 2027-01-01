/** How much a person said a recipe should make, as the model may be told it. */
import { howMuchProblems, type HowMuchWanted, type Recipe } from '@cooking-assistant/core';

/** What they have is in their own words, which could name somebody. */
export const howMuchFacts = (
  wanted: HowMuchWanted | undefined,
  hide: (text: string) => string,
): { howMuch?: HowMuchWanted } => {
  if (!wanted) return {};
  return { howMuch: wanted.by === 'people' ? wanted : { ...wanted, item: hide(wanted.item) } };
};

/**
 * What a draft is still held to. Once it has been changed to make another amount, what was asked for
 * at the start is over, and telling the model of it would bring the old amount back.
 */
export const stillWanted = (
  wanted: HowMuchWanted | undefined,
  recipe: Recipe,
): HowMuchWanted | undefined =>
  wanted && howMuchProblems(recipe, wanted).length === 0 ? wanted : undefined;
