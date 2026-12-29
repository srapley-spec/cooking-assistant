import type { Household, MealIdea } from '@cooking-assistant/core';
import { useCallback } from 'preact/hooks';
import { peopleList } from '../api/private-lists.ts';
import type { Option } from '../components/choices.tsx';
import { useAskFor } from '../freezer/ideas-for.ts';
import { useLoaded } from '../loading/use-loaded.ts';
import { allergenTags } from '../recipe/allergen-view.ts';
import { invitable } from '../menu/who-is-coming.ts';
import { useServices } from '../services.ts';
import { useTalk, type TalkPage } from './use-talk.ts';

export interface NewRecipePage extends TalkPage {
  /** Who there is to choose from: nobody until the list arrives, and the screen works without it. */
  people: Option[];
  /** What is known of allergens in an idea that is a recipe there is already. */
  allergensIn: (idea: MealIdea) => string[];
}

const listed = (household: Household | null | undefined): Option[] =>
  household ? invitable(household) : [];

/** `frozen` is the id of something in the freezer to ask about, when that is where they came from. */
export function useNewRecipePage(frozen?: string): NewRecipePage {
  const { api, loadCatalogue } = useServices();
  const load = useCallback(async () => (await peopleList.read(api)).value, [api]);
  const { state } = useLoaded(load);
  const { state: books } = useLoaded(loadCatalogue);
  const recipes = books.kind === 'ready' ? books.value.recipes : {};
  const talk = useTalk();
  useAskFor(frozen, talk.offer);
  return {
    ...talk,
    people: listed(state.kind === 'ready' ? state.value : null),
    allergensIn: ({ recipe: id = '' }) => {
      const recipe = recipes[id];
      return recipe ? allergenTags(recipe, recipes) : [];
    },
  };
}
