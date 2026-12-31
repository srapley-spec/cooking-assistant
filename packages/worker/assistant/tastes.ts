/** How the people eating like their food, without saying who likes what. */
import {
  preferencesThatCount,
  type Choice,
  type DraftContent,
  type Preference,
  type Problem,
  type RecipeMap,
} from '@cooking-assistant/core';
import type { Eating } from './eating.ts';
import { NOT_SAVED } from './past-meals.ts';
import { withPaths } from './new-recipes.ts';

type Option = Pick<Choice['options'][number], 'id' | 'label'>;

/** About one kind of thing, such as how vegetables are done, or about one recipe by its name. */
export interface Taste {
  kind?: string;
  recipe?: string;
  options: Option[];
}

const choicesFor = ({ kind, recipe }: Preference, recipes: RecipeMap): Choice[] =>
  Object.values(recipes)
    .filter(({ id }) => recipe === undefined || id === recipe)
    .flatMap(({ choices = [] }) => choices)
    .filter((choice) => recipe !== undefined || choice.kind === kind);

/** By the words a recipe has for it. One that no recipe offers any more goes by its id. */
function optionOf(liked: Preference, recipes: RecipeMap): Option {
  const options = choicesFor(liked, recipes).flatMap((choice) => choice.options);
  const label = options.find(({ id }) => id === liked.option)?.label ?? liked.option;
  return { id: liked.option, label };
}

const topicOf = ({ kind, recipe }: Preference): string => `${recipe ?? ''}/${kind ?? ''}`;

export function tastesOf(
  { household, coming }: Eating,
  recipes: RecipeMap,
  hide: (text: string) => string,
): Taste[] {
  if (!household) return [];
  const topics = Map.groupBy(preferencesThatCount(household, coming), topicOf);
  return [...topics.values()].flatMap((liked) => {
    const [first] = liked;
    if (!first) return [];
    const { kind, recipe } = first;
    const once = new Map(liked.map((one) => [one.option, optionOf(one, recipes)]));
    return [
      {
        ...(kind !== undefined && { kind }),
        ...(recipe !== undefined && { recipe: hide(recipes[recipe]?.name ?? NOT_SAVED) }),
        options: [...once.values()],
      },
    ];
  });
}

/** A plan counts people by the choice's kind and its options' ids, so other ids count nobody. */
export function uncountedChoices(content: DraftContent, tastes: Taste[]): Problem[] {
  return withPaths(content).flatMap(({ at, recipe }) =>
    (recipe.choices ?? []).flatMap((choice, index) => {
      const taste = tastes.find(({ kind }) => kind !== undefined && kind === choice.kind);
      if (!taste) return [];
      const ids = taste.options.map(({ id }) => id);
      const isCounted =
        choice.split === true && ids.every((id) => choice.options.some((one) => one.id === id));
      if (isCounted) return [];
      const message = `has to have split true, and options with these ids: ${ids.join(', ')}`;
      return [{ path: `${at || 'recipe/'}choices/${index}`, message }];
    }),
  );
}
