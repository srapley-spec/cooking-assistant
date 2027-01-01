/** How much a person said a recipe should make, as the model may be told it. */
import type { HowMuchWanted } from '@cooking-assistant/core';

/** What they have is in their own words, which could name somebody. */
export const howMuchFacts = (
  wanted: HowMuchWanted | undefined,
  hide: (text: string) => string,
): { howMuch?: HowMuchWanted } => {
  if (!wanted) return {};
  return { howMuch: wanted.by === 'people' ? wanted : { ...wanted, item: hide(wanted.item) } };
};
