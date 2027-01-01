/** What a new recipe was made to leave out: said on the draft, and never in the recipe. */
import type { DraftFlag } from '@cooking-assistant/core';
import type { needsWithoutNames } from './facts.ts';

const MADE_TO_BE = 'Made to be: ';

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

/** Whether a flag says what somebody at home cannot eat, which is for the app and nobody else. */
export const saysWhatToAvoid = ({ text }: DraftFlag): boolean => text.startsWith(MADE_TO_BE);
