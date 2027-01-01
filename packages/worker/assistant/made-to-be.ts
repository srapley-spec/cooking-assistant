/** What a new recipe says about what people eating cannot have: on the draft, never in the recipe. */
import type { DraftFlag, Recipe } from '@cooking-assistant/core';
import { whoCannotHaveIt, type Eating } from './eating.ts';
import type { needsWithoutNames } from './facts.ts';

const NOT_FOR_ALL = 'Not for everybody: ';

/** The draft is private, and the recipe is not. */
export function leftOut({
  mustAvoid,
  mustSuit,
}: ReturnType<typeof needsWithoutNames>): DraftFlag[] {
  const wanted = [...mustAvoid.map((term) => `no ${term}`), ...mustSuit];
  if (wanted.length === 0) return [];
  const text = `Made to be: ${wanted.join(', ')}. Only the words of the recipe were checked, so check the packets too.`;
  return [{ path: 'name', text }];
}

/** Who cannot have it, once it has been changed. */
export const unsuited = (recipes: Recipe[], eating: Eating): DraftFlag[] =>
  whoCannotHaveIt(recipes, eating).map((why) => ({ path: 'name', text: `${NOT_FOR_ALL}${why}` }));

export const saysWhoCannot = ({ text }: DraftFlag): boolean => text.startsWith(NOT_FOR_ALL);
