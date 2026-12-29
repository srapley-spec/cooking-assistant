import {
  needsBrokenByFrozen,
  type Household,
  type MealIdea,
  type StoredFrozenThing,
} from '@cooking-assistant/core';
import { useCallback } from 'preact/hooks';
import { peopleList } from '../api/private-lists.ts';
import type { Option } from '../components/choices.tsx';
import { useAskFor } from '../freezer/ideas-for.ts';
import { useLoaded, type Loaded } from '../loading/use-loaded.ts';
import { allergenTags } from '../recipe/allergen-view.ts';
import { invitable } from '../menu/who-is-coming.ts';
import { useServices } from '../services.ts';
import { useTalk, type TalkPage } from './use-talk.ts';

export interface NewRecipePage extends TalkPage {
  /** Why what they came to use up may not suit whoever is eating. */
  warnings: string[];
  /** Who there is to choose from: nobody until the list arrives, and the screen works without it. */
  people: Option[];
  /** What is known of allergens in an idea that is a recipe there is already. */
  allergensIn: (idea: MealIdea) => string[];
}

const NOBODY_KNOWN =
  'The list of people didn’t load, so check that this suits everyone who is eating.';

const listed = (household: Household | null | undefined): Option[] =>
  household ? invitable(household) : [];

/** With nobody chosen, everybody listed counts. */
function warningsFor(
  thing: StoredFrozenThing | null,
  people: Loaded<Household | null>,
  ids: string[],
): string[] {
  if (!thing || people.kind === 'loading') return [];
  if (people.kind === 'failed') return [NOBODY_KNOWN];
  if (!people.value) return [];
  const coming = ids.length === 0 ? null : { ids, others: 0 };
  const broken = needsBrokenByFrozen(thing, { household: people.value, coming });
  return [...new Set(broken.map(({ message }) => message))];
}

/** `frozen` is the id of something in the freezer to ask about, when that is where they came from. */
export function useNewRecipePage(frozen?: string): NewRecipePage {
  const { api, loadCatalogue } = useServices();
  const load = useCallback(async () => (await peopleList.read(api)).value, [api]);
  const { state } = useLoaded(load);
  const { state: books } = useLoaded(loadCatalogue);
  const recipes = books.kind === 'ready' ? books.value.recipes : {};
  const talk = useTalk();
  const thing = useAskFor(frozen, talk.offer);
  return {
    ...talk,
    people: listed(state.kind === 'ready' ? state.value : null),
    warnings: warningsFor(thing, state, talk.talk.eating),
    allergensIn: ({ recipe: id = '' }) => {
      const recipe = recipes[id];
      return recipe ? allergenTags(recipe, recipes) : [];
    },
  };
}
