import type { BrokenNeed, Household, RecipeMap } from '@cooking-assistant/core';
import { inWords } from '../format/words.ts';

/**
 * What a meal breaks comes first, one line each. Recipes that do not say either way are gathered
 * into one line for each need, because a long list of them would hide the ones that matter.
 */
export function needsInWords(
  needs: readonly BrokenNeed[],
  { people, groups, needs: known }: Household,
  recipes: RecipeMap,
): string[] {
  const broken = needs.filter(({ kind }) => kind !== 'not-recorded');
  const unsaid = Map.groupBy(
    needs.filter(({ kind }) => kind === 'not-recorded'),
    ({ needId, term }) => `${needId}/${term}`,
  );
  const lines = [...unsaid.values()].flatMap((all) => {
    const [first] = all;
    if (!first) return [];
    const name = [...people, ...groups].find(({ id }) => id === first.who)?.name ?? first.who;
    const label = known.find(({ id }) => id === first.needId)?.label ?? first.term;
    const dishes = inWords(all.map(({ recipeId }) => recipes[recipeId]?.name ?? recipeId));
    return [`${name}, ${label.toLowerCase()}: check ${dishes}. Nothing says whether that is safe.`];
  });
  return [...broken.map(({ message }) => message), ...lines];
}
