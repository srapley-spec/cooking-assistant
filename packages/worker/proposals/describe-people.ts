import { valueAt, type Household, type RecipeMap } from '@cooking-assistant/core';
import { describeValue } from './describe.ts';
import type { FeedbackChange, PreferenceChange, Shown } from './types.ts';

const VERDICTS = { keep: 'Keep', change: 'Change', note: 'Note' } as const;

/** "example-soup/chop" is a step of the soup; anything else is named by its own recipe. */
function targetName({ target }: FeedbackChange, recipes: RecipeMap): string {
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
  { preference: { who, kind, recipe, option } }: PreferenceChange,
  { people, groups }: Pick<Household, 'people' | 'groups'>,
  recipes: RecipeMap,
): Shown {
  const name = [...people, ...groups].find(({ id }) => id === who)?.name ?? who;
  const choices = Object.values(recipes).flatMap(({ choices = [] }) => choices);
  const choice = choices.find((one) => one.kind === kind && valueAt(one, `options/${option}`));
  const about = recipe ? recipes[recipe]?.name : choice?.label;
  return {
    title: `${name}: ${about ?? describeValue('', kind ?? recipe)}`,
    target: null,
    before: '',
    after: choice?.options.find(({ id }) => id === option)?.label ?? option,
  };
}
