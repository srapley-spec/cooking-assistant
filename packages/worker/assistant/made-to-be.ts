/** What a new recipe says about what people eating cannot have: on the draft, never in the recipe. */
import type { DraftFlag, Recipe } from '@cooking-assistant/core';
import { whoCannotHaveIt, type Eating } from './eating.ts';
import { needsWithoutNames } from './facts.ts';

const MADE_TO_BE = 'Made to be: ';
const NOT_FOR_ALL = 'Not for everybody: ';

/** The draft is private, and the recipe is not. */
export function leftOut({
  mustAvoid,
  mustSuit,
}: ReturnType<typeof needsWithoutNames>): DraftFlag[] {
  const wanted = [...mustAvoid.map((term) => `no ${term}`), ...mustSuit];
  if (wanted.length === 0) return [];
  const text = `${MADE_TO_BE}${wanted.join(', ')}. Only the words of the recipe were checked, so check the packets too.`;
  return [{ path: 'name', text }];
}

/** What to say of it once it has been changed: who cannot have it now, or what it still leaves out. */
export function needsAfter(recipes: Recipe[], eating: Eating): DraftFlag[] {
  const cannot = whoCannotHaveIt(recipes, eating);
  return cannot.length > 0
    ? cannot.map((why) => ({ path: 'name', text: `${NOT_FOR_ALL}${why}` }))
    : leftOut(needsWithoutNames(eating.household, eating.coming));
}

/** Whether a flag is one of these, which a change can make untrue. */
export const isAboutNeeds = ({ text }: DraftFlag): boolean =>
  text.startsWith(MADE_TO_BE) || text.startsWith(NOT_FOR_ALL);
