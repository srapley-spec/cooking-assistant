import type { Household, RecipeMap } from '@cooking-assistant/core';
import type { FeedbackChange, PreferenceChange, Shown } from './types.ts';

const VERDICTS = { keep: 'Keep', change: 'Change', note: 'Note' } as const;

/** "example-soup/chop" is a step of the soup; anything else is named by its own recipe. */
function targetName({ target }: FeedbackChange, recipes: RecipeMap): string {
  if (!target) return 'the whole meal';
  const recipe = recipes[target.id] ?? recipes[target.id.split('/').at(-2) ?? ''];
  return recipe?.name ?? target.id;
}

export const describeFeedback = (change: FeedbackChange, recipes: RecipeMap): Shown => ({
  title: `${VERDICTS[change.verdict]}: ${targetName(change, recipes)}`,
  target: change.target,
  before: '',
  after: change.text,
});

export function describePreference(
  { preference: { who, kind, option } }: PreferenceChange,
  { people, groups }: Pick<Household, 'people' | 'groups'>,
  recipes: RecipeMap,
): Shown {
  const person = [...people, ...groups].find(({ id }) => id === who);
  const choice = Object.values(recipes)
    .flatMap(({ choices = [] }) => choices)
    .find((one) => one.kind === kind && one.options.some(({ id }) => id === option));
  const chosen = choice?.options.find(({ id }) => id === option);
  return {
    title: `${person?.name ?? who}: ${choice?.label ?? kind}`,
    target: null,
    before: '',
    after: chosen?.label ?? option,
  };
}
