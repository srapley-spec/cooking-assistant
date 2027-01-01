import {
  needsBrokenByFrozen,
  whoCounts,
  type Coming,
  type Household,
  type MealIdea,
  type StoredFrozenThing,
} from '@cooking-assistant/core';
import { useCallback } from 'preact/hooks';
import { peopleList } from '../api/private-lists.ts';
import type { Option } from '../components/choices.tsx';
import { useAskFor } from '../freezer/ideas-for.ts';
import { whoCountsText } from '../household/who-counts.ts';
import { useLoaded, type Loaded } from '../loading/use-loaded.ts';
import { allergenTags } from '../recipe/allergen-view.ts';
import { invitable } from '../menu/who-is-coming.ts';
import { useServices } from '../services.ts';
import { useNewSize, type SizeQuestion } from './use-new-size.ts';
import { useTalk, type TalkPage } from './use-talk.ts';

export interface NewRecipePage extends Omit<TalkPage, 'write'> {
  /** Has a recipe written, once it has been said how much it should make. */
  write: (idea?: MealIdea) => void;
  /** That question, while it is being asked. */
  howMuch: SizeQuestion | null;
  /** Why what they came to use up may not suit whoever is eating. */
  warnings: string[];
  /** Who there is to choose from: nobody until the list arrives, and the screen works without it. */
  people: Option[];
  /** The ids of whoever it is for: those picked, or whoever usually eats here. */
  eating: string[];
  pick: (id: string, on: boolean) => void;
  /** Whose needs do not count as things stand. */
  counts: string;
  /** What is known of allergens in an idea that is a recipe there is already. */
  allergensIn: (idea: MealIdea) => string[];
}

const NOBODY_KNOWN =
  'The list of people didn’t load, so check that this suits everyone who is eating.';

const listed = (household: Household | null | undefined): Option[] =>
  household ? invitable(household) : [];

const asComing = (ids: string[]): Coming => ({ ids, others: 0 });

function warningsFor(
  thing: StoredFrozenThing | null,
  people: Loaded<Household | null>,
  ids: string[],
): string[] {
  if (!thing || people.kind === 'loading') return [];
  if (people.kind === 'failed') return [NOBODY_KNOWN];
  if (!people.value) return [];
  const broken = needsBrokenByFrozen(thing, { household: people.value, coming: asComing(ids) });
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
  const household = state.kind === 'ready' ? state.value : null;
  const eating = household ? whoCounts(household, asComing(talk.talk.eating)).ids : [];
  const thing = useAskFor(frozen, talk.offer);
  const { ask, question } = useNewSize(talk, eating.length);
  return {
    ...{ ...talk, write: ask, howMuch: question },
    people: listed(household),
    eating,
    pick: (id, on) => {
      const others = eating.filter((one) => one !== id);
      talk.setEating(on ? [...others, id] : others);
    },
    counts: household ? whoCountsText(household, asComing(eating)) : '',
    warnings: warningsFor(thing, state, eating),
    allergensIn: ({ recipe: id = '' }) => {
      const recipe = recipes[id];
      return recipe ? allergenTags(recipe, recipes) : [];
    },
  };
}
