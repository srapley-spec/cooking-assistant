/** A recipe is public, so a draft that uses a name from People says so before it is saved. */
import type { DraftContent, DraftFlag, Household } from '@cooking-assistant/core';
import { withPaths } from './new-recipes.ts';
import { NOBODY, pseudonyms } from './pseudonyms.ts';

const NAMES_SOMEBODY =
  'This uses a name that is in People. Saved recipes are public, so take it out if it is about them.';

export function namesSomebody(content: DraftContent, household: Household | null): DraftFlag[] {
  const { hide } = pseudonyms(household ?? NOBODY);
  return withPaths(content)
    .map(({ at, recipe }) => ({ at, text: JSON.stringify(recipe) }))
    .filter(({ text }) => hide(text) !== text)
    .map(({ at }) => ({ path: `${at}name`, text: NAMES_SOMEBODY }));
}
